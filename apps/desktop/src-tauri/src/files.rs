//! Read-only grants, created only by native user selection/drop. Paths never cross IPC.
use serde::Serialize;
use std::{
    collections::HashMap,
    fs::File,
    io::{Read, Seek, SeekFrom},
    path::PathBuf,
    sync::Mutex,
};
use tauri::{Emitter, Manager, State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;
const MAX_READ: usize = 512 * 1024;
const MAX_FILE: u64 = 512 * 1024 * 1024;
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Descriptor {
    id: String,
    name: String,
    size_bytes: u64,
}
struct Grant {
    file: File,
    size: u64,
}
#[derive(Default)]
pub struct Files {
    grants: Mutex<HashMap<String, Grant>>,
    next: std::sync::atomic::AtomicU64,
}
impl Files {
    pub fn clear(&self) {
        if let Ok(mut grants) = self.grants.lock() {
            grants.clear();
        }
    }
    fn open(&self, path: PathBuf) -> Result<Descriptor, &'static str> {
        let file = File::open(&path).map_err(|_| "file-read")?;
        let metadata = file.metadata().map_err(|_| "file-read")?;
        if !metadata.is_file() {
            return Err("file-read");
        }
        if metadata.len() > MAX_FILE {
            return Err("resource-limit");
        }
        let mut grants = self.grants.lock().map_err(|_| "internal")?;
        if grants.len() >= 104 {
            return Err("resource-limit");
        }
        let id = self
            .next
            .fetch_add(1, std::sync::atomic::Ordering::Relaxed)
            .to_string();
        let descriptor = Descriptor {
            id: id.clone(),
            name: path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned(),
            size_bytes: metadata.len(),
        };
        grants.insert(
            id,
            Grant {
                file,
                size: metadata.len(),
            },
        );
        Ok(descriptor)
    }
    fn read(&self, id: &str, offset: u64, length: usize) -> Result<Vec<u8>, &'static str> {
        if length > MAX_READ {
            return Err("resource-limit");
        }
        let mut grants = self.grants.lock().map_err(|_| "internal")?;
        let grant = grants.get_mut(id).ok_or("file-read")?;
        if offset
            .checked_add(length as u64)
            .is_none_or(|end| end > grant.size)
        {
            return Err("file-read");
        }
        let mut bytes = vec![0; length];
        grant
            .file
            .seek(SeekFrom::Start(offset))
            .map_err(|_| "file-read")?;
        grant.file.read_exact(&mut bytes).map_err(|_| "file-read")?;
        Ok(bytes)
    }
    fn close(&self, id: &str) -> Result<(), &'static str> {
        self.grants.lock().map_err(|_| "internal")?.remove(id);
        Ok(())
    }
}
fn authorize(window: &WebviewWindow) -> Result<(), &'static str> {
    if window.label() == "main" {
        Ok(())
    } else {
        Err("file-read")
    }
}
#[tauri::command]
pub async fn choose_pdf(
    window: WebviewWindow,
    state: State<'_, Files>,
    title: String,
) -> Result<Option<Descriptor>, &'static str> {
    authorize(&window)?;
    // Blocking OS dialog runs on a blocking task, never the WebView/UI thread.
    let dialog = window
        .dialog()
        .file()
        .set_title(title)
        .add_filter("PDF", &["pdf"]);
    let selected = tauri::async_runtime::spawn_blocking(move || dialog.blocking_pick_file())
        .await
        .map_err(|_| "file-read")?;
    selected
        .map(|file| {
            file.into_path()
                .map_err(|_| "file-read")
                .and_then(|path| state.open(path))
        })
        .transpose()
}
#[tauri::command]
pub async fn read_pdf_range(
    window: WebviewWindow,
    state: State<'_, Files>,
    id: String,
    offset: u64,
    length: usize,
) -> Result<tauri::ipc::Response, &'static str> {
    authorize(&window)?;
    state
        .read(&id, offset, length)
        .map(tauri::ipc::Response::new)
}
#[tauri::command]
pub fn close_pdf(
    window: WebviewWindow,
    state: State<'_, Files>,
    id: String,
) -> Result<(), &'static str> {
    authorize(&window)?;
    state.close(&id)
}
#[tauri::command]
pub async fn choose_pdfs(
    window: WebviewWindow,
    state: State<'_, Files>,
    title: String,
) -> Result<Vec<Descriptor>, &'static str> {
    authorize(&window)?;
    let dialog = window
        .dialog()
        .file()
        .set_title(title)
        .add_filter("PDF", &["pdf"]);
    let selected = tauri::async_runtime::spawn_blocking(move || dialog.blocking_pick_files())
        .await
        .map_err(|_| "file-read")?;
    let paths = selected
        .unwrap_or_default()
        .into_iter()
        .map(|file| file.into_path().map_err(|_| "file-read"))
        .collect::<Result<Vec<_>, _>>()?;
    open_many(&state, &paths)
}
#[tauri::command]
pub async fn choose_images(
    window: WebviewWindow,
    state: State<'_, Files>,
    title: String,
) -> Result<Vec<Descriptor>, &'static str> {
    authorize(&window)?;
    let dialog = window
        .dialog()
        .file()
        .set_title(title)
        .add_filter("Images", &["jpg", "jpeg", "png", "webp"]);
    let selected = tauri::async_runtime::spawn_blocking(move || dialog.blocking_pick_files())
        .await
        .map_err(|_| "file-read")?;
    let paths = selected
        .unwrap_or_default()
        .into_iter()
        .map(|file| file.into_path().map_err(|_| "file-read"))
        .collect::<Result<Vec<_>, _>>()?;
    open_many(&state, &paths)
}
fn open_many(state: &Files, paths: &[PathBuf]) -> Result<Vec<Descriptor>, &'static str> {
    if paths.len() > 100 {
        return Err("resource-limit");
    }
    let mut opened = Vec::new();
    for path in paths {
        match state.open(path.clone()) {
            Ok(descriptor) => opened.push(descriptor),
            Err(error) => {
                for descriptor in &opened {
                    let _ = state.close(&descriptor.id);
                }
                return Err(error);
            }
        }
    }
    Ok(opened)
}
pub fn dropped(window: &tauri::Window, paths: &[PathBuf]) {
    if window.label() != "main" {
        return;
    }
    let state = window.state::<Files>();
    match open_many(&state, paths) {
        Ok(descriptors) => {
            if window.emit("pdf-drop", &descriptors).is_err() {
                for descriptor in descriptors {
                    let _ = state.close(&descriptor.id);
                }
            }
        }
        Err(_) => {
            let _ = window.emit("pdf-drop-error", ());
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn grants_are_read_only_bounded_and_revoked() {
        let path = std::env::temp_dir().join(format!("pdf-grant-{}.pdf", std::process::id()));
        std::fs::write(&path, b"%PDF-1.7 test").unwrap();
        let files = Files::default();
        let descriptor = files.open(path.clone()).unwrap();
        assert_eq!(files.read(&descriptor.id, 0, 5).unwrap(), b"%PDF-");
        assert_eq!(
            files.read(&descriptor.id, 0, MAX_READ + 1),
            Err("resource-limit")
        );
        assert_eq!(files.read(&descriptor.id, u64::MAX, 1), Err("file-read"));
        assert_eq!(files.read("ungranted", 0, 1), Err("file-read"));
        files.clear();
        files.close(&descriptor.id).unwrap();
        assert_eq!(files.read(&descriptor.id, 0, 1), Err("file-read"));
        assert_eq!(std::fs::read(&path).unwrap(), b"%PDF-1.7 test");
        std::fs::remove_file(path).unwrap();
    }
    #[test]
    fn rejects_directories() {
        assert!(Files::default().open(std::env::temp_dir()).is_err());
    }
}
