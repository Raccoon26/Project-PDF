mod batch;
mod files;
mod formats;
mod output;
mod staged;
mod web_link;
use tauri::Manager;
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(files::Files::default())
        .manage(output::Outputs::default())
        .manage(batch::Batches::default())
        .on_page_load(|webview, payload| {
            if webview.label() == "main"
                && matches!(payload.event(), tauri::webview::PageLoadEvent::Started)
            {
                webview.state::<files::Files>().clear();
                webview.state::<output::Outputs>().clear();
                webview.state::<batch::Batches>().clear();
            }
        })
        .invoke_handler(tauri::generate_handler![
            files::choose_pdf,
            web_link::open_web_link,
            files::choose_pdfs,
            files::choose_images,
            files::read_pdf_range,
            files::close_pdf,
            output::choose_output,
            output::write_output,
            output::finish_output,
            batch::choose_batch,
            batch::write_batch,
            batch::finish_batch
        ])
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                files::dropped(window, paths);
            }
        })
        .run(tauri::generate_context!())
        .expect("desktop runtime failed");
}
