use tauri::Url;

fn browser_url(input: &str) -> Option<Url> {
    if input.len() > 4096
        || input.chars().any(|c| {
            c.is_whitespace()
                || c.is_control()
                || matches!(c, '\\' | '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}')
        })
    {
        return None;
    }
    let (scheme, _) = input.split_once("://")?;
    if !scheme.eq_ignore_ascii_case("http") && !scheme.eq_ignore_ascii_case("https") {
        return None;
    }
    let url = Url::parse(input).ok()?;
    (url.host_str().is_some() && url.username().is_empty() && url.password().is_none())
        .then_some(url)
}

#[tauri::command]
pub fn open_web_link(url: String) -> Result<(), &'static str> {
    let url = browser_url(&url).ok_or("invalid-url")?;
    open::that_detached(url.as_str()).map_err(|_| "browser-unavailable")
}

#[cfg(test)]
mod tests {
    use super::browser_url;

    #[test]
    fn accepts_only_absolute_credential_free_web_addresses() {
        assert!(browser_url("https://example.test/path?query=1#fragment").is_some());
        for input in [
            "https:example.test",
            "https://name:secret@example.test/",
            "https://example.test\\folder",
            "https://example.test/\u{202e}",
            "https://example.test/\n",
            "file:///local.pdf",
            "javascript:alert(1)",
            "mailto:user@example.test",
            "//example.test/",
        ] {
            assert!(browser_url(input).is_none(), "{input}");
        }
    }
}
