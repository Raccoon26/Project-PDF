mod files;
use tauri::Manager;
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(files::Files::default())
        .on_page_load(|webview, payload| {
            if webview.label() == "main"
                && matches!(payload.event(), tauri::webview::PageLoadEvent::Started)
            {
                webview.state::<files::Files>().clear();
            }
        })
        .invoke_handler(tauri::generate_handler![
            files::choose_pdf,
            files::read_pdf_range,
            files::close_pdf
        ])
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                files::dropped(window, paths);
            }
        })
        .run(tauri::generate_context!())
        .expect("desktop runtime failed");
}
