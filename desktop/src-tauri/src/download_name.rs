//! Save-dialog names for downloads from the local Foliquo service.
//!
//! WebView2 on Windows reports a temporary `<guid>.tmp` destination for blob downloads.
//! The desktop page therefore downloads finished files from a one-time loopback URL,
//! `/api/desktop-download/<token>/<name>`, whose last segment carries the real file name.

const PREFIX: &str = "/api/desktop-download/";
const FALLBACK: &str = "foliquo-download";

/// The file name carried by a desktop download path, if the path is one.
pub fn from_download_path(path: &str) -> Option<String> {
    let rest = path.strip_prefix(PREFIX)?;
    let (token, encoded) = rest.split_once('/')?;
    if token.len() != 48 || !token.bytes().all(|byte| byte.is_ascii_hexdigit()) || encoded.contains('/') {
        return None;
    }
    let name = safe_name(&percent_decode(encoded)?);
    if name.is_empty() { None } else { Some(name) }
}

/// The name to offer in the save dialog: the carried name, else the WebView's own name,
/// except for its temporary `.tmp` placeholder.
pub fn default_name(path: Option<&str>, destination: Option<&str>) -> String {
    if let Some(name) = path.and_then(from_download_path) {
        return name;
    }
    match destination.map(safe_name) {
        Some(name) if !name.is_empty() && !is_placeholder(&name) => name,
        _ => FALLBACK.to_string(),
    }
}

fn is_placeholder(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    match lower.strip_suffix(".tmp") {
        Some(stem) => stem.len() == 36 && stem.bytes().all(|byte| byte.is_ascii_hexdigit() || byte == b'-'),
        None => false,
    }
}

fn safe_name(value: &str) -> String {
    let cleaned: String = value
        .chars()
        .filter(|character| !character.is_control() && !matches!(character, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|' | '\u{200e}' | '\u{200f}' | '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}'))
        .collect();
    cleaned.trim_matches(|character: char| character == '.' || character.is_whitespace()).chars().take(160).collect()
}

fn percent_decode(value: &str) -> Option<String> {
    let bytes = value.as_bytes();
    let mut decoded = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' {
            let hex = value.get(index + 1..index + 3)?;
            decoded.push(u8::from_str_radix(hex, 16).ok()?);
            index += 3;
        } else {
            decoded.push(bytes[index]);
            index += 1;
        }
    }
    String::from_utf8(decoded).ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    const TOKEN: &str = "0123456789abcdef0123456789abcdef0123456789abcdef";

    #[test]
    fn reads_the_real_name_from_the_download_path() {
        let path = format!("/api/desktop-download/{TOKEN}/Geburtsurkunde_Max-Mustermann.zip");
        assert_eq!(from_download_path(&path).as_deref(), Some("Geburtsurkunde_Max-Mustermann.zip"));
        let path = format!("/api/desktop-download/{TOKEN}/F%C3%BChrerschein_J%C3%B6rg-Wei%C3%9F.pdf");
        assert_eq!(from_download_path(&path).as_deref(), Some("Führerschein_Jörg-Weiß.pdf"));
        let path = format!("/api/desktop-download/{TOKEN}/%D8%B4%D9%87%D8%A7%D8%AF%D8%A9.pdf");
        assert_eq!(from_download_path(&path).as_deref(), Some("شهادة.pdf"));
    }

    #[test]
    fn rejects_other_paths_and_unsafe_names() {
        assert_eq!(from_download_path("/api/jobs/abc/download/pdf"), None);
        assert_eq!(from_download_path("/api/desktop-download/short/name.pdf"), None);
        assert_eq!(from_download_path(&format!("/api/desktop-download/{TOKEN}/a/b.pdf")), None);
        assert_eq!(from_download_path(&format!("/api/desktop-download/{TOKEN}/%ZZ.pdf")), None);
        assert_eq!(from_download_path(&format!("/api/desktop-download/{TOKEN}/..%2F..%5Cx.pdf")).as_deref(), Some("x.pdf"));
        assert_eq!(from_download_path(&format!("/api/desktop-download/{TOKEN}/Evil%E2%80%AEgpj.exe")).as_deref(), Some("Evilgpj.exe"));
        assert_eq!(from_download_path(&format!("/api/desktop-download/{TOKEN}/...")), None);
    }

    #[test]
    fn never_offers_the_webview_placeholder() {
        assert_eq!(default_name(None, Some("61cb90db-4db7-455f-8964-83b1893c2b8a.tmp")), "foliquo-download");
        assert_eq!(default_name(Some("/other"), Some("Bericht.pdf")), "Bericht.pdf");
        assert_eq!(default_name(None, None), "foliquo-download");
        let path = format!("/api/desktop-download/{TOKEN}/Reisepass.pdf");
        assert_eq!(default_name(Some(&path), Some("61cb90db-4db7-455f-8964-83b1893c2b8a.tmp")), "Reisepass.pdf");
    }
}
