use serde::{Deserialize, Serialize};
use std::path::Path;
use std::time::Duration;
use tauri::Manager;

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Connection {
    url: String,
    api_key: String,
}

fn base_url(connection: &Connection) -> Result<reqwest::Url, String> {
    let mut url = reqwest::Url::parse(&connection.url).map_err(|_| "服务地址无效")?;
    if !matches!(url.scheme(), "http" | "https")
        || url.host_str().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err("仅支持不含账号或查询参数的 HTTP / HTTPS 服务地址".into());
    }
    if connection.api_key.trim().is_empty() {
        return Err("API Key 不能为空".into());
    }
    let path = format!("{}/", url.path().trim_end_matches('/'));
    url.set_path(&path);
    Ok(url)
}

#[derive(Serialize)]
pub struct ApiResponse {
    status: u16,
    body: String,
}

#[tauri::command]
pub async fn syncthing_request(
    connection: Connection,
    path: String,
    method: String,
    body: Option<String>,
) -> Result<ApiResponse, String> {
    if !path.starts_with("/rest/") || path.contains("..") || path.contains(['\\', '#']) {
        return Err("无效的 API 路径".into());
    }
    let method = match method.as_str() {
        "GET" => reqwest::Method::GET,
        "POST" => reqwest::Method::POST,
        "PATCH" => reqwest::Method::PATCH,
        "PUT" => reqwest::Method::PUT,
        "DELETE" => reqwest::Method::DELETE,
        _ => return Err("不支持的请求方法".into()),
    };
    let url = base_url(&connection)?
        .join(path.trim_start_matches('/'))
        .map_err(|_| "API 地址无效")?;
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|_| "无法创建网络客户端")?;
    let mut request = client
        .request(method, url)
        .header("X-API-Key", &connection.api_key);
    if let Some(body) = body {
        request = request
            .header("Content-Type", "application/json")
            .body(body);
    }
    let response = request
        .send()
        .await
        .map_err(|_| "无法连接 Syncthing，请检查地址与证书")?;
    let status = response.status().as_u16();
    let body = response
        .text()
        .await
        .map_err(|_| "无法读取 Syncthing 响应")?;
    Ok(ApiResponse { status, body })
}

// DPAPI 密文只能由同一 Windows 用户解密；不使用明文密钥文件作为后备。
#[cfg(windows)]
fn protect(bytes: &[u8], encrypt: bool) -> Result<Vec<u8>, String> {
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::Foundation::LocalFree;
    use windows_sys::Win32::Security::Cryptography::{
        CRYPT_INTEGER_BLOB, CRYPTPROTECT_UI_FORBIDDEN, CryptProtectData, CryptUnprotectData,
    };
    let input = CRYPT_INTEGER_BLOB {
        cbData: bytes.len() as u32,
        pbData: bytes.as_ptr() as *mut u8,
    };
    let mut output = CRYPT_INTEGER_BLOB {
        cbData: 0,
        pbData: null_mut(),
    };
    // Windows allocates output with LocalAlloc; copy it before freeing that buffer.
    let success = unsafe {
        if encrypt {
            CryptProtectData(
                &input,
                null(),
                null(),
                null(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        } else {
            CryptUnprotectData(
                &input,
                null_mut(),
                null(),
                null(),
                null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut output,
            )
        }
    };
    if success == 0 {
        return Err("无法加密或解密连接配置".into());
    }
    let result =
        unsafe { std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec() };
    unsafe {
        LocalFree(output.pbData.cast());
    }
    Ok(result)
}

#[cfg(not(windows))]
fn protect(_bytes: &[u8], _encrypt: bool) -> Result<Vec<u8>, String> {
    Err("此平台尚未支持安全保存密钥，请取消记住连接".into())
}

#[tauri::command]
pub fn load_connection(app: tauri::AppHandle) -> Result<Option<Connection>, String> {
    let path = app
        .path()
        .app_config_dir()
        .map_err(|_| "无法定位配置目录")?
        .join("connection.bin");
    read_connection_file(&path)
}

fn read_connection_file(path: &Path) -> Result<Option<Connection>, String> {
    let bytes = match std::fs::read(path) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(_) => return Err("无法读取连接配置".into()),
    };
    let connection: Connection = serde_json::from_slice(&protect(&bytes, false)?)
        .map_err(|_| "连接配置已损坏，请重新连接")?;
    base_url(&connection)?;
    Ok(Some(connection))
}

#[tauri::command]
pub fn save_connection(
    app: tauri::AppHandle,
    connection: Option<Connection>,
) -> Result<(), String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|_| "无法定位配置目录")?;
    let path = dir.join("connection.bin");
    write_connection_file(&path, connection)
}

fn write_connection_file(path: &Path, connection: Option<Connection>) -> Result<(), String> {
    let Some(connection) = connection else {
        return match std::fs::remove_file(path) {
            Ok(()) => Ok(()),
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(_) => Err("无法清除连接配置".into()),
        };
    };
    base_url(&connection)?;
    let plain = serde_json::to_vec(&connection).map_err(|_| "无法保存连接配置")?;
    let encrypted = protect(&plain, true)?;
    let dir = path.parent().ok_or("无法定位配置目录")?;
    std::fs::create_dir_all(dir).map_err(|_| "无法创建配置目录")?;
    let pending = path.with_extension("tmp");
    std::fs::write(&pending, encrypted).map_err(|_| "无法写入连接配置")?;
    std::fs::rename(pending, path).map_err(|_| "无法完成连接配置保存".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[ignore = "requires an isolated Syncthing instance and SYNCTHING_TEST_URL / SYNCTHING_TEST_API_KEY"]
    fn native_transport_reads_real_syncthing_and_rejects_wrong_key() {
        let connection = Connection {
            url: std::env::var("SYNCTHING_TEST_URL").expect("SYNCTHING_TEST_URL"),
            api_key: std::env::var("SYNCTHING_TEST_API_KEY").expect("SYNCTHING_TEST_API_KEY"),
        };
        tauri::async_runtime::block_on(async {
            let result = syncthing_request(
                connection.clone(),
                "/rest/system/status".into(),
                "GET".into(),
                None,
            )
            .await
            .unwrap();
            assert_eq!(result.status, 200);
            let status: serde_json::Value = serde_json::from_str(&result.body).unwrap();
            assert!(status["myID"].as_str().unwrap().len() > 50);
            let wrong = Connection {
                api_key: "wrong-test-key".into(),
                ..connection
            };
            let result = syncthing_request(wrong, "/rest/system/status".into(), "GET".into(), None)
                .await
                .unwrap();
            assert_eq!(result.status, 403);
        });
    }

    #[test]
    fn rejects_non_http_and_embedded_credentials() {
        for url in [
            "file:///etc/passwd",
            "http://user:secret@localhost",
            "http://localhost/?key=x",
            "http://localhost/#x",
        ] {
            assert!(
                base_url(&Connection {
                    url: url.into(),
                    api_key: "key".into()
                })
                .is_err()
            );
        }
        let url = base_url(&Connection {
            url: "http://127.0.0.1:8384/proxy".into(),
            api_key: "key".into(),
        })
        .unwrap();
        assert_eq!(
            url.join("rest/system/status").unwrap().as_str(),
            "http://127.0.0.1:8384/proxy/rest/system/status"
        );
    }

    #[cfg(windows)]
    #[test]
    fn credential_roundtrip_uses_ciphertext() {
        let plain = b"credential-roundtrip-test";
        let encrypted = protect(plain, true).unwrap();
        assert!(!encrypted.windows(plain.len()).any(|part| part == plain));
        assert_eq!(protect(&encrypted, false).unwrap(), plain);
        assert!(protect(b"corrupted", false).is_err());
    }

    #[cfg(windows)]
    #[test]
    fn saved_connection_can_be_reopened_updated_and_forgotten() {
        let dir =
            std::env::temp_dir().join(format!("syncthing-credentials-{}", std::process::id()));
        let path = dir.join("connection.bin");
        write_connection_file(&path, None).unwrap();
        assert!(read_connection_file(&path).unwrap().is_none());
        let connection = Connection {
            url: "http://127.0.0.1:8384".into(),
            api_key: "saved-test-credential".into(),
        };
        write_connection_file(&path, Some(connection)).unwrap();
        let stored = std::fs::read(&path).unwrap();
        assert!(
            !stored
                .windows(21)
                .any(|part| part == b"saved-test-credential")
        );
        assert_eq!(
            read_connection_file(&path).unwrap().unwrap().api_key,
            "saved-test-credential"
        );
        let updated = Connection {
            url: "https://localhost:8385".into(),
            api_key: "updated-test-credential".into(),
        };
        write_connection_file(&path, Some(updated)).unwrap();
        assert_eq!(
            read_connection_file(&path).unwrap().unwrap().url,
            "https://localhost:8385"
        );
        write_connection_file(&path, None).unwrap();
        assert!(read_connection_file(&path).unwrap().is_none());
        std::fs::remove_dir(dir).unwrap();
    }
}
