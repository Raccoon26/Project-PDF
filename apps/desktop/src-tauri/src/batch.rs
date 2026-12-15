//! Folder-scoped output grants. Stage every validated PDF before no-clobber publication.
//! Publication is atomic per file, not per batch. A later collision reports partial-output;
//! already published validated files are retained, never deleted through a racy path rollback.
use std::{
    collections::{HashMap, HashSet},
    fs::File,
    io::Write,
    path::PathBuf,
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
};
use tauri::{State, WebviewWindow};
use tauri_plugin_dialog::DialogExt;
const MAX_BYTES: u64 = 128 * 1024 * 1024;
const MAX_CHUNK: usize = 256 * 1024;
fn io_error(error: std::io::Error) -> &'static str {
    match error.kind() {
        std::io::ErrorKind::PermissionDenied | std::io::ErrorKind::AlreadyExists => {
            "permission-denied"
        }
        std::io::ErrorKind::StorageFull | std::io::ErrorKind::QuotaExceeded => "storage-full",
        _ => "write-failed",
    }
}
fn names_valid(names: &[String]) -> bool {
    if names.is_empty() || names.len() > 2000 {
        return false;
    }
    let mut seen = HashSet::new();
    names.iter().all(|name| {
        let folded = name.to_lowercase();
        let stem = folded.split('.').next().unwrap_or_default();
        let reserved = ["con", "prn", "aux", "nul"].contains(&stem)
            || ((stem.starts_with("com") || stem.starts_with("lpt"))
                && stem.len() == 4
                && matches!(stem.as_bytes()[3], b'1'..=b'9'));
        !reserved
            && name.len() <= 200
            && crate::formats::extension(&folded).is_some()
            && !name.chars().any(|c| {
                c.is_control()
                    || "<>:\"/\\|?*".contains(c)
                    || matches!(c, '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}')
            })
            && seen.insert(folded)
    })
}
struct Active {
    file: File,
    size: u64,
    written: u64,
}
struct Batch {
    folder: PathBuf,
    stage: PathBuf,
    names: Vec<String>,
    completed: usize,
    active: Option<Active>,
    // The existing name limit bounds these Windows handles until publish or abort.
    #[cfg(windows)]
    staged_files: Vec<File>,
    total: u64,
}
impl Drop for Batch {
    fn drop(&mut self) {
        self.active = None;
        #[cfg(windows)]
        self.staged_files.clear();
        #[cfg(not(windows))]
        for name in &self.names {
            let _ = std::fs::remove_file(self.stage.join(name));
        }
        // Never recursively delete a path: unrelated entries must not be removed.
        let _ = std::fs::remove_dir(&self.stage);
    }
}
impl Batch {
    fn write(
        &mut self,
        name: &str,
        size: u64,
        offset: u64,
        bytes: &[u8],
    ) -> Result<(), &'static str> {
        if self.names.get(self.completed).map(String::as_str) != Some(name)
            || bytes.is_empty()
            || bytes.len() > MAX_CHUNK
            || size == 0
            || size > MAX_BYTES
        {
            return Err("invalid-output");
        }
        if self.active.is_none() {
            if offset != 0 || !crate::formats::signature(name, bytes) {
                return Err("invalid-output");
            }
            if self.total + size > MAX_BYTES {
                return Err("memory-pressure");
            }
            self.active = Some(Active {
                file: crate::staged::open(&self.stage.join(name)).map_err(io_error)?,
                size,
                written: 0,
            });
            self.total += size;
        }
        let active = self.active.as_mut().ok_or("invalid-output")?;
        if offset != active.written
            || size != active.size
            || offset
                .checked_add(bytes.len() as u64)
                .is_none_or(|n| n > size)
        {
            return Err("invalid-output");
        }
        active.file.write_all(bytes).map_err(io_error)?;
        active.written += bytes.len() as u64;
        if active.written == active.size {
            active.file.sync_all().map_err(io_error)?;
            #[cfg(windows)]
            if let Some(finished) = self.active.take() {
                self.staged_files.push(finished.file);
            }
            #[cfg(not(windows))]
            {
                self.active = None;
            }
            self.completed += 1;
        }
        Ok(())
    }
    fn publish(self) -> Result<(), &'static str> {
        if self.active.is_some() || self.completed != self.names.len() {
            return Err("invalid-output");
        }
        for (published, name) in self.names.iter().enumerate() {
            if let Err(error) = std::fs::hard_link(self.stage.join(name), self.folder.join(name)) {
                return Err(if published > 0 {
                    "partial-output"
                } else {
                    io_error(error)
                });
            }
        }
        Ok(())
    }
}
#[derive(Default)]
pub struct Batches {
    grants: Mutex<HashMap<String, Batch>>,
    next: AtomicU64,
}
impl Batches {
    pub fn clear(&self) {
        if let Ok(mut grants) = self.grants.lock() {
            grants.clear();
        }
    }
    fn begin(&self, folder: PathBuf, names: Vec<String>) -> Result<String, &'static str> {
        if !names_valid(&names) {
            return Err("invalid-operation");
        }
        if !folder.is_dir() {
            return Err("write-failed");
        }
        for name in &names {
            if std::fs::symlink_metadata(folder.join(name)).is_ok() {
                return Err("permission-denied");
            }
        }
        let mut grants = self.grants.lock().map_err(|_| "write-failed")?;
        if !grants.is_empty() {
            return Err("invalid-operation");
        }
        for _ in 0..16 {
            let id = format!(
                "{}-{}",
                std::process::id(),
                self.next.fetch_add(1, Ordering::Relaxed)
            );
            let stage = folder.join(format!(".pdfneko-batch-{id}.tmp"));
            let builder = std::fs::DirBuilder::new();
            #[cfg(unix)]
            let builder = {
                use std::os::unix::fs::DirBuilderExt;
                let mut builder = builder;
                builder.mode(0o700);
                builder
            };
            match builder.create(&stage) {
                Ok(()) => {
                    grants.insert(
                        id.clone(),
                        Batch {
                            folder,
                            stage,
                            names,
                            completed: 0,
                            active: None,
                            #[cfg(windows)]
                            staged_files: Vec::new(),
                            total: 0,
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
    fn write(
        &self,
        id: &str,
        name: &str,
        size: u64,
        offset: u64,
        bytes: &[u8],
    ) -> Result<(), &'static str> {
        self.grants
            .lock()
            .map_err(|_| "write-failed")?
            .get_mut(id)
            .ok_or("permission-denied")?
            .write(name, size, offset, bytes)
    }
    fn take(&self, id: &str) -> Result<Batch, &'static str> {
        self.grants
            .lock()
            .map_err(|_| "write-failed")?
            .remove(id)
            .ok_or("permission-denied")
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
pub async fn choose_batch(
    window: WebviewWindow,
    state: State<'_, Batches>,
    title: String,
    names: Vec<String>,
) -> Result<Option<String>, &'static str> {
    authorize(&window)?;
    if !names_valid(&names) {
        return Err("invalid-operation");
    }
    let dialog = window.dialog().file().set_title(title);
    let folder = tauri::async_runtime::spawn_blocking(move || dialog.blocking_pick_folder())
        .await
        .map_err(|_| "write-failed")?;
    folder
        .map(|folder| state.begin(folder.into_path().map_err(|_| "write-failed")?, names))
        .transpose()
}
#[tauri::command]
pub async fn write_batch(
    window: WebviewWindow,
    state: State<'_, Batches>,
    id: String,
    name: String,
    size: u64,
    offset: u64,
    bytes: Vec<u8>,
) -> Result<(), &'static str> {
    authorize(&window)?;
    state.write(&id, &name, size, offset, &bytes)
}
#[tauri::command]
pub async fn finish_batch(
    window: WebviewWindow,
    state: State<'_, Batches>,
    id: String,
    commit: bool,
) -> Result<(), &'static str> {
    authorize(&window)?;
    let batch = state.take(&id)?;
    tauri::async_runtime::spawn_blocking(move || {
        if commit {
            batch.publish()
        } else {
            drop(batch);
            Ok(())
        }
    })
    .await
    .map_err(|_| "write-failed")?
}
#[cfg(test)]
mod tests {
    use super::*;
    static NEXT: AtomicU64 = AtomicU64::new(0);
    struct Folder(PathBuf);
    impl Folder {
        fn new() -> Self {
            let path = std::env::temp_dir().join(format!(
                "pdf-batch-test-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
            std::fs::create_dir(&path).unwrap();
            Self(path)
        }
    }
    impl Drop for Folder {
        fn drop(&mut self) {
            std::fs::remove_dir_all(&self.0).unwrap();
        }
    }
    fn names() -> Vec<String> {
        vec!["보고서-001.pdf".into(), "report-002.pdf".into()]
    }
    const PDF: &[u8] = b"%PDF-1.7 synthetic";
    fn fill(batches: &Batches, id: &str) {
        for name in names() {
            batches.write(id, &name, PDF.len() as u64, 0, PDF).unwrap();
        }
    }
    #[test]
    fn publishes_exact_bytes_and_revokes_grant() {
        let folder = Folder::new();
        let batches = Batches::default();
        let id = batches.begin(folder.0.clone(), names()).unwrap();
        fill(&batches, &id);
        for name in names() {
            assert!(!folder.0.join(name).exists());
        }
        batches.take(&id).unwrap().publish().unwrap();
        for name in names() {
            assert_eq!(std::fs::read(folder.0.join(name)).unwrap(), PDF);
        }
        assert!(batches.take(&id).is_err());
        assert_eq!(std::fs::read_dir(&folder.0).unwrap().count(), 2);
    }
    #[test]
    fn abort_cleans_staging_and_never_publishes() {
        let folder = Folder::new();
        let batches = Batches::default();
        let id = batches.begin(folder.0.clone(), names()).unwrap();
        fill(&batches, &id);
        drop(batches.take(&id).unwrap());
        assert_eq!(std::fs::read_dir(&folder.0).unwrap().count(), 0);
    }
    #[test]
    fn collision_is_no_clobber_and_partial_publication_is_explicit() {
        let folder = Folder::new();
        let batches = Batches::default();
        let id = batches.begin(folder.0.clone(), names()).unwrap();
        fill(&batches, &id);
        std::fs::write(folder.0.join(&names()[1]), b"original").unwrap();
        assert_eq!(batches.take(&id).unwrap().publish(), Err("partial-output"));
        assert_eq!(std::fs::read(folder.0.join(&names()[0])).unwrap(), PDF);
        assert_eq!(
            std::fs::read(folder.0.join(&names()[1])).unwrap(),
            b"original"
        );
        assert_eq!(std::fs::read_dir(&folder.0).unwrap().count(), 2);
    }
    #[test]
    fn incomplete_invalid_order_and_bounds_fail_safely() {
        let folder = Folder::new();
        let batches = Batches::default();
        let id = batches.begin(folder.0.clone(), names()).unwrap();
        assert_eq!(
            batches.write(&id, &names()[1], PDF.len() as u64, 0, PDF),
            Err("invalid-output")
        );
        assert_eq!(
            batches.write(&id, &names()[0], 10, u64::MAX, PDF),
            Err("invalid-output")
        );
        assert_eq!(batches.take(&id).unwrap().publish(), Err("invalid-output"));
        assert_eq!(std::fs::read_dir(&folder.0).unwrap().count(), 0);
    }
    #[test]
    fn image_batches_validate_signatures_and_preserve_colliding_files() {
        for (name, bytes) in [
            ("image.png", b"\x89PNG\r\n\x1a\nsynthetic".as_slice()),
            ("image.jpg", b"\xff\xd8\xffsynthetic".as_slice()),
            ("image.webp", b"RIFF1234WEBPsynthetic".as_slice()),
        ] {
            let folder = Folder::new();
            let batches = Batches::default();
            let id = batches.begin(folder.0.clone(), vec![name.into()]).unwrap();
            assert_eq!(
                batches.write(&id, name, PDF.len() as u64, 0, PDF),
                Err("invalid-output")
            );
            drop(batches.take(&id).unwrap());
            assert_eq!(std::fs::read_dir(&folder.0).unwrap().count(), 0);
            let id = batches.begin(folder.0.clone(), vec![name.into()]).unwrap();
            batches
                .write(&id, name, bytes.len() as u64, 0, bytes)
                .unwrap();
            std::fs::write(folder.0.join(name), b"existing image").unwrap();
            assert!(batches.take(&id).unwrap().publish().is_err());
            assert_eq!(
                std::fs::read(folder.0.join(name)).unwrap(),
                b"existing image"
            );
            assert_eq!(std::fs::read_dir(&folder.0).unwrap().count(), 1);
        }
    }
    #[test]
    fn names_cannot_escape_folder_or_collide() {
        for name in [
            "../x.pdf",
            "x/y.pdf",
            "x\\y.pdf",
            "CON.pdf",
            "x:foo.pdf",
            "a\0.pdf",
        ] {
            assert!(!names_valid(&[name.into()]));
        }
        assert!(!names_valid(&["A.pdf".into(), "a.pdf".into()]));
        assert!(names_valid(&names()));
    }
}
