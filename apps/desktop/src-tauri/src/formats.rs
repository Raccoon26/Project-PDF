//! Narrow local output formats. Extension and signature must agree before staging any payload.
pub fn extension(name: &str) -> Option<&str> {
    let ext = name.rsplit('.').next()?;
    ["pdf", "png", "jpg", "webp"].contains(&ext).then_some(ext)
}
pub fn single_extension(name: &str) -> Option<&str> {
    if name.ends_with(".json") {
        Some("json")
    } else {
        extension(name)
    }
}
pub fn single_signature(name: &str, bytes: &[u8]) -> bool {
    if name.to_lowercase().ends_with(".json") {
        bytes.starts_with(br#"{"format":"pdfneko.form-values.v1","fields":["#)
    } else {
        signature(name, bytes)
    }
}
pub fn signature(name: &str, bytes: &[u8]) -> bool {
    match extension(&name.to_lowercase()) {
        Some("pdf") => bytes.starts_with(b"%PDF-"),
        Some("png") => bytes.starts_with(b"\x89PNG\r\n\x1a\n"),
        Some("jpg") => bytes.starts_with(&[255, 216, 255]),
        Some("webp") => bytes.len() >= 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP",
        _ => false,
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn formats_do_not_allow_extension_spoofing() {
        assert!(signature("test.png", b"\x89PNG\r\n\x1a\nrest"));
        assert!(signature("test.jpg", &[255, 216, 255, 224]));
        assert!(signature("test.webp", b"RIFF1234WEBP"));
        assert!(!signature("test.pdf", b"\x89PNG\r\n\x1a\n"));
        assert!(!signature("test.exe", b"%PDF-test"));
        assert!(!signature("test.webp", b"RIFF1234"));
        let form = br#"{"format":"pdfneko.form-values.v1","fields":[]}"#;
        assert_eq!(single_extension("form.json"), Some("json"));
        assert_eq!(extension("form.json"), None);
        assert!(single_signature("form.json", form));
        assert!(!single_signature("form.json", b"%PDF-1.7"));
        assert!(!single_signature("form.json", br#"{"fields":[]}"#));
    }
}
