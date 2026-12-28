package main

import (
	"crypto/subtle"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/syncthing/syncthing/lib/build"
	"github.com/syncthing/syncthing/lib/config"
	"github.com/syncthing/syncthing/lib/svcutil"
	"github.com/syncthing/syncthing/lib/syncthing"
)

type engineControl struct {
	config config.Wrapper
	app    *syncthing.App
	token  string
}

type engineControlAddress struct {
	Address string `json:"address"`
	Token   string `json:"token"`
}

func newEngineControlServer(token string, cfg config.Wrapper, app *syncthing.App) (*http.Server, net.Listener, string, error) {
	if token == "" {
		return nil, nil, "", errors.New("internal control token is missing")
	}
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return nil, nil, "", err
	}
	control := engineControl{config: cfg, app: app, token: token}
	mux := http.NewServeMux()
	mux.HandleFunc("/status", control.handleStatus)
	mux.HandleFunc("/gui", control.handleGUI)
	mux.HandleFunc("/sync", control.handleSync)
	mux.HandleFunc("/shutdown", control.handleShutdown)
	server := &http.Server{Handler: mux, ReadHeaderTimeout: 3 * time.Second}
	controlPath := filepath.Join(filepath.Dir(cfg.ConfigPath()), "control.json")
	bytes, err := json.Marshal(engineControlAddress{Address: listener.Addr().String(), Token: token})
	if err != nil {
		listener.Close()
		return nil, nil, "", err
	}
	if err := os.WriteFile(controlPath, bytes, 0o600); err != nil {
		listener.Close()
		return nil, nil, "", err
	}
	return server, listener, controlPath, nil
}

func (c engineControl) authorize(w http.ResponseWriter, r *http.Request) bool {
	if subtle.ConstantTimeCompare([]byte(r.Header.Get("X-Control-Token")), []byte(c.token)) != 1 {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return false
	}
	return true
}

func (c engineControl) respond(w http.ResponseWriter) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]any{
		"webEnabled":  c.config.GUI().Enabled,
		"syncEnabled": !c.config.Options().SyncDisabled,
		"pid":         os.Getpid(),
		"deviceId":    c.config.MyID().String(),
		"deviceName":  c.config.Devices()[c.config.MyID()].Name,
		"version":     build.Version,
	})
}

func (c engineControl) handleStatus(w http.ResponseWriter, r *http.Request) {
	if !c.authorize(w, r) {
		return
	}
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	c.respond(w)
}

func (c engineControl) handleGUI(w http.ResponseWriter, r *http.Request) {
	if !c.authorize(w, r) {
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var body struct {
		Enabled bool `json:"enabled"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1024)).Decode(&body); err != nil {
		http.Error(w, "invalid request", http.StatusBadRequest)
		return
	}
	waiter, err := c.config.Modify(func(cfg *config.Configuration) {
		cfg.GUI.Enabled = body.Enabled
	})
	if err == nil {
		waiter.Wait()
		err = c.config.Save()
		if err == nil {
			c.respond(w)
			return
		}
	}
	http.Error(w, err.Error(), http.StatusInternalServerError)
}

func (c engineControl) handleSync(w http.ResponseWriter, r *http.Request) {
	if !c.authorize(w, r) {
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	var body struct {
		Enabled bool `json:"enabled"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1024)).Decode(&body); err != nil {
		http.Error(w, "invalid request", http.StatusBadRequest)
		return
	}
	waiter, err := c.config.Modify(func(cfg *config.Configuration) {
		cfg.Options.SyncDisabled = !body.Enabled
	})
	if err == nil {
		waiter.Wait()
		err = c.config.Save()
		if err == nil {
			c.respond(w)
			return
		}
	}
	http.Error(w, err.Error(), http.StatusInternalServerError)
}

func (c engineControl) handleShutdown(w http.ResponseWriter, r *http.Request) {
	if !c.authorize(w, r) {
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	w.WriteHeader(http.StatusAccepted)
	go c.app.Stop(svcutil.ExitSuccess)
}
