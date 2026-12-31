//! Thin, defensive wrapper around the Win32 calls RASTI BOOST needs.
//!
//! Everything here is `unsafe` FFI; all callers go through the safe functions
//! below. Failures are always reported as `Err(String)` (never panics) so a
//! permission problem can be surfaced in the UI instead of crashing.

#![cfg(windows)]

use crate::types::PriorityClass;
use std::collections::HashSet;

use windows_sys::Win32::Foundation::{CloseHandle, FILETIME, HANDLE, HWND, LPARAM};
use windows_sys::Win32::Security::WinTrust::{
    WinVerifyTrust, WINTRUST_ACTION_GENERIC_VERIFY_V2, WINTRUST_DATA, WINTRUST_FILE_INFO, WTD_CHOICE_FILE,
    WTD_REVOKE_NONE, WTD_STATEACTION_CLOSE, WTD_STATEACTION_VERIFY, WTD_UI_NONE,
};
use windows_sys::Win32::Security::{
    GetTokenInformation, TokenElevation, TOKEN_ELEVATION, TOKEN_QUERY,
};
use windows_sys::Win32::Storage::FileSystem::{
    GetFileVersionInfoSizeW, GetFileVersionInfoW, VerQueryValueW,
};
use windows_sys::Win32::System::ProcessStatus::{K32GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS};
use windows_sys::Win32::System::Registry::{
    RegCloseKey, RegCreateKeyExW, RegDeleteValueW, RegSetValueExW, HKEY, HKEY_CURRENT_USER, KEY_SET_VALUE,
    REG_SZ,
};
use windows_sys::Win32::System::Threading::{
    GetCurrentProcess, GetPriorityClass, GetProcessTimes, OpenProcess, QueryFullProcessImageNameW,
    SetPriorityClass, TerminateProcess, BELOW_NORMAL_PRIORITY_CLASS, IDLE_PRIORITY_CLASS, NORMAL_PRIORITY_CLASS,
    PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SET_INFORMATION, PROCESS_TERMINATE,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetForegroundWindow, GetWindowThreadProcessId, IsWindowVisible,
};

fn to_wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn wide_to_string(buf: &[u16]) -> String {
    let end = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    String::from_utf16_lossy(&buf[..end])
}

/// Convert a Win32 error code into a readable message.
fn last_error_message() -> String {
    let code = std::io::Error::last_os_error().raw_os_error().unwrap_or(0);
    format!("Win32 error {}", code)
}

// ---------------------------------------------------------------------------
// Privileges
// ---------------------------------------------------------------------------

/// True when the current process runs with an elevated (administrator) token.
pub fn is_elevated() -> bool {
    unsafe {
        let mut token: HANDLE = std::ptr::null_mut();
        if windows_sys::Win32::System::Threading::OpenProcessToken(
            GetCurrentProcess(),
            TOKEN_QUERY,
            &mut token,
        ) == 0
        {
            return false;
        }
        let mut elevation = TOKEN_ELEVATION::default();
        let mut returned = 0u32;
        let ok = GetTokenInformation(
            token,
            TokenElevation,
            &mut elevation as *mut _ as *mut core::ffi::c_void,
            std::mem::size_of::<TOKEN_ELEVATION>() as u32,
            &mut returned,
        );
        CloseHandle(token);
        ok != 0 && elevation.TokenIsElevated != 0
    }
}

/// Restart the current executable with administrator rights. Windows shows its
/// UAC prompt. Returns true when the elevated copy started (the caller should
/// then exit). Returns false when the user declined or elevation is impossible.
pub fn relaunch_elevated() -> bool {
    if is_elevated() {
        return false;
    }
    let Ok(exe) = std::env::current_exe() else {
        return false;
    };
    let exe_w = to_wide(&exe.to_string_lossy());
    let verb_w = to_wide("runas");
    let params: Vec<String> = std::env::args().skip(1).collect();
    let params_w = to_wide(&params.join(" "));
    let rc = unsafe {
        windows_sys::Win32::UI::Shell::ShellExecuteW(
            std::ptr::null_mut(),
            verb_w.as_ptr(),
            exe_w.as_ptr(),
            params_w.as_ptr(),
            std::ptr::null(),
            windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL,
        )
    };
    (rc as usize) > 32
}

// ---------------------------------------------------------------------------
// Priority
// ---------------------------------------------------------------------------

fn open_for(pid: u32, access: u32) -> Result<HANDLE, String> {
    if pid == 0 || pid == 4 {
        return Err("This process is a kernel component and cannot be opened.".into());
    }
    let handle = unsafe { OpenProcess(access, 0, pid) };
    if handle.is_null() {
        return Err(format!("Access denied or process gone ({})", last_error_message()));
    }
    Ok(handle)
}

/// Read the current priority class of a process.
pub fn get_priority(pid: u32) -> Option<PriorityClass> {
    let handle = open_for(pid, PROCESS_QUERY_LIMITED_INFORMATION).ok()?;
    let class = unsafe { GetPriorityClass(handle) };
    unsafe { CloseHandle(handle) };
    PriorityClass::from_win32(class)
}

/// Change the priority class of a process. REALTIME is rejected on purpose.
pub fn set_priority(pid: u32, class: PriorityClass) -> Result<(), String> {
    if class == PriorityClass::Realtime {
        return Err("REALTIME priority is blocked by policy.".into());
    }
    let handle = open_for(pid, PROCESS_SET_INFORMATION | PROCESS_QUERY_LIMITED_INFORMATION)?;
    let ok = unsafe { SetPriorityClass(handle, class.to_win32()) };
    let err = if ok == 0 { Some(last_error_message()) } else { None };
    unsafe { CloseHandle(handle) };
    match err {
        Some(e) => Err(format!("SetPriorityClass failed ({})", e)),
        None => Ok(()),
    }
}

/// Ask a process to terminate (TerminateProcess). Used for graceful-close
/// requests that the user explicitly approved.
pub fn terminate(pid: u32) -> Result<(), String> {
    let handle = open_for(pid, PROCESS_TERMINATE)?;
    let ok = unsafe { TerminateProcess(handle, 0) };
    let err = if ok == 0 { Some(last_error_message()) } else { None };
    unsafe { CloseHandle(handle) };
    match err {
        Some(e) => Err(format!("TerminateProcess failed ({})", e)),
        None => Ok(()),
    }
}

// ---------------------------------------------------------------------------
// Identity & memory
// ---------------------------------------------------------------------------

/// Process creation time (100 ns FILETIME ticks) used to detect PID reuse.
pub fn creation_time(pid: u32) -> Option<u64> {
    let handle = open_for(pid, PROCESS_QUERY_LIMITED_INFORMATION).ok()?;
    let mut creation = FILETIME::default();
    let mut exit = FILETIME::default();
    let mut kernel = FILETIME::default();
    let mut user = FILETIME::default();
    let ok = unsafe { GetProcessTimes(handle, &mut creation, &mut exit, &mut kernel, &mut user) };
    unsafe { CloseHandle(handle) };
    if ok == 0 {
        return None;
    }
    Some(((creation.dwHighDateTime as u64) << 32) | creation.dwLowDateTime as u64)
}

/// Working set and private bytes of a process.
pub fn process_memory(pid: u32) -> Option<(u64, u64)> {
    let handle = open_for(pid, PROCESS_QUERY_LIMITED_INFORMATION).ok()?;
    let mut counters = PROCESS_MEMORY_COUNTERS::default();
    counters.cb = std::mem::size_of::<PROCESS_MEMORY_COUNTERS>() as u32;
    let ok = unsafe { K32GetProcessMemoryInfo(handle, &mut counters, counters.cb) };
    unsafe { CloseHandle(handle) };
    if ok == 0 {
        return None;
    }
    Some((counters.WorkingSetSize as u64, counters.PagefileUsage as u64))
}

/// Full executable path of a process.
pub fn full_image_path(pid: u32) -> Option<String> {
    let handle = open_for(pid, PROCESS_QUERY_LIMITED_INFORMATION).ok()?;
    let mut buf = [0u16; 1024];
    let mut size = buf.len() as u32;
    let ok = unsafe { QueryFullProcessImageNameW(handle, 0, buf.as_mut_ptr(), &mut size) };
    unsafe { CloseHandle(handle) };
    if ok == 0 {
        return None;
    }
    Some(wide_to_string(&buf[..size as usize]))
}

// ---------------------------------------------------------------------------
// Windows / foreground
// ---------------------------------------------------------------------------

/// PID that owns the foreground window, if any.
pub fn foreground_pid() -> Option<u32> {
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.is_null() {
            return None;
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid == 0 {
            None
        } else {
            Some(pid)
        }
    }
}

unsafe extern "system" fn enum_window_proc(hwnd: HWND, lparam: LPARAM) -> i32 {
    let set = &mut *(lparam as *mut HashSet<u32>);
    if IsWindowVisible(hwnd) != 0 {
        let mut pid = 0u32;
        GetWindowThreadProcessId(hwnd, &mut pid);
        if pid != 0 {
            set.insert(pid);
        }
    }
    1
}

/// PIDs that own at least one visible top-level window.
pub fn window_owner_pids() -> HashSet<u32> {
    let mut set: HashSet<u32> = HashSet::new();
    unsafe {
        EnumWindows(
            Some(enum_window_proc),
            &mut set as *mut HashSet<u32> as LPARAM,
        );
    }
    set
}

// ---------------------------------------------------------------------------
// Publisher / signature
// ---------------------------------------------------------------------------

/// Company name from the executable's version resource.
pub fn file_company_name(path: &str) -> Option<String> {
    let wide = to_wide(path);
    unsafe {
        let size = GetFileVersionInfoSizeW(wide.as_ptr(), std::ptr::null_mut());
        if size == 0 {
            return None;
        }
        let mut data = vec![0u8; size as usize];
        if GetFileVersionInfoW(wide.as_ptr(), 0, size, data.as_mut_ptr() as *mut _) == 0 {
            return None;
        }
        // \VarFileInfo\Translation -> language + codepage
        let trans_key = to_wide(r"\VarFileInfo\Translation");
        let mut ptr: *mut core::ffi::c_void = std::ptr::null_mut();
        let mut len: u32 = 0;
        if VerQueryValueW(
            data.as_ptr() as *const _,
            trans_key.as_ptr(),
            &mut ptr,
            &mut len,
        ) == 0
            || len < 4
        {
            return None;
        }
        let lang = *(ptr as *const u16);
        let codepage = *((ptr as *const u16).add(1));
        let query = format!(
            r"\StringFileInfo\{:04x}{:04x}\CompanyName",
            lang, codepage
        );
        let query_w = to_wide(&query);
        let mut name_ptr: *mut core::ffi::c_void = std::ptr::null_mut();
        let mut name_len: u32 = 0;
        if VerQueryValueW(
            data.as_ptr() as *const _,
            query_w.as_ptr(),
            &mut name_ptr,
            &mut name_len,
        ) == 0
            || name_ptr.is_null()
            || name_len == 0
        {
            return None;
        }
        let slice = std::slice::from_raw_parts(name_ptr as *const u16, name_len as usize);
        let s = wide_to_string(slice).trim().to_string();
        if s.is_empty() {
            None
        } else {
            Some(s)
        }
    }
}

/// Authenticode verification. Returns `Some(true)` for a valid signature,
/// `Some(false)` for unsigned / invalid, `None` when the check could not run.
pub fn verify_signature(path: &str) -> Option<bool> {
    let wide = to_wide(path);
    unsafe {
        let mut file_info = WINTRUST_FILE_INFO::default();
        file_info.cbStruct = std::mem::size_of::<WINTRUST_FILE_INFO>() as u32;
        file_info.pcwszFilePath = wide.as_ptr();

        let mut data = WINTRUST_DATA::default();
        data.cbStruct = std::mem::size_of::<WINTRUST_DATA>() as u32;
        data.dwUIChoice = WTD_UI_NONE;
        data.fdwRevocationChecks = WTD_REVOKE_NONE;
        data.dwUnionChoice = WTD_CHOICE_FILE;
        data.Anonymous.pFile = &mut file_info;
        data.dwStateAction = WTD_STATEACTION_VERIFY;

        let mut action = WINTRUST_ACTION_GENERIC_VERIFY_V2;
        let status = WinVerifyTrust(
            std::ptr::null_mut(),
            &mut action as *mut _,
            &mut data as *mut _ as *mut core::ffi::c_void,
        );

        // Always release the state data.
        data.dwStateAction = WTD_STATEACTION_CLOSE;
        WinVerifyTrust(
            std::ptr::null_mut(),
            &mut action as *mut _,
            &mut data as *mut _ as *mut core::ffi::c_void,
        );

        Some(status == 0)
    }
}

// ---------------------------------------------------------------------------
// Autostart (HKCU\Software\Microsoft\Windows\CurrentVersion\Run)
// ---------------------------------------------------------------------------

const RUN_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const RUN_VALUE: &str = "RastiBoost";

fn open_run_key() -> Result<HKEY, String> {
    let subkey = to_wide(RUN_KEY);
    let mut key: HKEY = std::ptr::null_mut();
    let rc = unsafe {
        RegCreateKeyExW(
            HKEY_CURRENT_USER,
            subkey.as_ptr(),
            0,
            std::ptr::null(),
            0,
            KEY_SET_VALUE,
            std::ptr::null(),
            &mut key,
            std::ptr::null_mut(),
        )
    };
    if rc != 0 {
        return Err(format!("Cannot open autostart key (Win32 error {})", rc));
    }
    Ok(key)
}

pub fn autostart_set(exe_path: &str) -> Result<(), String> {
    let key = open_run_key()?;
    let value_name = to_wide(RUN_VALUE);
    let quoted = format!("\"{}\"", exe_path);
    let data = to_wide(&quoted);
    let rc = unsafe {
        RegSetValueExW(
            key,
            value_name.as_ptr(),
            0,
            REG_SZ,
            data.as_ptr() as *const u8,
            (data.len() * 2) as u32,
        )
    };
    unsafe { RegCloseKey(key) };
    if rc != 0 {
        Err(format!("Cannot write autostart value (Win32 error {})", rc))
    } else {
        Ok(())
    }
}

pub fn autostart_clear() -> Result<(), String> {
    let key = open_run_key()?;
    let value_name = to_wide(RUN_VALUE);
    let rc = unsafe { RegDeleteValueW(key, value_name.as_ptr()) };
    unsafe { RegCloseKey(key) };
    if rc != 0 && rc != 2 {
        // 2 = ERROR_FILE_NOT_FOUND, already absent
        Err(format!("Cannot remove autostart value (Win32 error {})", rc))
    } else {
        Ok(())
    }
}

/// Display adapter driver version and date (registry, first GPU).
pub fn read_gpu_driver() -> (Option<String>, Option<String>) {
    let sub = r"SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0000";
    (
        read_hklm_string(sub, "DriverVersion"),
        read_hklm_string(sub, "DriverDate"),
    )
}

/// Expose raw priority constants for tests.
pub fn class_constants() -> (u32, u32, u32) {
    (IDLE_PRIORITY_CLASS, BELOW_NORMAL_PRIORITY_CLASS, NORMAL_PRIORITY_CLASS)
}

// ---------------------------------------------------------------------------
// Process enumeration (ToolHelp32) and per-process accounting
// ---------------------------------------------------------------------------

#[derive(Debug, Clone)]
pub struct RawProcess {
    pub pid: u32,
    pub parent_pid: u32,
    pub name: String,
    pub threads: u32,
}

/// Snapshot of every process in the system (name, pid, parent, thread count).
pub fn snapshot_processes() -> Vec<RawProcess> {
    use windows_sys::Win32::Foundation::INVALID_HANDLE_VALUE;
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };

    let mut out = Vec::with_capacity(320);
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snap == INVALID_HANDLE_VALUE || snap.is_null() {
            return out;
        }
        let mut entry = PROCESSENTRY32W::default();
        entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        if Process32FirstW(snap, &mut entry) != 0 {
            loop {
                out.push(RawProcess {
                    pid: entry.th32ProcessID,
                    parent_pid: entry.th32ParentProcessID,
                    name: wide_to_string(&entry.szExeFile),
                    threads: entry.cntThreads,
                });
                if Process32NextW(snap, &mut entry) == 0 {
                    break;
                }
            }
        }
        CloseHandle(snap);
    }
    out
}

#[derive(Debug, Clone, Copy)]
pub struct ProcessAccounting {
    pub creation_time: u64,
    pub kernel_time: u64,
    pub user_time: u64,
    pub working_set: u64,
    pub private_bytes: u64,
}

fn filetime_to_u64(ft: &FILETIME) -> u64 {
    ((ft.dwHighDateTime as u64) << 32) | ft.dwLowDateTime as u64
}

/// CPU time counters + memory counters, read with a single process handle.
pub fn process_accounting(pid: u32) -> Option<ProcessAccounting> {
    let handle = open_for(pid, PROCESS_QUERY_LIMITED_INFORMATION).ok()?;
    let mut creation = FILETIME::default();
    let mut exit = FILETIME::default();
    let mut kernel = FILETIME::default();
    let mut user = FILETIME::default();
    let times_ok = unsafe { GetProcessTimes(handle, &mut creation, &mut exit, &mut kernel, &mut user) };

    let mut counters = PROCESS_MEMORY_COUNTERS::default();
    counters.cb = std::mem::size_of::<PROCESS_MEMORY_COUNTERS>() as u32;
    let mem_ok = unsafe { K32GetProcessMemoryInfo(handle, &mut counters, counters.cb) };
    unsafe { CloseHandle(handle) };

    if times_ok == 0 && mem_ok == 0 {
        return None;
    }
    Some(ProcessAccounting {
        creation_time: if times_ok != 0 { filetime_to_u64(&creation) } else { 0 },
        kernel_time: if times_ok != 0 { filetime_to_u64(&kernel) } else { 0 },
        user_time: if times_ok != 0 { filetime_to_u64(&user) } else { 0 },
        working_set: if mem_ok != 0 { counters.WorkingSetSize as u64 } else { 0 },
        private_bytes: if mem_ok != 0 { counters.PagefileUsage as u64 } else { 0 },
    })
}

/// Read a REG_SZ value from HKEY_LOCAL_MACHINE.
pub fn read_hklm_string(subkey: &str, value: &str) -> Option<String> {
    use windows_sys::Win32::System::Registry::{RegOpenKeyExW, RegQueryValueExW, HKEY_LOCAL_MACHINE, KEY_READ};
    let subkey_w = to_wide(subkey);
    let mut key: HKEY = std::ptr::null_mut();
    let rc = unsafe {
        RegOpenKeyExW(
            HKEY_LOCAL_MACHINE,
            subkey_w.as_ptr(),
            0,
            KEY_READ,
            &mut key,
        )
    };
    if rc != 0 {
        return None;
    }
    let value_w = to_wide(value);
    let mut ty: u32 = 0;
    let mut size: u32 = 0;
    let rc = unsafe {
        RegQueryValueExW(
            key,
            value_w.as_ptr(),
            std::ptr::null(),
            &mut ty,
            std::ptr::null_mut(),
            &mut size,
        )
    };
    if rc != 0 || size == 0 {
        unsafe { RegCloseKey(key) };
        return None;
    }
    let mut buf = vec![0u8; size as usize];
    let rc = unsafe {
        RegQueryValueExW(
            key,
            value_w.as_ptr(),
            std::ptr::null(),
            &mut ty,
            buf.as_mut_ptr(),
            &mut size,
        )
    };
    unsafe { RegCloseKey(key) };
    if rc != 0 {
        return None;
    }
    let wide: Vec<u16> = buf
        .chunks_exact(2)
        .map(|c| u16::from_le_bytes([c[0], c[1]]))
        .collect();
    let s = wide_to_string(&wide).trim().to_string();
    if s.is_empty() {
        None
    } else {
        Some(s)
    }
}
