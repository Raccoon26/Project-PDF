use std::{
    fs::{File, OpenOptions},
    io,
    path::Path,
};

pub fn open(path: &Path) -> io::Result<File> {
    let mut options = OpenOptions::new();
    options.write(true).create_new(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.mode(0o600);
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        const FILE_FLAG_DELETE_ON_CLOSE: u32 = 0x0400_0000;
        // Windows also closes this handle on process termination. A separately
        // published hard link survives removal of the staging name.
        options.custom_flags(FILE_FLAG_DELETE_ON_CLOSE);
    }
    options.open(path)
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    use std::{
        fs,
        io::Write,
        path::PathBuf,
        process::{Command, Stdio},
        thread,
        time::Duration,
    };

    #[test]
    fn terminated_process_discards_staging_and_keeps_a_published_link() {
        const CHILD_DIR: &str = "PDFNEKO_TEST_TERMINATED_EXPORT_DIR";
        if let Some(path) = std::env::var_os(CHILD_DIR) {
            let dir = PathBuf::from(path);
            let mut incomplete = open(&dir.join("incomplete.tmp")).unwrap();
            incomplete.write_all(b"incomplete").unwrap();

            let complete_path = dir.join("complete.tmp");
            let mut complete = open(&complete_path).unwrap();
            complete.write_all(b"completed PDF").unwrap();
            complete.sync_all().unwrap();
            fs::hard_link(&complete_path, dir.join("published.pdf")).unwrap();
            fs::write(dir.join("ready"), []).unwrap();
            // The parent terminates this process with both handles still open.
            loop {
                thread::park();
            }
        }

        let dir = std::env::temp_dir().join(format!("pdfneko-terminated-{}", std::process::id()));
        fs::create_dir(&dir).unwrap();
        let mut child = Command::new(std::env::current_exe().unwrap())
            .args([
                "--exact",
                &format!(
                    "{}::terminated_process_discards_staging_and_keeps_a_published_link",
                    module_path!().split_once("::").unwrap().1
                ),
            ])
            .env(CHILD_DIR, &dir)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .spawn()
            .unwrap();
        let mut ready = false;
        for _ in 0..200 {
            if dir.join("ready").is_file() {
                ready = true;
                break;
            }
            if child.try_wait().unwrap().is_some() {
                break;
            }
            thread::sleep(Duration::from_millis(20));
        }
        let _ = child.kill();
        assert!(!child.wait().unwrap().success());
        assert!(ready);
        assert!(!dir.join("incomplete.tmp").exists());
        assert!(!dir.join("complete.tmp").exists());
        assert_eq!(
            fs::read(dir.join("published.pdf")).unwrap(),
            b"completed PDF"
        );
        fs::remove_file(dir.join("published.pdf")).unwrap();
        fs::remove_file(dir.join("ready")).unwrap();
        fs::remove_dir(dir).unwrap();
    }
}
