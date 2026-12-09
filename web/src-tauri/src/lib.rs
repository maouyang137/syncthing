use tauri_plugin_dialog::DialogExt;
mod connection;

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
enum TextExportKind {
    Logs,
    SupportBundle,
}

// The caller supplies content, never a path. Only a path chosen in this save
// dialog can be written, and only the two supported text export types exist.
#[tauri::command]
async fn save_text_export(
    app: tauri::AppHandle,
    kind: TextExportKind,
    content: String,
) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (filename, filter, extensions) = match kind {
            TextExportKind::Logs => ("syncthing.log", "日志文本", &["log", "txt"][..]),
            TextExportKind::SupportBundle => ("support-bundle.json", "JSON", &["json"][..]),
        };
        let selected = app
            .dialog()
            .file()
            .set_title("保存数据导出")
            .set_file_name(filename)
            .add_filter(filter, extensions)
            .blocking_save_file();
        let Some(selected) = selected else {
            return Ok(false);
        };
        let path = selected
            .into_path()
            .map_err(|error| format!("无法使用所选保存位置：{error}"))?;
        std::fs::write(path, content.as_bytes())
            .map_err(|error| format!("无法保存导出文件：{error}"))?;
        Ok(true)
    })
    .await
    .map_err(|error| format!("导出任务失败：{error}"))?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // 选择文件夹路径与导出保存位置
        .plugin(tauri_plugin_dialog::init())
        // 用系统默认程序打开外部链接（文档、论坛、源代码等）
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            save_text_export,
            connection::syncthing_request,
            connection::load_connection,
            connection::save_connection,
        ])
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
