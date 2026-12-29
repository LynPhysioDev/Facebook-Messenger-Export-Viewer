use serde::Serialize;
use std::collections::hash_map::DefaultHasher;
use std::fs::{self, File};
use std::hash::{Hash, Hasher};
use std::io::{self, Read};
use std::path::{Path, PathBuf};
#[cfg(target_os = "macos")]
use tauri::webview::DownloadEvent;
use tauri::{Emitter, Manager, WebviewWindowBuilder};
use walkdir::WalkDir;
use zip::ZipArchive;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct JsonEntry {
    rel_path: String,
    name: String,
    content: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct MediaEntry {
    rel_path: String,
    name: String,
    disk_path: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportScanResult {
    is_zip: bool,
    root_path: String,
    json_files: Vec<JsonEntry>,
    media_files: Vec<MediaEntry>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ScanProgressPayload {
    phase: String,
    processed: usize,
    total: usize,
    detail: String,
}

fn is_media_filename(name: &str) -> bool {
    let lower = name.to_lowercase();
    [
        ".jpeg", ".jpg", ".png", ".webp", ".gif", ".mp4", ".mov", ".webm", ".mp3", ".wav", ".ogg",
        ".m4a", ".aac", ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".csv", ".txt",
    ]
    .iter()
    .any(|ext| lower.ends_with(ext))
}

fn normalize_rel(path: &str) -> String {
    path.replace('\\', "/")
}

fn extracted_media_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_cache_dir()
        .map(|dir| dir.join("extracted_media"))
        .map_err(|e| format!("Failed to resolve app cache dir: {}", e))
}

// Hashes the full path, so two archives that share a file name keep separate media.
fn extract_dir_name(path: &str) -> String {
    let mut hasher = DefaultHasher::new();
    path.hash(&mut hasher);
    format!("{:016x}", hasher.finish())
}

fn scan_export_source_sync(app: &tauri::AppHandle, path: String) -> Result<ExportScanResult, String> {
    let target = PathBuf::from(&path);
    if !target.exists() {
        return Err(format!("Path does not exist: {}", path));
    }

    let mut json_files = Vec::new();
    let mut media_files = Vec::new();

    if target.is_file()
        && target
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.eq_ignore_ascii_case("zip"))
            .unwrap_or(false)
    {
        let file = File::open(&target).map_err(|e| format!("Failed to open zip: {}", e))?;
        let mut archive =
            ZipArchive::new(file).map_err(|e| format!("Invalid zip archive: {}", e))?;

        let extract_root = extracted_media_dir(app)?.join(extract_dir_name(&path));
        if extract_root.exists() {
            let _ = fs::remove_dir_all(&extract_root);
        }
        fs::create_dir_all(&extract_root)
            .map_err(|e| format!("Failed to create cache dir: {}", e))?;

        let total = archive.len();
        let _ = app.emit(
            "archive-scan-progress",
            ScanProgressPayload {
                phase: "extracting".into(),
                processed: 0,
                total,
                detail: "Reading ZIP archive...".into(),
            },
        );

        for i in 0..total {
            if i % 25 == 0 || i + 1 == total {
                let _ = app.emit(
                    "archive-scan-progress",
                    ScanProgressPayload {
                        phase: "extracting".into(),
                        processed: i + 1,
                        total,
                        detail: format!("Scanning archive entries ({}/{})", i + 1, total),
                    },
                );
            }

            let mut entry = archive
                .by_index(i)
                .map_err(|e| format!("Failed reading zip entry: {}", e))?;
            if entry.is_dir() {
                continue;
            }

            let Some(enclosed) = entry.enclosed_name().map(|p| p.to_path_buf()) else {
                continue;
            };

            let rel_path = normalize_rel(&enclosed.to_string_lossy());
            let name = enclosed
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("")
                .to_string();

            if name.to_lowercase().ends_with(".json") {
                let mut bytes = Vec::new();
                entry
                    .read_to_end(&mut bytes)
                    .map_err(|e| format!("Failed reading {}: {}", rel_path, e))?;
                let content = String::from_utf8_lossy(&bytes).into_owned();
                json_files.push(JsonEntry {
                    rel_path,
                    name,
                    content,
                });
            } else if is_media_filename(&name) {
                let out_path = extract_root.join(&enclosed);
                if let Some(parent) = out_path.parent() {
                    fs::create_dir_all(parent)
                        .map_err(|e| format!("Failed creating parent dir: {}", e))?;
                }
                let mut out_file = File::create(&out_path)
                    .map_err(|e| format!("Failed extracting {}: {}", rel_path, e))?;
                io::copy(&mut entry, &mut out_file)
                    .map_err(|e| format!("Failed writing {}: {}", rel_path, e))?;

                media_files.push(MediaEntry {
                    rel_path,
                    name,
                    disk_path: out_path.to_string_lossy().into_owned(),
                });
            }
        }

        return Ok(ExportScanResult {
            is_zip: true,
            root_path: path,
            json_files,
            media_files,
        });
    }

    let _ = app.emit(
        "archive-scan-progress",
        ScanProgressPayload {
            phase: "scanning".into(),
            processed: 0,
            total: 0,
            detail: "Indexing folder contents...".into(),
        },
    );

    let mut visited = 0usize;
    for entry in WalkDir::new(&target).into_iter().filter_map(|e| e.ok()) {
        if !entry.file_type().is_file() {
            continue;
        }
        visited += 1;
        if visited % 50 == 0 {
            let _ = app.emit(
                "archive-scan-progress",
                ScanProgressPayload {
                    phase: "scanning".into(),
                    processed: visited,
                    total: 0,
                    detail: format!("Indexed {} files...", visited),
                },
            );
        }

        let full_path = entry.path();
        let rel = full_path.strip_prefix(&target).unwrap_or(full_path);
        let rel_path = normalize_rel(&rel.to_string_lossy());
        let name = full_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("")
            .to_string();

        if name.to_lowercase().ends_with(".json") {
            if let Ok(bytes) = fs::read(full_path) {
                let content = String::from_utf8_lossy(&bytes).into_owned();
                json_files.push(JsonEntry {
                    rel_path,
                    name,
                    content,
                });
            }
        } else if is_media_filename(&name) {
            media_files.push(MediaEntry {
                rel_path,
                name,
                disk_path: full_path.to_string_lossy().into_owned(),
            });
        }
    }

    Ok(ExportScanResult {
        is_zip: false,
        root_path: path,
        json_files,
        media_files,
    })
}

#[tauri::command]
async fn scan_export_source(app: tauri::AppHandle, path: String) -> Result<ExportScanResult, String> {
    let app_handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || scan_export_source_sync(&app_handle, path))
        .await
        .map_err(|e| format!("Archive scan worker failed: {}", e))?
}

#[tauri::command]
async fn prune_extracted_media(app: tauri::AppHandle, keep: Vec<String>) -> Result<(), String> {
    let keep: Vec<String> = keep.iter().map(|path| extract_dir_name(path)).collect();
    let Ok(entries) = fs::read_dir(extracted_media_dir(&app)?) else {
        return Ok(()); // Nothing has been extracted yet
    };
    for entry in entries.flatten() {
        if !keep.iter().any(|name| entry.file_name() == name.as_str()) {
            let _ = fs::remove_dir_all(entry.path());
        }
    }
    Ok(())
}

#[tauri::command]
async fn read_binary_file(path: String) -> Result<Vec<u8>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        fs::read(Path::new(&path)).map_err(|e| format!("Failed to read file {}: {}", path, e))
    })
    .await
    .map_err(|e| format!("File read worker failed: {}", e))?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let window = WebviewWindowBuilder::from_config(app, &app.config().app.windows[0])?;
            // WKWebView cancels every download unless a handler accepts it.
            #[cfg(target_os = "macos")]
            let window = window.on_download(|webview, event| {
                if let DownloadEvent::Finished { success: true, .. } = event {
                    if let Ok(dir) = webview.path().download_dir() {
                        let _ = tauri_plugin_opener::open_path(dir, None::<&str>);
                    }
                }
                true
            });
            window.build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            scan_export_source,
            prune_extracted_media,
            read_binary_file
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
