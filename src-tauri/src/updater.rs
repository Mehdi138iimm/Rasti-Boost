//! Built-in auto-updater.
//!
//! The updater checks the latest GitHub release of RASTI BOOST, downloads the
//! NSIS installer and its `SHA256SUMS.txt`, verifies the SHA-256 hash and then
//! runs the installer in silent mode (`/S`). It uses only Windows APIs
//! (WinHTTP for HTTPS and CNG/BCrypt for hashing), so no extra dependency or
//! external updater program is needed.

use serde::{Deserialize, Serialize};
use std::fs::File;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use windows_sys::Win32::Networking::WinHttp::*;
use windows_sys::Win32::Security::Cryptography::*;

const REPO_OWNER: &str = "Mehdi138iimm";
const REPO_NAME: &str = "Rasti-Boost";
const API_HOST: &str = "api.github.com";
const DOWNLOAD_HOST: &str = "github.com";
const MAX_JSON_BYTES: usize = 512 * 1024;
const MAX_REDIRECTS: usize = 5;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateInfo {
    pub available: bool,
    pub current_version: String,
    pub latest_version: String,
    pub notes: String,
    pub published_at: String,
    pub release_url: String,
    pub asset_url: Option<String>,
    pub asset_name: Option<String>,
    pub asset_size: Option<u64>,
    /// URL of SHA256SUMS.txt for this release.
    pub sums_url: Option<String>,
}

pub fn current_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn parse_version(v: &str) -> Option<Vec<u64>> {
    let core = v.trim().trim_start_matches(['v', 'V']);
    let core = core.split('-').next().unwrap_or(core);
    let parts: Option<Vec<u64>> = core.split('.').map(|p| p.parse::<u64>().ok()).collect();
    let parts = parts?;
    if parts.is_empty() {
        None
    } else {
        Some(parts)
    }
}

pub fn is_newer(latest: &str, current: &str) -> bool {
    let (Some(a), Some(b)) = (parse_version(latest), parse_version(current)) else {
        return false;
    };
    let len = a.len().max(b.len());
    for i in 0..len {
        let x = a.get(i).copied().unwrap_or(0);
        let y = b.get(i).copied().unwrap_or(0);
        if x != y {
            return x > y;
        }
    }
    false
}

fn split_url(url: &str) -> Result<(String, String), String> {
    let rest = url
        .trim()
        .strip_prefix("https://")
        .ok_or_else(|| "Update URL is not HTTPS.".to_string())?;
    let (host, path) = match rest.find('/') {
        Some(i) => (&rest[..i], &rest[i..]),
        None => (rest, "/"),
    };
    if host.is_empty() || !path.starts_with('/') {
        return Err("Update URL is not valid.".into());
    }
    Ok((host.to_string(), path.to_string()))
}

struct HttpHandles {
    session: *mut core::ffi::c_void,
    connect: *mut core::ffi::c_void,
    request: *mut core::ffi::c_void,
}

impl Drop for HttpHandles {
    fn drop(&mut self) {
        unsafe {
            if !self.request.is_null() {
                WinHttpCloseHandle(self.request);
            }
            if !self.connect.is_null() {
                WinHttpCloseHandle(self.connect);
            }
            if !self.session.is_null() {
                WinHttpCloseHandle(self.session);
            }
        }
    }
}

fn win_err() -> String {
    format!(
        "WinHTTP error {}",
        std::io::Error::last_os_error().raw_os_error().unwrap_or(0)
    )
}

/// HTTPS GET with manual redirect handling. Response bytes are passed to `sink`.
fn http_get(
    host: &str,
    path: &str,
    accept: Option<&str>,
    sink: &mut dyn FnMut(&[u8]) -> Result<(), String>,
) -> Result<(), String> {
    let mut current_host = host.to_string();
    let mut current_path = path.to_string();

    for _ in 0..=MAX_REDIRECTS {
        let w_agent = wide("RastiBoost-Updater/1.0");
        let w_verb = wide("GET");
        let w_host = wide(&current_host);
        let w_path = wide(&current_path);
        let headers = match accept {
            Some(a) => Some(wide(&format!(
                "Accept: {a}\r\nUser-Agent: RastiBoost-Updater\r\nX-GitHub-Api-Version: 2022-11-28\r\n"
            ))),
            None => Some(wide("User-Agent: RastiBoost-Updater\r\n")),
        };

        unsafe {
            let session = WinHttpOpen(
                w_agent.as_ptr(),
                WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
                std::ptr::null(),
                std::ptr::null(),
                0,
            );
            let session = if session.is_null() {
                WinHttpOpen(
                    w_agent.as_ptr(),
                    WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
                    std::ptr::null(),
                    std::ptr::null(),
                    0,
                )
            } else {
                session
            };
            if session.is_null() {
                return Err(win_err());
            }
            WinHttpSetTimeouts(session, 5000, 8000, 20000, 30000);
            let connect = WinHttpConnect(session, w_host.as_ptr(), 443, 0);
            if connect.is_null() {
                WinHttpCloseHandle(session);
                return Err(win_err());
            }
            let request = WinHttpOpenRequest(
                connect,
                w_verb.as_ptr(),
                w_path.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                std::ptr::null(),
                WINHTTP_FLAG_SECURE,
            );
            if request.is_null() {
                WinHttpCloseHandle(connect);
                WinHttpCloseHandle(session);
                return Err(win_err());
            }
            let h = HttpHandles {
                session,
                connect,
                request,
            };

            let hdr_ptr = headers
                .as_ref()
                .map(|h| h.as_ptr())
                .unwrap_or(std::ptr::null());
            let hdr_len = if headers.is_some() { u32::MAX } else { 0 };
            if WinHttpSendRequest(
                h.request,
                hdr_ptr,
                hdr_len,
                std::ptr::null(),
                0,
                0,
                0,
            ) == 0
            {
                return Err(win_err());
            }
            if WinHttpReceiveResponse(h.request, std::ptr::null_mut()) == 0 {
                return Err(win_err());
            }

            let mut status: u32 = 0;
            let mut status_len: u32 = std::mem::size_of::<u32>() as u32;
            WinHttpQueryHeaders(
                h.request,
                WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                std::ptr::null(),
                &mut status as *mut u32 as *mut core::ffi::c_void,
                &mut status_len,
                std::ptr::null_mut(),
            );

            if status == 301 || status == 302 || status == 303 || status == 307 || status == 308 {
                // Read the redirect target.
                let mut loc_len: u32 = 0;
                WinHttpQueryHeaders(
                    h.request,
                    WINHTTP_QUERY_LOCATION,
                    std::ptr::null(),
                    std::ptr::null_mut(),
                    &mut loc_len,
                    std::ptr::null_mut(),
                );
                if loc_len == 0 {
                    return Err("Update redirect had no location.".into());
                }
                let mut loc_buf: Vec<u16> = vec![0; (loc_len as usize) / 2 + 2];
                let mut loc_len2 = (loc_buf.len() * 2) as u32;
                if WinHttpQueryHeaders(
                    h.request,
                    WINHTTP_QUERY_LOCATION,
                    std::ptr::null(),
                    loc_buf.as_mut_ptr() as *mut core::ffi::c_void,
                    &mut loc_len2,
                    std::ptr::null_mut(),
                ) == 0
                {
                    return Err("Update redirect could not be read.".into());
                }
                let end = loc_buf.iter().position(|&c| c == 0).unwrap_or(loc_buf.len());
                let location = String::from_utf16_lossy(&loc_buf[..end]);
                let (next_host, next_path) = split_url(&location)?;
                current_host = next_host;
                current_path = next_path;
                continue;
            }

            if status != 200 {
                return Err(format!("GitHub answered with HTTP {status}."));
            }

            let mut buf = vec![0u8; 64 * 1024];
            loop {
                let mut read: u32 = 0;
                if WinHttpReadData(
                    h.request,
                    buf.as_mut_ptr() as *mut core::ffi::c_void,
                    buf.len() as u32,
                    &mut read,
                ) == 0
                {
                    return Err(win_err());
                }
                if read == 0 {
                    break;
                }
                sink(&buf[..read as usize])?;
            }
            return Ok(());
        }
    }
    Err("Too many redirects while downloading the update.".into())
}

fn fetch_latest_release() -> Result<serde_json::Value, String> {
    let path = format!("/repos/{REPO_OWNER}/{REPO_NAME}/releases/latest");
    let mut body: Vec<u8> = Vec::new();
    http_get(
        API_HOST,
        &path,
        Some("application/vnd.github+json"),
        &mut |chunk| {
            if body.len() + chunk.len() > MAX_JSON_BYTES {
                return Err("Update response is too large.".into());
            }
            body.extend_from_slice(chunk);
            Ok(())
        },
    )?;
    serde_json::from_slice(&body).map_err(|e| format!("Update response is not valid JSON: {e}"))
}

/// Ask GitHub for the latest release and compare it to the running version.
pub fn check_latest() -> Result<UpdateInfo, String> {
    let json = fetch_latest_release()?;
    let tag = json
        .get("tag_name")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();
    let latest = tag.trim().trim_start_matches(['v', 'V']).to_string();
    if latest.is_empty() {
        return Err("The latest release has no version tag.".into());
    }
    let current = current_version().to_string();

    let mut asset_url: Option<String> = None;
    let mut asset_name: Option<String> = None;
    let mut asset_size: Option<u64> = None;
    let mut sums_url: Option<String> = None;
    if let Some(assets) = json.get("assets").and_then(|a| a.as_array()) {
        for a in assets {
            let name = a.get("name").and_then(|v| v.as_str()).unwrap_or("");
            let url = a
                .get("browser_download_url")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            let lower = name.to_ascii_lowercase();
            if lower == "sha256sums.txt" {
                sums_url = url;
            } else if lower.ends_with(".exe") && lower.contains("setup") {
                asset_url = url;
                asset_name = Some(name.to_string());
                asset_size = a.get("size").and_then(|v| v.as_u64());
            }
        }
    }

    let available = is_newer(&latest, &current) && asset_url.is_some();
    Ok(UpdateInfo {
        available,
        current_version: current,
        latest_version: latest,
        notes: json
            .get("body")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .chars()
            .take(4000)
            .collect(),
        published_at: json
            .get("published_at")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string(),
        release_url: json
            .get("html_url")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string(),
        asset_url,
        asset_name,
        asset_size,
        sums_url,
    })
}

fn sha256_file(path: &Path) -> Result<[u8; 32], String> {
    let mut file = File::open(path).map_err(|e| format!("cannot open update file: {e}"))?;
    let mut data: Vec<u8> = Vec::new();
    file.read_to_end(&mut data)
        .map_err(|e| format!("cannot read update file: {e}"))?;
    if data.len() > 512 * 1024 * 1024 {
        return Err("Update file is too large.".into());
    }
    unsafe {
        let mut alg: BCRYPT_ALG_HANDLE = std::ptr::null_mut();
        if BCryptOpenAlgorithmProvider(&mut alg, BCRYPT_SHA256_ALGORITHM, std::ptr::null(), 0) != 0
            || alg.is_null()
        {
            return Err("Cannot open the SHA-256 provider.".into());
        }
        let empty = [0u8; 1];
        let (ptr, len) = if data.is_empty() {
            (empty.as_ptr(), 0u32)
        } else {
            (data.as_ptr(), data.len() as u32)
        };
        let mut out = [0u8; 32];
        let status = BCryptHash(
            alg,
            std::ptr::null(),
            0,
            ptr,
            len,
            out.as_mut_ptr(),
            out.len() as u32,
        );
        BCryptCloseAlgorithmProvider(alg, 0);
        if status != 0 {
            return Err(format!("SHA-256 hashing failed (0x{:08X}).", status as u32));
        }
        Ok(out)
    }
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn allowed_download_host(host: &str) -> bool {
    host == DOWNLOAD_HOST || host.ends_with(".githubusercontent.com")
}

fn download_to(host: &str, path: &str, dest: &Path) -> Result<(), String> {
    if !allowed_download_host(host) {
        return Err("The update is hosted on an unexpected server.".into());
    }
    let mut file = File::create(dest).map_err(|e| format!("cannot create update file: {e}"))?;
    http_get(host, path, Some("application/octet-stream"), &mut |chunk| {
        file.write_all(chunk).map_err(|e| e.to_string())
    })
}

/// Download the installer and verify it against SHA256SUMS.txt from the same
/// release. Returns the path of the verified installer.
pub fn download_update(info: &UpdateInfo) -> Result<PathBuf, String> {
    let asset_url = info
        .asset_url
        .as_deref()
        .ok_or_else(|| "This release has no installer file.".to_string())?;
    let raw_name = info
        .asset_name
        .clone()
        .unwrap_or_else(|| "RastiBoost-Setup-x64.exe".into());
    let safe_name: String = raw_name
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
        .collect();
    if !safe_name.to_ascii_lowercase().ends_with(".exe") {
        return Err("Unexpected installer name in the release.".into());
    }
    let sums_url = info
        .sums_url
        .as_deref()
        .ok_or_else(|| "The release has no SHA256SUMS.txt; the update was refused.".to_string())?;

    let dir = rasti_core::configuration::data_dir().join("updates");
    std::fs::create_dir_all(&dir).map_err(|e| format!("cannot create update folder: {e}"))?;
    let dest = dir.join(&safe_name);
    let tmp = dir.join(format!("{safe_name}.part"));

    let (host, path) = split_url(asset_url)?;
    if let Err(e) = download_to(&host, &path, &tmp) {
        let _ = std::fs::remove_file(&tmp);
        return Err(e);
    }

    let mut sums: Vec<u8> = Vec::new();
    let (sums_host, sums_path) = split_url(sums_url)?;
    if !allowed_download_host(&sums_host) {
        let _ = std::fs::remove_file(&tmp);
        return Err("The checksum file is hosted on an unexpected server.".into());
    }
    if let Err(e) = http_get(&sums_host, &sums_path, None, &mut |chunk| {
        if sums.len() + chunk.len() > 64 * 1024 {
            return Err("Checksum file is too large.".into());
        }
        sums.extend_from_slice(chunk);
        Ok(())
    }) {
        let _ = std::fs::remove_file(&tmp);
        return Err(e);
    }
    let sums_text = String::from_utf8_lossy(&sums);
    let expected = sums_text
        .lines()
        .filter_map(|line| {
            let mut it = line.split_whitespace();
            let hash = it.next()?;
            let name = it.next()?.trim_start_matches('*');
            if name.eq_ignore_ascii_case(&safe_name) {
                Some(hash.to_ascii_lowercase())
            } else {
                None
            }
        })
        .next()
        .ok_or_else(|| "The installer checksum was not found.".to_string());
    let expected = match expected {
        Ok(e) => e,
        Err(e) => {
            let _ = std::fs::remove_file(&tmp);
            return Err(e);
        }
    };

    let actual = match sha256_file(&tmp) {
        Ok(h) => hex(&h),
        Err(e) => {
            let _ = std::fs::remove_file(&tmp);
            return Err(e);
        }
    };
    if actual != expected {
        let _ = std::fs::remove_file(&tmp);
        return Err("The update file failed the SHA-256 check and was deleted.".into());
    }

    let _ = std::fs::remove_file(&dest);
    std::fs::rename(&tmp, &dest).map_err(|e| format!("cannot store update file: {e}"))?;
    Ok(dest)
}

/// Start the NSIS installer in silent mode. It closes the running app and
/// replaces the files in the current install folder.
pub fn launch_installer(path: &Path) -> Result<(), String> {
    let mut cmd = std::process::Command::new(path);
    cmd.arg("/S");
    if let Some(dir) = path.parent() {
        cmd.current_dir(dir);
    }
    cmd.spawn().map_err(|e| format!("cannot start the installer: {e}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn version_compare() {
        assert!(is_newer("0.2.1", "0.2.0"));
        assert!(is_newer("v0.3", "0.2.5"));
        assert!(is_newer("1.0.0", "0.9.9"));
        assert!(!is_newer("0.2.0", "0.2.0"));
        assert!(!is_newer("0.2.0", "0.2.1"));
        assert!(!is_newer("bad", "0.2.0"));
    }

    #[test]
    fn url_parsing() {
        let (h, p) = split_url("https://github.com/Mehdi138iimm/Rasti-Boost/releases/download/v0.2.1/RastiBoost-Setup-x64.exe").unwrap();
        assert_eq!(h, "github.com");
        assert!(p.starts_with("/Mehdi138iimm/Rasti-Boost/releases/"));
        assert!(split_url("http://github.com/x").is_err());
    }

    #[test]
    fn download_host_allow_list() {
        assert!(allowed_download_host("github.com"));
        assert!(allowed_download_host("objects.githubusercontent.com"));
        assert!(!allowed_download_host("evil.com"));
        assert!(!allowed_download_host("github.com.evil.com"));
    }

    /// Live network check (run with `cargo test -p rasti-boost -- --ignored`).
    #[test]
    #[ignore]
    fn live_github_check_and_checksum() {
        let info = check_latest().expect("GitHub check must work");
        assert!(!info.latest_version.is_empty());
        let sums_url = info.sums_url.expect("release has SHA256SUMS.txt");
        let (host, path) = split_url(&sums_url).unwrap();
        let mut body = Vec::new();
        http_get(&host, &path, None, &mut |chunk| {
            body.extend_from_slice(chunk);
            Ok(())
        })
        .expect("SHA256SUMS.txt download (with redirect) must work");
        let text = String::from_utf8_lossy(&body);
        assert!(text.contains("RastiBoost-Setup-x64.exe"));

        // The local v0.2.0 installer must match the hash published on GitHub.
        let local = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../target/installer/RastiBoost-Setup-x64.exe");
        if local.exists() {
            let actual = hex(&sha256_file(&local).unwrap());
            assert!(text.contains(&actual), "SHA-256 must match the published checksum");
        }
    }
}
