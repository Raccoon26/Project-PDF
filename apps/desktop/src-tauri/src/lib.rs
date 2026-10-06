pub fn run() {
    // No command handlers, network plugins, shell access or file permissions in DEV-00.
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("desktop runtime failed");
}
