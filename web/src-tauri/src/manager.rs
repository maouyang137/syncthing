//! Management authentication stays available when the sync engine is stopped.
use crate::connection::{self, ApiResponse, Connection};
use quick_xml::{
    Reader, XmlVersion,
    events::{BytesStart, BytesText, Event},
};
use ring::{
    pbkdf2,
    rand::{SecureRandom, SystemRandom},
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::io::Read;
use std::{
    collections::HashMap,
    io::Write,
    net::{SocketAddr, TcpListener},
    num::NonZeroU32,
    path::{Path, PathBuf},
    process::{Child, Command, Stdio},
    sync::{Arc, Mutex},
    thread,
    time::{Duration, Instant},
};

const PASSWORD_ROUNDS: u32 = 600_000;
const SESSION_LIFETIME: Duration = Duration::from_secs(12 * 3600);
pub type SharedManager = Arc<Mutex<Manager>>;

#[derive(Deserialize, Serialize)]
struct Account {
    username: String,
    salt: [u8; 16],
    hash: [u8; 32],
}

pub struct Manager {
    home: PathBuf,
    binary: PathBuf,
    sessions: HashMap<String, Instant>,
    failures: u8,
    blocked_until: Option<Instant>,
    child: Option<Child>,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Instance {
    id: String,
    name: String,
    url: String,
}

#[derive(Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct InstanceStore {
    #[serde(default)]
    active_id: Option<String>,
    #[serde(default)]
    instances: Vec<Instance>,
}

#[derive(Debug)]
struct Failure(u16, String);
type Result<T> = std::result::Result<T, Failure>;
fn bad(message: impl Into<String>) -> Failure {
    Failure(400, message.into())
}
fn io_error(message: &str) -> Failure {
    Failure(500, message.into())
}

impl Manager {
    pub fn new(home: PathBuf, binary: PathBuf) -> SharedManager {
        Arc::new(Mutex::new(Self {
            home,
            binary,
            sessions: HashMap::new(),
            failures: 0,
            blocked_until: None,
            child: None,
        }))
    }

    fn account(&self) -> Result<Option<Account>> {
        match std::fs::read(self.home.join("account.json")) {
            Ok(bytes) => serde_json::from_slice(&bytes)
                .map(Some)
                .map_err(|_| io_error("管理账号文件损坏，请恢复备份")),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(_) => Err(io_error("无法读取管理账号")),
        }
    }

    fn authenticated(&mut self, token: &str) -> bool {
        self.sessions
            .retain(|_, created| created.elapsed() < SESSION_LIFETIME);
        !token.is_empty() && self.sessions.contains_key(token)
    }

    fn session(&mut self, username: &str) -> Result<Value> {
        let mut random = [0; 32];
        SystemRandom::new()
            .fill(&mut random)
            .map_err(|_| io_error("无法创建登录会话"))?;
        let token: String = random.iter().map(|byte| format!("{byte:02x}")).collect();
        self.sessions.insert(token.clone(), Instant::now());
        Ok(
            json!({ "configured": true, "authenticated": true, "username": username, "token": token }),
        )
    }

    fn login(&mut self, body: &Value, create: bool) -> Result<Value> {
        if self
            .blocked_until
            .is_some_and(|until| until > Instant::now())
        {
            return Err(Failure(429, "尝试次数过多，请等待 30 秒后重试".into()));
        }
        let username = body["username"].as_str().unwrap_or("").trim();
        let password = body["password"].as_str().unwrap_or("");
        if username.is_empty() || username.chars().count() > 64 || password.len() > 1024 {
            return Err(bad("请输入有效的用户名和密码"));
        }
        let account = self.account()?;
        if create {
            if account.is_some() {
                return Err(Failure(409, "管理员已创建，请使用账号登录".into()));
            }
            if password.chars().count() < 8 {
                return Err(bad("密码至少需要 8 个字符"));
            }
            let mut account = Account {
                username: username.into(),
                salt: [0; 16],
                hash: [0; 32],
            };
            SystemRandom::new()
                .fill(&mut account.salt)
                .map_err(|_| io_error("无法生成密码盐"))?;
            pbkdf2::derive(
                pbkdf2::PBKDF2_HMAC_SHA256,
                NonZeroU32::new(PASSWORD_ROUNDS).unwrap(),
                &account.salt,
                password.as_bytes(),
                &mut account.hash,
            );
            std::fs::create_dir_all(&self.home).map_err(|_| io_error("无法创建管理端配置目录"))?;
            let bytes = serde_json::to_vec(&account).map_err(|_| io_error("无法保存管理账号"))?;
            let mut file = std::fs::OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(self.home.join("account.json"))
                .map_err(|_| io_error("无法创建管理账号文件"))?;
            file.write_all(&bytes)
                .and_then(|_| file.sync_all())
                .map_err(|_| io_error("无法保存管理账号"))?;
        } else {
            let account = account.ok_or_else(|| bad("请先创建管理员账号"))?;
            let valid = pbkdf2::verify(
                pbkdf2::PBKDF2_HMAC_SHA256,
                NonZeroU32::new(PASSWORD_ROUNDS).unwrap(),
                &account.salt,
                password.as_bytes(),
                &account.hash,
            )
            .is_ok();
            if !valid || username != account.username {
                self.failures += 1;
                if self.failures >= 5 {
                    self.blocked_until = Some(Instant::now() + Duration::from_secs(30));
                    self.failures = 0;
                }
                return Err(Failure(401, "用户名或密码不正确".into()));
            }
        }
        self.failures = 0;
        self.blocked_until = None;
        self.session(username)
    }

    fn legacy_mode(&self) -> Result<String> {
        match std::fs::read_to_string(self.home.join("service-mode")) {
            Ok(mode) if mode == "local" || mode == "external" => Ok(mode),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok("local".into()),
            _ => Err(io_error("无法读取服务连接设置")),
        }
    }

    fn store_path(&self) -> PathBuf {
        self.home.join("instances.json")
    }

    fn credential_path(&self, id: &str) -> Result<PathBuf> {
        if id.len() != 32 || !id.bytes().all(|byte| byte.is_ascii_hexdigit()) {
            return Err(bad("服务实例 ID 无效"));
        }
        Ok(self.home.join("instances").join(format!("{id}.bin")))
    }

    fn save_store(&self, store: &InstanceStore) -> Result<()> {
        std::fs::create_dir_all(&self.home).map_err(|_| io_error("无法创建配置目录"))?;
        let bytes = serde_json::to_vec(store).map_err(|_| io_error("无法保存服务实例"))?;
        let pending = self.store_path().with_extension("json.tmp");
        std::fs::write(&pending, bytes).map_err(|_| io_error("无法写入服务实例"))?;
        std::fs::rename(pending, self.store_path()).map_err(|_| io_error("无法完成服务实例保存"))
    }

    fn new_instance(&self, name: String, target: &Connection) -> Result<Instance> {
        let mut random = [0; 16];
        SystemRandom::new()
            .fill(&mut random)
            .map_err(|_| io_error("无法生成服务实例 ID"))?;
        let id: String = random.iter().map(|byte| format!("{byte:02x}")).collect();
        let host = reqwest::Url::parse(&target.url)
            .map_err(|_| bad("服务地址无效"))?
            .host_str()
            .unwrap_or("Syncthing")
            .to_owned();
        Ok(Instance {
            id,
            name: if name.trim().is_empty() {
                host
            } else {
                name.trim().to_owned()
            },
            url: target.url.trim_end_matches('/').to_owned(),
        })
    }

    fn instance_store(&self) -> Result<InstanceStore> {
        match std::fs::read(self.store_path()) {
            Ok(bytes) => {
                serde_json::from_slice(&bytes).map_err(|_| io_error("服务实例清单损坏，请恢复备份"))
            }
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {
                let mut store = InstanceStore::default();
                let mode = self.legacy_mode()?;
                let local = self.local_connection()?;
                let external = connection::read_connection_file(&self.home.join("connection.bin"))
                    .map_err(bad)?;
                for (name, target, active) in [
                    ("本机 Syncthing", local, mode == "local"),
                    ("", external, mode == "external"),
                ] {
                    if let Some(target) = target {
                        let target = connection::normalize_connection(target).map_err(bad)?;
                        if let Some(existing) = store
                            .instances
                            .iter()
                            .find(|instance| instance.url == target.url)
                        {
                            if active {
                                store.active_id = Some(existing.id.clone());
                            }
                            continue;
                        }
                        let instance = self.new_instance(name.to_owned(), &target)?;
                        connection::write_connection_file(
                            &self.credential_path(&instance.id)?,
                            Some(target),
                        )
                        .map_err(bad)?;
                        if active {
                            store.active_id = Some(instance.id.clone());
                        }
                        store.instances.push(instance);
                    }
                }
                self.save_store(&store)?;
                connection::write_connection_file(&self.home.join("connection.bin"), None)
                    .map_err(bad)?;
                Ok(store)
            }
            Err(_) => Err(io_error("无法读取服务实例清单")),
        }
    }

    fn instance_connection(&self, id: &str) -> Result<Option<Connection>> {
        connection::read_connection_file(&self.credential_path(id)?).map_err(bad)
    }

    fn active_connection(&self) -> Result<Option<Connection>> {
        let store = self.instance_store()?;
        match store.active_id {
            Some(id) if store.instances.iter().any(|instance| instance.id == id) => {
                self.instance_connection(&id)
            }
            Some(_) => Err(io_error("当前服务实例不存在，请重新选择")),
            None => Ok(None),
        }
    }

    fn public_instances(&self) -> Result<Value> {
        let store = self.instance_store()?;
        let instances: Result<Vec<Value>> = store
            .instances
            .iter()
            .map(|instance| {
                let connected = self
                    .instance_connection(&instance.id)?
                    .as_ref()
                    .is_some_and(ping);
                Ok(json!({
                    "id": instance.id,
                    "name": instance.name,
                    "url": instance.url,
                    "status": if connected { "connected" } else { "offline" },
                    "current": store.active_id.as_deref() == Some(&instance.id),
                }))
            })
            .collect();
        Ok(json!({ "activeId": store.active_id, "instances": instances? }))
    }

    fn add_instance(&self, name: String, target: Connection) -> Result<Value> {
        let details = probe_instance(&target)?;
        let mut store = self.instance_store()?;
        if store
            .instances
            .iter()
            .any(|instance| instance.url == target.url.trim_end_matches('/'))
        {
            return Err(Failure(409, "这个服务地址已添加，请编辑现有实例".into()));
        }
        let instance = self.new_instance(
            if name.trim().is_empty() {
                details["name"].as_str().unwrap_or("").to_owned()
            } else {
                name
            },
            &target,
        )?;
        connection::write_connection_file(&self.credential_path(&instance.id)?, Some(target))
            .map_err(bad)?;
        store.instances.push(instance.clone());
        self.save_store(&store)?;
        Ok(json!({ "instance": instance, "details": details, "activeId": store.active_id }))
    }

    fn test_instance(&self, target: &Connection) -> Result<Value> {
        probe_instance(target)
    }

    fn update_instance(&self, id: &str, name: String, target: Connection) -> Result<Value> {
        let mut store = self.instance_store()?;
        let index = store
            .instances
            .iter()
            .position(|instance| instance.id == id)
            .ok_or_else(|| Failure(404, "服务实例不存在".into()))?;
        let current = self
            .instance_connection(id)?
            .ok_or_else(|| io_error("服务实例凭证不存在"))?;
        let target = if target.api_key.trim().is_empty()
            && target.url.trim_end_matches('/') == current.url
        {
            current
        } else {
            target
        };
        let details = probe_instance(&target)?;
        if store.instances.iter().enumerate().any(|(other, instance)| {
            other != index && instance.url == target.url.trim_end_matches('/')
        }) {
            return Err(Failure(409, "这个服务地址已被另一个实例使用".into()));
        }
        let instance = self.new_instance(
            if name.trim().is_empty() {
                details["name"].as_str().unwrap_or("").to_owned()
            } else {
                name
            },
            &target,
        )?;
        store.instances[index] = Instance {
            id: id.to_owned(),
            ..instance.clone()
        };
        connection::write_connection_file(&self.credential_path(id)?, Some(target)).map_err(bad)?;
        self.save_store(&store)?;
        Ok(
            json!({ "instance": store.instances[index], "details": details, "activeId": store.active_id }),
        )
    }

    fn activate_instance(&self, id: &str) -> Result<Value> {
        let mut store = self.instance_store()?;
        if !store.instances.iter().any(|instance| instance.id == id) {
            return Err(Failure(404, "服务实例不存在".into()));
        }
        let target = self
            .instance_connection(id)?
            .ok_or_else(|| io_error("服务实例凭证不存在"))?;
        probe_instance(&target)?;
        store.active_id = Some(id.to_owned());
        self.save_store(&store)?;
        Ok(json!({ "activeId": id }))
    }

    fn remove_instance(&self, id: &str) -> Result<Value> {
        let mut store = self.instance_store()?;
        let old_len = store.instances.len();
        store.instances.retain(|instance| instance.id != id);
        if old_len == store.instances.len() {
            return Err(Failure(404, "服务实例不存在".into()));
        }
        if store.active_id.as_deref() == Some(id) {
            store.active_id = None;
        }
        self.save_store(&store)?;
        connection::write_connection_file(&self.credential_path(id)?, None).map_err(bad)?;
        Ok(json!({ "activeId": store.active_id }))
    }

    fn local_connection(&self) -> Result<Option<Connection>> {
        read_engine_connection(&self.home.join("engine/config.xml"))
    }

    fn configure_local(&mut self, body: &Value) -> Result<Value> {
        let previous = self
            .local_connection()?
            .ok_or_else(|| bad("请先启动本机服务以初始化配置"))?;
        if ping(&previous) {
            return Err(bad("请先停止本机服务，再修改配置"));
        }
        let name = body["deviceName"].as_str().unwrap_or("").trim();
        if name.chars().any(char::is_control) {
            return Err(bad("设备名称不能包含控制字符"));
        }
        let next = connection::normalize_connection(Connection {
            url: body["url"]
                .as_str()
                .unwrap_or(&previous.url)
                .trim()
                .to_owned(),
            api_key: previous.api_key.clone(),
        })
        .map_err(bad)?;
        let parsed = reqwest::Url::parse(&next.url).map_err(|_| bad("本机管理地址无效"))?;
        if parsed.host_str() != Some("127.0.0.1")
            || parsed.scheme() != "http"
            || parsed.path() != "/"
        {
            return Err(bad("本机管理地址请使用 http://127.0.0.1:端口"));
        }
        let port = parsed
            .port_or_known_default()
            .ok_or_else(|| bad("缺少本机管理端口"))?;
        if port == 0 {
            return Err(bad("本机管理端口不能为 0"));
        }
        if next.url != previous.url {
            let available = TcpListener::bind(("127.0.0.1", port))
                .map_err(|_| bad(format!("端口 {port} 已被占用，请使用其他端口")))?;
            drop(available);
        }
        let store = self.instance_store()?;
        if next.url != previous.url
            && store
                .instances
                .iter()
                .any(|instance| instance.url == next.url)
        {
            return Err(bad("这个管理地址已被另一个服务实例使用"));
        }
        update_stopped_engine_config(
            &self.home.join("engine/config.xml"),
            name,
            &format!("127.0.0.1:{port}"),
        )?;
        let mut store = store;
        for instance in &mut store.instances {
            if instance.url == previous.url {
                instance.url = next.url.clone();
                connection::write_connection_file(
                    &self.credential_path(&instance.id)?,
                    Some(next.clone()),
                )
                .map_err(bad)?;
            }
        }
        self.save_store(&store)?;
        self.engine_status()
    }

    fn engine_status(&mut self) -> Result<Value> {
        if let Some(child) = self.child.as_mut() {
            if child
                .try_wait()
                .map_err(|_| io_error("无法读取同步服务进程状态"))?
                .is_some()
            {
                self.child = None;
            }
        }
        let target = self.local_connection()?;
        let running = target.as_ref().is_some_and(ping);
        let mut status = json!({ "installed": self.binary.is_file(), "running": running,
            "url": target.as_ref().map(|target| target.url.clone()).unwrap_or_default(), "dataDirectory": self.home.join("engine").to_string_lossy() });
        if let Some(name) = read_engine_device_name(&self.home.join("engine/config.xml"))? {
            status["deviceName"] = json!(name);
        }
        if let Some(target) = target.filter(|_| running) {
            if let Ok(details) = probe_instance(&target) {
                status["deviceId"] = details["deviceId"].clone();
                status["deviceName"] = details["name"].clone();
                status["version"] = details["version"].clone();
            }
        }
        Ok(status)
    }

    fn start(&mut self) -> Result<Value> {
        if !self.binary.is_file() {
            return Err(bad(
                "未找到随应用提供的 Syncthing 引擎，请重新构建或安装完整客户端",
            ));
        }
        if let Some(target) = self.local_connection()? {
            if ping(&target) {
                return self.engine_status();
            }
        }
        if let Some(child) = self.child.as_mut() {
            if child
                .try_wait()
                .map_err(|_| io_error("无法读取服务进程"))?
                .is_none()
            {
                return Err(bad("服务正在启动或停止，请稍候再试"));
            }
        }
        self.child = None;
        let home = self.home.join("engine");
        std::fs::create_dir_all(&home).map_err(|_| io_error("无法创建同步服务配置目录"))?;
        if !home.join("config.xml").exists() {
            let generated = engine_command(&self.binary)
                .args(["generate", "--home"])
                .arg(&home)
                .output()
                .map_err(|_| io_error("无法初始化 Syncthing"))?;
            if !generated.status.success() {
                return Err(bad("Syncthing 配置初始化失败，请检查配置目录是否可写"));
            }
        }
        let target = self
            .local_connection()?
            .ok_or_else(|| bad("初始化后未找到有效的本机服务配置"))?;
        let port = reqwest::Url::parse(&target.url)
            .map_err(|_| bad("本机服务地址无效"))?
            .port_or_known_default()
            .unwrap();
        let available = TcpListener::bind(("127.0.0.1", port)).map_err(|_| {
            bad(format!(
                "本机管理端口 {port} 已被占用，请检查已有的 Syncthing 进程"
            ))
        })?;
        drop(available);
        let log = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(home.join("launcher.log"))
            .map_err(|_| io_error("无法写入同步服务启动日志"))?;
        let child = engine_command(&self.binary)
            .args(["serve", "--home"])
            .arg(&home)
            .args(["--no-browser", "--no-upgrade", "--no-restart"])
            .env("STMONITORED", "1")
            .stdin(Stdio::null())
            .stdout(Stdio::from(
                log.try_clone().map_err(|_| io_error("无法打开日志"))?,
            ))
            .stderr(Stdio::from(log))
            .spawn()
            .map_err(|_| io_error("无法启动 Syncthing"))?;
        self.child = Some(child);
        let deadline = Instant::now() + Duration::from_secs(15);
        while Instant::now() < deadline {
            if ping(&target) {
                return self.engine_status();
            }
            if self
                .child
                .as_mut()
                .unwrap()
                .try_wait()
                .map_err(|_| io_error("无法读取启动结果"))?
                .is_some()
            {
                self.child = None;
                return Err(bad(
                    "Syncthing 启动失败，请查看配置目录中的 engine/launcher.log",
                ));
            }
            thread::sleep(Duration::from_millis(150));
        }
        Err(bad("Syncthing 启动超时，请查看启动日志后重试"))
    }

    fn stop(&mut self) -> Result<Value> {
        if let Some(target) = self.local_connection()? {
            if ping(&target) {
                let response = connection::syncthing_request(
                    target.clone(),
                    "/rest/system/shutdown".into(),
                    "POST".into(),
                    None,
                )
                .map_err(bad)?;
                if response.status != 200 {
                    return Err(bad("Syncthing 未接受停止请求"));
                }
            }
            let deadline = Instant::now() + Duration::from_secs(10);
            while Instant::now() < deadline {
                let exited = match self.child.as_mut() {
                    Some(child) => child
                        .try_wait()
                        .map_err(|_| io_error("无法读取退出状态"))?
                        .is_some(),
                    None => true,
                };
                let port = reqwest::Url::parse(&target.url)
                    .map_err(|_| bad("服务地址无效"))?
                    .port_or_known_default()
                    .unwrap();
                if exited && TcpListener::bind(("127.0.0.1", port)).is_ok() {
                    self.child = None;
                    return self.engine_status();
                }
                thread::sleep(Duration::from_millis(150));
            }
            return Err(bad("服务仍在退出，请稍候后刷新状态"));
        }
        self.engine_status()
    }
}

fn engine_command(binary: &Path) -> Command {
    let mut command = Command::new(binary);
    for (name, _) in std::env::vars_os() {
        if name.to_string_lossy().starts_with("ST") {
            command.env_remove(name);
        }
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
    command
}

fn with_device_name(element: BytesStart<'_>, name: &str) -> Result<BytesStart<'static>> {
    let element_name = element.name().as_ref().to_owned();
    let mut updated = BytesStart::new(element_name.to_owned());
    let mut name_found = false;
    for attribute in element.attributes() {
        let attribute = attribute.map_err(|_| bad("本机设备配置无效"))?;
        let key = attribute.key.as_ref();
        let value = attribute
            .normalized_value(XmlVersion::Implicit1_0)
            .map_err(|_| bad("本机设备配置无效"))?;
        if key == "name" && !name_found {
            updated.push_attribute((key, name));
            name_found = true;
        } else {
            updated.push_attribute((key, value.as_ref()));
        }
    }
    if !name_found {
        updated.push_attribute(("name", name));
    }
    Ok(updated)
}

fn read_engine_device_name(path: &Path) -> Result<Option<String>> {
    let xml = match std::fs::read_to_string(path) {
        Ok(xml) => xml,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(_) => return Err(io_error("无法读取本机服务配置")),
    };
    let mut reader = Reader::from_str(&xml);
    loop {
        match reader
            .read_event()
            .map_err(|_| bad("本机服务 XML 配置无效"))?
        {
            Event::Start(element) | Event::Empty(element)
                if element.name().as_ref() == "device" =>
            {
                let name = element
                    .attributes()
                    .filter_map(|attribute| attribute.ok())
                    .find(|attribute| attribute.key.as_ref() == "name")
                    .map(|attribute| {
                        attribute
                            .normalized_value(XmlVersion::Implicit1_0)
                            .map(|name| name.into_owned())
                            .map_err(|_| bad("本机设备名称无效"))
                    })
                    .transpose()?;
                return Ok(Some(name.unwrap_or_default()));
            }
            Event::Eof => return Ok(None),
            _ => {}
        }
    }
}

fn update_stopped_engine_config(path: &Path, name: &str, address: &str) -> Result<()> {
    let xml = std::fs::read_to_string(path).map_err(|_| io_error("无法读取本机服务配置"))?;
    let mut reader = Reader::from_str(&xml);
    let mut writer = quick_xml::writer::Writer::new(Vec::new());
    let mut device_updated = false;
    let mut in_gui = false;
    let mut address_updated = false;
    loop {
        match reader
            .read_event()
            .map_err(|_| bad("本机服务 XML 配置无效"))?
        {
            Event::Start(element) if !device_updated && element.name().as_ref() == "device" => {
                device_updated = true;
                writer
                    .write_event(Event::Start(with_device_name(element, name)?))
                    .map_err(|_| io_error("无法更新本机设备名称"))?;
            }
            Event::Empty(element) if !device_updated && element.name().as_ref() == "device" => {
                device_updated = true;
                writer
                    .write_event(Event::Empty(with_device_name(element, name)?))
                    .map_err(|_| io_error("无法更新本机设备名称"))?;
            }
            Event::Start(element) if element.name().as_ref() == "gui" => {
                in_gui = true;
                writer
                    .write_event(Event::Start(element.into_owned()))
                    .map_err(|_| io_error("无法更新本机管理地址"))?;
            }
            Event::End(element) if element.name().as_ref() == "gui" => {
                in_gui = false;
                writer
                    .write_event(Event::End(element.into_owned()))
                    .map_err(|_| io_error("无法更新本机管理地址"))?;
            }
            Event::Start(element)
                if in_gui && !address_updated && element.name().as_ref() == "address" =>
            {
                let end = element.to_end().into_owned();
                reader
                    .read_text(element.name())
                    .map_err(|_| bad("本机管理地址配置无效"))?;
                writer
                    .write_event(Event::Start(element.into_owned()))
                    .and_then(|()| writer.write_event(Event::Text(BytesText::new(address))))
                    .and_then(|()| writer.write_event(Event::End(end)))
                    .map_err(|_| io_error("无法更新本机管理地址"))?;
                address_updated = true;
            }
            Event::Eof => break,
            event => writer
                .write_event(event.into_owned())
                .map_err(|_| io_error("无法更新本机服务配置"))?,
        }
    }
    if !device_updated || !address_updated {
        return Err(bad("本机服务配置缺少设备名称或管理地址"));
    }
    let pending = path.with_extension("xml.tmp");
    std::fs::write(&pending, writer.into_inner()).map_err(|_| io_error("无法写入本机服务配置"))?;
    let saved = {
        #[cfg(windows)]
        {
            use std::{os::windows::ffi::OsStrExt, ptr};
            use windows_sys::Win32::Storage::FileSystem::ReplaceFileW;

            let target = path
                .as_os_str()
                .encode_wide()
                .chain(Some(0))
                .collect::<Vec<_>>();
            let replacement = pending
                .as_os_str()
                .encode_wide()
                .chain(Some(0))
                .collect::<Vec<_>>();
            unsafe {
                ReplaceFileW(
                    target.as_ptr(),
                    replacement.as_ptr(),
                    ptr::null(),
                    0,
                    ptr::null(),
                    ptr::null(),
                ) != 0
            }
        }
        #[cfg(not(windows))]
        {
            std::fs::rename(&pending, path).is_ok()
        }
    };
    if !saved {
        let _ = std::fs::remove_file(pending);
        return Err(io_error("无法完成本机服务配置保存"));
    }
    Ok(())
}

fn read_engine_connection(path: &Path) -> Result<Option<Connection>> {
    let xml = match std::fs::read_to_string(path) {
        Ok(xml) => xml,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(_) => return Err(io_error("无法读取本机服务配置")),
    };
    let mut reader = Reader::from_str(&xml);
    let mut gui = false;
    let mut tls = false;
    let mut address = String::new();
    let mut api_key = String::new();
    loop {
        match reader
            .read_event()
            .map_err(|_| bad("本机服务 XML 配置无效"))?
        {
            Event::Start(element) if element.name().as_ref() == "gui" => {
                gui = true;
                tls = element
                    .attributes()
                    .filter_map(|attribute| attribute.ok())
                    .any(|attribute| {
                        attribute.key.as_ref() == "tls" && attribute.value.as_ref() == "true"
                    });
            }
            Event::End(element) if element.name().as_ref() == "gui" => gui = false,
            Event::Start(element) if gui && element.name().as_ref() == "address" => {
                address = reader
                    .read_text(element.name())
                    .map_err(|_| bad("服务地址无效"))?
                    .into_inner()
                    .into_owned()
            }
            Event::Start(element) if gui && element.name().as_ref() == "apikey" => {
                api_key = reader
                    .read_text(element.name())
                    .map_err(|_| bad("服务密钥无效"))?
                    .into_inner()
                    .into_owned()
            }
            Event::Eof => break,
            _ => {}
        }
    }
    let url = reqwest::Url::parse(&format!(
        "{}://{address}",
        if tls { "https" } else { "http" }
    ))
    .map_err(|_| bad("本机服务地址无效"))?;
    if url.host_str() != Some("127.0.0.1") || api_key.is_empty() || url.path() != "/" {
        return Err(bad("托管服务需要使用 127.0.0.1 监听地址和有效的 API 密钥"));
    }
    Ok(Some(Connection {
        url: url.as_str().trim_end_matches('/').into(),
        api_key,
    }))
}

fn probe_instance(target: &Connection) -> Result<Value> {
    let response = connection::syncthing_request(
        target.clone(),
        "/rest/system/status".into(),
        "GET".into(),
        None,
    )
    .map_err(bad)?;
    if response.status == 401 || response.status == 403 {
        return Err(bad("API Key 不正确，请从该实例的原生管理界面复制"));
    }
    if response.status != 200 {
        return Err(bad("无法连接所填的 Syncthing 服务"));
    }
    let status: Value =
        serde_json::from_str(&response.body).map_err(|_| bad("地址未返回有效的 Syncthing 状态"))?;
    let device_id = status["myID"]
        .as_str()
        .filter(|id| !id.is_empty())
        .ok_or_else(|| bad("地址未返回有效的 Syncthing 设备 ID"))?;
    let version = connection::syncthing_request(
        target.clone(),
        "/rest/system/version".into(),
        "GET".into(),
        None,
    )
    .ok()
    .filter(|response| response.status == 200)
    .and_then(|response| serde_json::from_str::<Value>(&response.body).ok())
    .and_then(|value| value["version"].as_str().map(str::to_owned))
    .unwrap_or_default();
    let host = reqwest::Url::parse(&target.url)
        .map_err(|_| bad("服务地址无效"))?
        .host_str()
        .unwrap_or("Syncthing")
        .to_owned();
    let name =
        connection::syncthing_request(target.clone(), "/rest/config".into(), "GET".into(), None)
            .ok()
            .filter(|response| response.status == 200)
            .and_then(|response| serde_json::from_str::<Value>(&response.body).ok())
            .and_then(|value| {
                value["devices"]
                    .as_array()?
                    .iter()
                    .find(|device| device["deviceID"].as_str() == Some(device_id))?["name"]
                    .as_str()
                    .map(str::to_owned)
            })
            .filter(|name| !name.trim().is_empty())
            .unwrap_or(host);
    Ok(json!({ "deviceId": device_id, "version": version, "name": name }))
}

fn connection_from_body(body: &Value, saved: Option<Connection>) -> Result<Connection> {
    let url = body["url"].as_str().unwrap_or("").trim().to_owned();
    if url.is_empty() {
        return Err(bad("请填写服务地址"));
    }
    let api_key = body["apiKey"].as_str().unwrap_or("").trim().to_owned();
    if api_key.trim().is_empty() {
        if let Some(saved) = saved.filter(|saved| saved.url == url.trim_end_matches('/')) {
            return Ok(saved);
        }
        return Err(bad("请填写 API Key"));
    }
    connection::normalize_connection(Connection { url, api_key }).map_err(bad)
}

fn ping(connection: &Connection) -> bool {
    reqwest::blocking::Client::builder()
        .no_proxy()
        .timeout(Duration::from_millis(700))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .ok()
        .and_then(|client| {
            client
                .get(format!("{}/rest/system/ping", connection.url))
                .header("X-API-Key", &connection.api_key)
                .send()
                .ok()
        })
        .is_some_and(|response| response.status().is_success())
}

fn dispatch(
    manager: &SharedManager,
    path: &str,
    method: &str,
    body: Value,
    token: &str,
) -> Result<Value> {
    let mut manager = manager.lock().map_err(|_| io_error("管理后台状态不可用"))?;
    if path == "/session" && method == "GET" {
        let account = manager.account()?;
        let authenticated = manager.authenticated(token);
        return Ok(
            json!({ "configured": account.is_some(), "authenticated": authenticated, "username": if authenticated { account.map(|account| account.username).unwrap_or_default() } else { String::new() } }),
        );
    }
    if method == "POST" && (path == "/login" || path == "/account") {
        return manager.login(&body, path == "/account");
    }
    if !manager.authenticated(token) {
        return Err(Failure(401, "请先登录管理端".into()));
    }
    if let Some(id) = path
        .strip_prefix("/instances/")
        .filter(|id| !matches!(*id, "test" | "local"))
    {
        if let Some(id) = id.strip_suffix("/activate") {
            return if method == "POST" {
                manager.activate_instance(id)
            } else {
                Err(Failure(405, "不支持的请求方法".into()))
            };
        }
        if let Some(id) = id.strip_suffix("/test") {
            return if method == "POST" {
                let current = manager
                    .instance_connection(id)?
                    .ok_or_else(|| Failure(404, "服务实例不存在".into()))?;
                manager.test_instance(&current)
            } else {
                Err(Failure(405, "不支持的请求方法".into()))
            };
        }
        if !id.is_empty() && !id.contains('/') {
            return match method {
                "PUT" => {
                    let saved = manager.instance_connection(id)?;
                    let target = connection_from_body(&body, saved)?;
                    manager.update_instance(
                        id,
                        body["name"].as_str().unwrap_or("").to_owned(),
                        target,
                    )
                }
                "DELETE" => manager.remove_instance(id),
                _ => Err(Failure(405, "不支持的请求方法".into())),
            };
        }
    }
    match (method, path) {
        ("POST", "/logout") => {
            manager.sessions.remove(token);
            Ok(json!({}))
        }
        ("GET", "/engine") => manager.engine_status(),
        ("PUT", "/engine/config") => manager.configure_local(&body),
        ("POST", "/engine/start") => manager.start(),
        ("POST", "/engine/stop") => manager.stop(),
        ("POST", "/engine/restart") => {
            manager.stop()?;
            manager.start()
        }
        ("GET", "/instances") => manager.public_instances(),
        ("GET", "/connection") => {
            let store = manager.instance_store()?;
            let target = manager
                .active_connection()?
                .ok_or_else(|| bad("请先添加并选择服务实例"))?;
            Ok(
                json!({ "url": target.url, "apiKey": "", "managed": true, "instanceId": store.active_id }),
            )
        }
        ("POST", "/instances/test") => {
            let saved = body["id"]
                .as_str()
                .and_then(|id| manager.instance_connection(id).ok().flatten());
            let target = connection_from_body(&body, saved)?;
            manager.test_instance(&target)
        }
        ("POST", "/instances/local") => {
            let target = manager
                .local_connection()?
                .ok_or_else(|| bad("本机服务尚未配置，请先启动本机服务"))?;
            manager.add_instance(body["name"].as_str().unwrap_or("").to_owned(), target)
        }
        ("POST", "/instances") => {
            let target = connection_from_body(&body, None)?;
            manager.add_instance(body["name"].as_str().unwrap_or("").to_owned(), target)
        }
        ("POST", "/service/request") => {
            let store = manager.instance_store()?;
            if store.active_id.is_none()
                || body["instanceId"].as_str() != store.active_id.as_deref()
            {
                return Err(Failure(409, "当前实例已更改，请重新载入工作区".into()));
            }
            let target = manager
                .active_connection()?
                .ok_or_else(|| bad("请先添加并选择服务实例"))?;
            let path = body["path"]
                .as_str()
                .ok_or_else(|| bad("缺少 API 路径"))?
                .to_owned();
            let method = body["method"].as_str().unwrap_or("GET").to_owned();
            let mut content = body.get("body").filter(|value| !value.is_null()).cloned();
            drop(manager);
            let endpoint = path.split('?').next().unwrap_or("").to_owned();
            if endpoint.starts_with("/rest/config/gui") && method != "GET" {
                return Err(bad("服务 GUI 认证信息请在原生界面中修改"));
            }
            // Full-config updates must retain the credentials hidden from the client.
            if endpoint == "/rest/config" && method == "PUT" {
                let current = connection::syncthing_request(
                    target.clone(),
                    "/rest/config/gui".into(),
                    "GET".into(),
                    None,
                )
                .map_err(bad)?;
                if current.status != 200 {
                    return Err(bad("无法读取当前服务认证配置，本次设置未保存"));
                }
                let gui: Value =
                    serde_json::from_str(&current.body).map_err(|_| bad("当前服务认证配置无效"))?;
                if let Some(config) = content.as_mut().and_then(Value::as_object_mut) {
                    config.insert("gui".into(), gui);
                }
            }
            let mut response = connection::syncthing_request(
                target,
                path,
                method.clone(),
                content.map(|value| value.to_string()),
            )
            .map_err(|message| Failure(502, message))?;
            if method == "GET"
                && response.status == 200
                && matches!(endpoint.as_str(), "/rest/config" | "/rest/config/gui")
            {
                let mut config: Value =
                    serde_json::from_str(&response.body).map_err(|_| bad("服务配置无效"))?;
                let gui = if endpoint == "/rest/config" {
                    &mut config["gui"]
                } else {
                    &mut config
                };
                if let Some(gui) = gui.as_object_mut() {
                    gui.insert("apiKey".into(), json!(""));
                    let configured = gui
                        .get("password")
                        .and_then(Value::as_str)
                        .is_some_and(|password| !password.is_empty());
                    gui.insert(
                        "password".into(),
                        json!(if configured { "configured" } else { "" }),
                    );
                }
                response.body = config.to_string();
            }
            Ok(json!({ "status": response.status, "body": response.body }))
        }
        _ => Err(Failure(404, "管理接口不存在".into())),
    }
}

pub fn request(
    manager: &SharedManager,
    path: &str,
    method: &str,
    body: Value,
    token: &str,
) -> ApiResponse {
    match dispatch(manager, path, method, body, token) {
        Ok(value) => ApiResponse {
            status: 200,
            body: value.to_string(),
        },
        Err(Failure(status, message)) => ApiResponse {
            status,
            body: json!({ "error": message }).to_string(),
        },
    }
}

// Browser development uses the same backend as the desktop commands. Only loopback is allowed.
pub fn serve_http(manager: SharedManager, address: SocketAddr) -> std::result::Result<(), String> {
    if !address.ip().is_loopback() {
        return Err("管理后台只允许监听本机回环地址".into());
    }
    let server =
        tiny_http::Server::http(address).map_err(|error| format!("无法启动管理后台：{error}"))?;
    println!("Management backend listening on http://{address}");
    for mut http in server.incoming_requests() {
        let manager = manager.clone();
        thread::spawn(move || {
            let path = http.url().to_owned();
            let method = http.method().as_str().to_owned();
            let token = http
                .headers()
                .iter()
                .find(|header| header.field.equiv("Authorization"))
                .and_then(|header| header.value.as_str().strip_prefix("Bearer "))
                .unwrap_or("")
                .to_owned();
            let json_content = http.headers().iter().any(|header| {
                header.field.equiv("Content-Type")
                    && header.value.as_str().starts_with("application/json")
            });
            let mut bytes = Vec::new();
            let valid_host = http.headers().iter().any(|header| {
                header.field.equiv("Host")
                    && (header.value.as_str() == address.to_string()
                        || header.value.as_str() == format!("localhost:{}", address.port()))
            });
            let result = if !valid_host {
                ApiResponse {
                    status: 403,
                    body: json!({"error": "只接受本机管理地址"}).to_string(),
                }
            } else if method != "GET" && !json_content {
                ApiResponse {
                    status: 415,
                    body: json!({"error": "需要 JSON 请求"}).to_string(),
                }
            } else if std::io::Read::read_to_end(
                &mut http.as_reader().take(2 * 1024 * 1024 + 1),
                &mut bytes,
            )
            .is_err()
                || bytes.len() > 2 * 1024 * 1024
            {
                ApiResponse {
                    status: 413,
                    body: json!({"error": "请求内容过大"}).to_string(),
                }
            } else if let Ok(body) = if bytes.is_empty() {
                Ok(Value::Null)
            } else {
                serde_json::from_slice(&bytes)
            } {
                request(&manager, &path, &method, body, &token)
            } else {
                ApiResponse {
                    status: 400,
                    body: json!({"error": "无效的 JSON 请求"}).to_string(),
                }
            };
            let mut response =
                tiny_http::Response::from_string(result.body).with_status_code(result.status);
            response.add_header(
                tiny_http::Header::from_bytes("Content-Type", "application/json; charset=utf-8")
                    .unwrap(),
            );
            response
                .add_header(tiny_http::Header::from_bytes("Cache-Control", "no-store").unwrap());
            let _ = http.respond(response);
        });
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fixture(name: &str) -> (PathBuf, SharedManager) {
        let home =
            std::env::temp_dir().join(format!("syncthing-manager-{name}-{}", std::process::id()));
        let manager = Manager::new(home.clone(), PathBuf::from("missing-engine.exe"));
        (home, manager)
    }

    #[test]
    fn account_login_does_not_require_an_engine_and_logout_revokes_access() {
        let (home, manager) = fixture("account");
        assert_eq!(
            request(&manager, "/engine/start", "POST", Value::Null, "").status,
            401
        );
        let credentials = json!({"username": "test-admin", "password": "manager-test-password"});
        let created = request(&manager, "/account", "POST", credentials.clone(), "");
        assert_eq!(created.status, 200);
        let session: Value = serde_json::from_str(&created.body).unwrap();
        let token = session["token"].as_str().unwrap();
        assert_eq!(
            request(&manager, "/engine", "GET", Value::Null, token).status,
            200
        );
        assert!(
            !std::fs::read_to_string(home.join("account.json"))
                .unwrap()
                .contains("manager-test-password")
        );
        assert_eq!(
            request(&manager, "/account", "POST", credentials.clone(), "").status,
            409
        );
        assert_eq!(
            request(
                &manager,
                "/login",
                "POST",
                json!({"username": "test-admin", "password": "wrong"}),
                ""
            )
            .status,
            401
        );
        assert_eq!(
            request(&manager, "/logout", "POST", Value::Null, token).status,
            200
        );
        assert_eq!(
            request(&manager, "/engine", "GET", Value::Null, token).status,
            401
        );
        let reopened = Manager::new(home.clone(), PathBuf::from("missing-engine.exe"));
        assert_eq!(
            request(&reopened, "/login", "POST", credentials, "").status,
            200
        );
        std::fs::remove_file(home.join("account.json")).unwrap();
        std::fs::remove_dir(home).unwrap();
    }

    #[test]
    fn local_instance_endpoint_is_registered() {
        let (home, manager) = fixture("local-instance-route");
        std::fs::create_dir_all(&home).unwrap();
        manager
            .lock()
            .unwrap()
            .sessions
            .insert("test-session".into(), Instant::now());

        let response = request(
            &manager,
            "/instances/local",
            "POST",
            Value::Null,
            "test-session",
        );
        assert_eq!(response.status, 400);
        assert!(response.body.contains("本机服务尚未配置"));

        std::fs::remove_dir_all(home).unwrap();
    }

    #[test]
    fn private_engine_credentials_are_not_returned_in_connection_settings() {
        let (home, manager) = fixture("key");
        std::fs::create_dir_all(home.join("engine")).unwrap();
        std::fs::write(home.join("engine/config.xml"), "<configuration><gui tls=\"false\"><address>127.0.0.1:18387</address><apikey>private-engine-key</apikey></gui></configuration>").unwrap();
        manager
            .lock()
            .unwrap()
            .sessions
            .insert("test-session".into(), Instant::now());
        let response = request(&manager, "/connection", "GET", Value::Null, "test-session");
        assert_eq!(response.status, 200);
        assert!(!response.body.contains("private-engine-key"));
        assert!(response.body.contains("18387"));
        std::fs::remove_dir_all(home).unwrap();
    }

    #[test]
    fn stopped_engine_configuration_updates_only_local_device_and_gui_address() {
        let (home, _) = fixture("stopped-config");
        let engine_home = home.join("engine");
        std::fs::create_dir_all(&engine_home).unwrap();
        let config = engine_home.join("config.xml");
        std::fs::write(
            &config,
            r#"<configuration><device id="local" name="Old device"><address>dynamic</address></device><device id="remote" name="NAS"><address>dynamic</address></device><gui tls="false"><address>127.0.0.1:18387</address><apikey>private-engine-key</apikey></gui></configuration>"#,
        )
        .unwrap();

        update_stopped_engine_config(&config, "Desk & <Home>", "127.0.0.1:18388").unwrap();
        let updated = std::fs::read_to_string(&config).unwrap();
        assert!(updated.contains(r#"name="Desk &amp; &lt;Home&gt;""#));
        assert!(updated.contains(r#"name="NAS""#));
        assert!(updated.contains("127.0.0.1:18388"));
        assert!(updated.contains("private-engine-key"));
        assert_eq!(
            read_engine_device_name(&config).unwrap().as_deref(),
            Some("Desk & <Home>")
        );
        assert_eq!(
            read_engine_connection(&config).unwrap().unwrap().url,
            "http://127.0.0.1:18388"
        );

        std::fs::remove_dir_all(home).unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn legacy_connection_migrates_once_and_removing_active_does_not_select_another() {
        let (home, manager) = fixture("migration");
        std::fs::create_dir_all(&home).unwrap();
        std::fs::write(home.join("service-mode"), "external").unwrap();
        connection::write_connection_file(
            &home.join("connection.bin"),
            Some(Connection {
                url: "http://127.0.0.1:18388".into(),
                api_key: "legacy-instance-private-key".into(),
            }),
        )
        .unwrap();
        let backend = manager.lock().unwrap();
        let mut store = backend.instance_store().unwrap();
        let migrated_id = store.active_id.clone().unwrap();
        assert_eq!(store.instances.len(), 1);
        assert!(
            !std::fs::read_to_string(backend.store_path())
                .unwrap()
                .contains("legacy-instance-private-key")
        );
        assert_eq!(
            backend.active_connection().unwrap().unwrap().api_key,
            "legacy-instance-private-key"
        );
        let second_target = Connection {
            url: "https://nas.example:8384".into(),
            api_key: "second-private-key".into(),
        };
        let second = backend.new_instance("NAS".into(), &second_target).unwrap();
        connection::write_connection_file(
            &backend.credential_path(&second.id).unwrap(),
            Some(second_target),
        )
        .unwrap();
        store.instances.push(second.clone());
        backend.save_store(&store).unwrap();
        backend.remove_instance(&migrated_id).unwrap();
        let reopened = backend.instance_store().unwrap();
        assert!(reopened.active_id.is_none());
        assert_eq!(reopened.instances.len(), 1);
        assert_eq!(reopened.instances[0].id, second.id);
        assert!(backend.active_connection().unwrap().is_none());
        assert!(!backend.credential_path(&migrated_id).unwrap().exists());
        assert_eq!(
            backend
                .instance_connection(&second.id)
                .unwrap()
                .unwrap()
                .api_key,
            "second-private-key"
        );
        assert!(backend.credential_path("../connection").is_err());
        drop(backend);
        std::fs::remove_dir_all(home).unwrap();
    }
}
