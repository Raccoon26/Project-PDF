//! Save As grants: native-selected destination only; new file, atomic no-clobber publication.
use std::{
    borrow::Cow,
    collections::HashMap,
    fs::{File, OpenOptions},
    io::Write,
    path::PathBuf,
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
};
use tauri::{
    ipc::{InvokeBody, Request},
    State, WebviewWindow,
};
use tauri_plugin_dialog::DialogExt;
const MAX_OUTPUT: u64 = 128 * 1024 * 1024;
const MAX_CHUNK: usize = 256 * 1024;

fn chunk(body: &InvokeBody) -> Result<Cow<'_, [u8]>, &'static str> {
    match body {
        InvokeBody::Raw(bytes) => Ok(Cow::Borrowed(bytes)),
        InvokeBody::Json(value) => {
            // Tauri's postMessage fallback serializes a Uint8Array as a JSON array.
            let bytes = value.as_array().ok_or("invalid-output")?;
            if !(1..=MAX_CHUNK).contains(&bytes.len()) {
                return Err("memory-pressure");
            }
            bytes
                .iter()
                .map(|value| {
                    value
                        .as_u64()
                        .and_then(|byte| u8::try_from(byte).ok())
                        .ok_or("invalid-output")
                })
                .collect::<Result<Vec<_>, _>>()
                .map(Cow::Owned)
        }
    }
}
fn io_error(error: std::io::Error) -> &'static str {
    match error.kind() {
        std::io::ErrorKind::PermissionDenied => "permission-denied",
        std::io::ErrorKind::StorageFull | std::io::ErrorKind::QuotaExceeded => "storage-full",
        std::io::ErrorKind::AlreadyExists => "permission-denied",
        _ => "write-failed",
    }
}
struct Grant {
    file: File,
    temporary: PathBuf,
    destination: PathBuf,
    expected: u64,
    written: u64,
}
impl Drop for Grant {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.temporary);
    }
}
#[derive(Default)]
pub struct Outputs {
    grants: Mutex<HashMap<String, Grant>>,
    next: AtomicU64,
}
impl Outputs {
    pub fn clear(&self) {
        if let Ok(mut grants) = self.grants.lock() {
            grants.clear();
        }
    }
    fn begin(&self, destination: PathBuf, size: u64) -> Result<String, &'static str> {
        if !(1..=MAX_OUTPUT).contains(&size) {
            return Err("memory-pressure");
        }
        if destination.exists() {
            return Err("permission-denied");
        }
        let parent = destination.parent().ok_or("write-failed")?;
        let mut grants = self.grants.lock().map_err(|_| "write-failed")?;
        if !grants.is_empty() {
            return Err("write-failed");
        }
        for _ in 0..16 {
            let counter = self.next.fetch_add(1, Ordering::Relaxed);
            let id = format!("{}-{counter}", std::process::id());
            let temporary = parent.join(format!(".pdfneko-{id}.tmp"));
            let mut options = OpenOptions::new();
            options.write(true).create_new(true);
            #[cfg(unix)]
            {
                use std::os::unix::fs::OpenOptionsExt;
                options.mode(0o600);
            }
            match options.open(&temporary) {
                Ok(file) => {
                    grants.insert(
                        id.clone(),
                        Grant {
                            file,
                            temporary,
                            destination,
                            expected: size,
                            written: 0,
                        },
                    );
                    return Ok(id);
                }
                Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => continue,
                Err(error) => return Err(io_error(error)),
            }
        }
        Err("write-failed")
    }
    fn write(&self, id: &str, bytes: &[u8]) -> Result<(), &'static str> {
        if bytes.is_empty() || bytes.len() > MAX_CHUNK {
            return Err("memory-pressure");
        }
        let mut grants = self.grants.lock().map_err(|_| "write-failed")?;
        let grant = grants.get_mut(id).ok_or("permission-denied")?;
        if grant.written + bytes.len() as u64 > grant.expected {
            return Err("invalid-output");
        }
        if grant.written == 0
            && !crate::formats::single_signature(
                grant
                    .destination
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or_default(),
                bytes,
            )
        {
            return Err("invalid-output");
        }
        grant.file.write_all(bytes).map_err(io_error)?;
        grant.written += bytes.len() as u64;
        Ok(())
    }
    fn finish(&self, id: &str, commit: bool) -> Result<(), &'static str> {
        let grant = self
            .grants
            .lock()
            .map_err(|_| "write-failed")?
            .remove(id)
            .ok_or("permission-denied")?;
        if !commit {
            return Ok(());
        }
        if grant.written != grant.expected {
            return Err("invalid-output");
        }
        grant.file.sync_all().map_err(io_error)?;
        // Unlike rename, hard_link cannot replace an existing path (including a symlink).
        // Same-directory temp keeps this on one filesystem; unsupported filesystems fail safely.
        std::fs::hard_link(&grant.temporary, &grant.destination).map_err(io_error)?;
        Ok(())
    }
}
fn authorize(window: &WebviewWindow) -> Result<(), &'static str> {
    if window.label() == "main" {
        Ok(())
    } else {
        Err("permission-denied")
    }
}
#[tauri::command]
pub async fn choose_output(
    window: WebviewWindow,
    state: State<'_, Outputs>,
    title: String,
    name: String,
    size: u64,
) -> Result<Option<String>, &'static str> {
    authorize(&window)?;
    if name.len() > 256
        || name.contains(['/', '\\', '\0'])
        || crate::formats::single_extension(&name.to_lowercase()).is_none()
    {
        return Err("permission-denied");
    }
    if !(1..=MAX_OUTPUT).contains(&size) {
        return Err("memory-pressure");
    }
    let folded = name.to_lowercase();
    let extension = crate::formats::single_extension(&folded)
        .ok_or("invalid-output")?
        .to_owned();
    if extension == "json" && size > 1024 * 1024 {
        return Err("memory-pressure");
    }
    let dialog = window
        .dialog()
        .file()
        .set_title(title)
        .set_file_name(name)
        .add_filter(extension.to_uppercase(), &[&extension]);
    let selected = tauri::async_runtime::spawn_blocking(move || dialog.blocking_save_file())
        .await
        .map_err(|_| "write-failed")?;
    selected
        .map(|file| {
            file.into_path()
                .map_err(|_| "write-failed")
                .and_then(|path| {
                    if path
                        .extension()
                        .and_then(|s| s.to_str())
                        .map(str::to_lowercase)
                        .as_deref()
                        != Some(extension.as_str())
                    {
                        return Err("invalid-output");
                    }
                    state.begin(path, size)
                })
        })
        .transpose()
}
#[tauri::command]
pub async fn write_output(
    window: WebviewWindow,
    state: State<'_, Outputs>,
    request: Request<'_>,
) -> Result<(), &'static str> {
    authorize(&window)?;
    let id = request
        .headers()
        .get("x-pdfneko-output")
        .and_then(|value| value.to_str().ok())
        .ok_or("permission-denied")?;
    state.write(id, &chunk(request.body())?)
}
#[tauri::command]
pub async fn finish_output(
    window: WebviewWindow,
    state: State<'_, Outputs>,
    id: String,
    commit: bool,
) -> Result<(), &'static str> {
    authorize(&window)?;
    state.finish(&id, commit)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn chunk_accepts_raw_bytes_and_checks_the_post_message_fallback() {
        let raw = InvokeBody::Raw(vec![0, 128, 255]);
        assert!(matches!(chunk(&raw), Ok(Cow::Borrowed([0, 128, 255]))));
        let json = |value: Vec<i32>| InvokeBody::Json(value.into());
        assert_eq!(
            chunk(&json(vec![0, 128, 255])).unwrap().as_ref(),
            &[0, 128, 255]
        );
        assert_eq!(chunk(&json(vec![])), Err("memory-pressure"));
        assert_eq!(chunk(&json(vec![256])), Err("invalid-output"));
        assert_eq!(chunk(&json(vec![-1])), Err("invalid-output"));
        assert_eq!(
            chunk(&InvokeBody::Json(vec![1.25].into())),
            Err("invalid-output")
        );
        assert_eq!(
            chunk(&InvokeBody::Json("not an array".into())),
            Err("invalid-output")
        );
    }
    fn directory(label: &str) -> PathBuf {
        let path =
            std::env::temp_dir().join(format!("pdfneko-output-{}-{label}", std::process::id()));
        std::fs::create_dir(&path).unwrap();
        path
    }
    #[test]
    fn maps_storage_and_permission_failures_without_path_details() {
        assert_eq!(
            io_error(std::io::Error::from(std::io::ErrorKind::StorageFull)),
            "storage-full"
        );
        assert_eq!(
            io_error(std::io::Error::from(std::io::ErrorKind::PermissionDenied)),
            "permission-denied"
        );
        assert_eq!(
            io_error(std::io::Error::other("private/path/details")),
            "write-failed"
        );
        let state = Outputs::default();
        assert_eq!(
            state.begin(std::env::temp_dir().join("unused.pdf"), MAX_OUTPUT + 1),
            Err("memory-pressure")
        );
    }
    #[test]
    fn saves_new_file_and_never_overwrites() {
        let dir = directory("save");
        let destination = dir.join("報告.pdf");
        let state = Outputs::default();
        let id = state.begin(destination.clone(), 9).unwrap();
        state.write(&id, b"%PDF-test").unwrap();
        state.finish(&id, true).unwrap();
        assert_eq!(std::fs::read(&destination).unwrap(), b"%PDF-test");
        assert_eq!(
            state.begin(destination.clone(), 9),
            Err("permission-denied")
        );
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 1);
        std::fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn rejects_partial_unknown_and_oversized_writes_and_cleans_temporary_files() {
        let dir = directory("abort");
        let destination = dir.join("test.pdf");
        let state = Outputs::default();
        assert_eq!(
            state.write("unknown", b"%PDF-test"),
            Err("permission-denied")
        );
        let id = state.begin(destination.clone(), 20).unwrap();
        assert_eq!(state.write(&id, b"not a PDF"), Err("invalid-output"));
        assert_eq!(
            state.write(&id, &vec![0; MAX_CHUNK + 1]),
            Err("memory-pressure")
        );
        state.write(&id, b"%PDF-test").unwrap();
        assert_eq!(state.finish(&id, true), Err("invalid-output"));
        assert!(!destination.exists());
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 0);
        let _id = state.begin(destination, 20).unwrap();
        state.clear();
        assert_eq!(std::fs::read_dir(&dir).unwrap().count(), 0);
        std::fs::remove_dir_all(dir).unwrap();
    }
    #[test]
    fn races_cannot_replace_an_existing_destination() {
        let dir = directory("race");
        let destination = dir.join("test.pdf");
        let state = Outputs::default();
        let id = state.begin(destination.clone(), 9).unwrap();
        state.write(&id, b"%PDF-test").unwrap();
        std::fs::write(&destination, b"original").unwrap();
        assert_eq!(state.finish(&id, true), Err("permission-denied"));
        assert_eq!(std::fs::read(&destination).unwrap(), b"original");
        std::fs::remove_dir_all(dir).unwrap();
    }
}
