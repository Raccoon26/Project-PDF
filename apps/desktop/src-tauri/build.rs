fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "choose_pdf",
            "open_web_link",
            "choose_pdfs",
            "choose_images",
            "read_pdf_range",
            "close_pdf",
            "choose_output",
            "write_output",
            "finish_output",
            "choose_batch",
            "write_batch",
            "finish_batch",
        ]),
    ))
    .expect("desktop build configuration failed");
}
