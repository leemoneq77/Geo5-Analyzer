//! Integracja z Windows: wpis w „Aplikacjach”, skróty, skojarzenie plików `.g5a`,
//! zamykanie działających kopii. Poza Windows funkcje nic nie robią — instalator działa
//! tam tylko jako podgląd interfejsu (na macOS aplikację instaluje się z obrazu .dmg).
use std::path::{Path, PathBuf};

pub const PRODUCT: &str = "GEO5 Analyzer";
pub const EXE_NAME: &str = "GEO5 Analyzer.exe";
#[cfg_attr(not(windows), allow(dead_code))]
pub const SHORTCUT_NAME: &str = "GEO5 Analyzer.lnk";

#[derive(Debug, Clone, serde::Serialize)]
pub struct Installed {
    pub dir: String,
    pub version: Option<String>,
}

/// Domyślny folder: `%LOCALAPPDATA%\Programs\GEO5 Analyzer` (bez uprawnień administratora).
pub fn default_dir() -> PathBuf {
    let base = std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(std::env::temp_dir);
    base.join("Programs").join(PRODUCT)
}

/// Po aktualizacji: działający plik zamieniony w trakcie instalacji ma rozszerzenie `.old`.
pub fn cleanup_after_update() {
    let Some(dir) = std::env::current_exe().ok().and_then(|exe| exe.parent().map(Path::to_path_buf)) else { return };
    remove_old_files(&dir);
}

fn remove_old_files(dir: &Path) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        if entry.path().extension().is_some_and(|ext| ext == "old") {
            let _ = std::fs::remove_file(entry.path());
        }
    }
}

/// Po deinstalacji: pozostałe pliki `.old` i pusty folder instalacji.
pub fn cleanup_dir(dir: &Path) {
    remove_old_files(dir);
    let _ = std::fs::remove_dir(dir);
}

#[cfg(windows)]
pub use windows::*;

#[cfg(not(windows))]
pub use other::*;

#[cfg(windows)]
mod windows {
    use super::{Installed, EXE_NAME, PRODUCT};
    use std::os::windows::process::CommandExt;
    use std::path::{Path, PathBuf};
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    const UNINSTALL: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall";
    const KEY: &str = "GEO5Analyzer";
    const CLASSES: &str = r"Software\Classes";
    const PROG_ID: &str = "GEO5Analyzer.Project";
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    fn hkcu() -> RegKey {
        RegKey::predef(HKEY_CURRENT_USER)
    }

    pub fn installed() -> Option<Installed> {
        let key = hkcu().open_subkey(format!(r"{UNINSTALL}\{KEY}")).ok()?;
        let dir: String = key.get_value("InstallLocation").ok()?;
        Path::new(&dir).join(EXE_NAME).exists().then(|| Installed { dir, version: key.get_value("DisplayVersion").ok() })
    }

    pub fn register(dir: &Path, version: &str, size_kb: u32) -> std::io::Result<()> {
        let (key, _) = hkcu().create_subkey(format!(r"{UNINSTALL}\{KEY}"))?;
        let exe = dir.join(EXE_NAME);
        let exe = exe.to_string_lossy();
        key.set_value("DisplayName", &PRODUCT)?;
        key.set_value("DisplayVersion", &version)?;
        key.set_value("Publisher", &PRODUCT)?;
        key.set_value("DisplayIcon", &format!("\"{exe}\",0"))?;
        key.set_value("InstallLocation", &dir.to_string_lossy().as_ref())?;
        key.set_value("UninstallString", &format!("\"{exe}\" --uninstall"))?;
        key.set_value("QuietUninstallString", &format!("\"{exe}\" --uninstall --silent"))?;
        key.set_value("EstimatedSize", &size_kb)?;
        key.set_value("NoModify", &1u32)?;
        key.set_value("NoRepair", &1u32)?;
        Ok(())
    }

    pub fn unregister() {
        let _ = hkcu().delete_subkey_all(format!(r"{UNINSTALL}\{KEY}"));
    }

    /// Dwuklik na pliku `.g5a` otwiera projekt w GEO5 Analyzer.
    pub fn register_file_type(exe: &Path) -> std::io::Result<()> {
        let exe = exe.to_string_lossy();
        let (ext, _) = hkcu().create_subkey(format!(r"{CLASSES}\.g5a"))?;
        ext.set_value("", &PROG_ID)?;
        ext.set_value("Content Type", &"application/x-geo5-analyzer-project")?;
        let (class, _) = hkcu().create_subkey(format!(r"{CLASSES}\{PROG_ID}"))?;
        class.set_value("", &"Projekt GEO5 Analyzer")?;
        let (icon, _) = class.create_subkey("DefaultIcon")?;
        icon.set_value("", &format!("\"{exe}\",0"))?;
        let (command, _) = class.create_subkey(r"shell\open\command")?;
        command.set_value("", &format!("\"{exe}\" \"%1\""))?;
        notify_associations();
        Ok(())
    }

    pub fn unregister_file_type() {
        let classes = hkcu();
        if let Ok(ext) = classes.open_subkey(format!(r"{CLASSES}\.g5a")) {
            if ext.get_value::<String, _>("").ok().as_deref() == Some(PROG_ID) {
                let _ = classes.delete_subkey_all(format!(r"{CLASSES}\.g5a"));
            }
        }
        let _ = classes.delete_subkey_all(format!(r"{CLASSES}\{PROG_ID}"));
        notify_associations();
    }

    fn notify_associations() {
        use windows_sys::Win32::UI::Shell::{SHChangeNotify, SHCNE_ASSOCCHANGED, SHCNF_IDLIST};
        unsafe { SHChangeNotify(SHCNE_ASSOCCHANGED as i32, SHCNF_IDLIST, std::ptr::null(), std::ptr::null()) };
    }

    fn known_dirs() -> (Option<PathBuf>, Option<PathBuf>) {
        let profile = std::env::var_os("USERPROFILE").map(PathBuf::from);
        let desktop = desktop_dir().or_else(|| profile.map(|p| p.join("Desktop")));
        let programs = std::env::var_os("APPDATA").map(|a| PathBuf::from(a).join(r"Microsoft\Windows\Start Menu\Programs"));
        (desktop, programs)
    }

    /// Pulpit z ustawień powłoki (może być przeniesiony, np. do OneDrive).
    fn desktop_dir() -> Option<PathBuf> {
        let key = hkcu().open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders").ok()?;
        let raw: String = key.get_value("Desktop").ok()?;
        let expanded = raw.split('%').enumerate().map(|(i, part)| if i % 2 == 1 { std::env::var(part).unwrap_or_default() } else { part.to_owned() }).collect::<String>();
        Some(PathBuf::from(expanded))
    }

    pub fn shortcut_paths() -> (Option<PathBuf>, Option<PathBuf>) {
        let (desktop, programs) = known_dirs();
        (desktop.map(|d| d.join(super::SHORTCUT_NAME)), programs.map(|p| p.join(super::SHORTCUT_NAME)))
    }

    pub fn create_shortcut(target: &Path, link: &Path) -> Result<(), String> {
        if let Some(parent) = link.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let mut shortcut = mslnk::ShellLink::new(target).map_err(|e| e.to_string())?;
        shortcut.set_working_dir(target.parent().map(|p| p.to_string_lossy().into_owned()));
        shortcut.set_icon_location(Some(target.to_string_lossy().into_owned()));
        shortcut.create_lnk(link).map_err(|e| e.to_string())
    }

    /// Zamyka procesy uruchomione z danego folderu (np. działającą aplikację przed aktualizacją).
    pub fn kill_running(dir: &Path) {
        use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
        use windows_sys::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
        use windows_sys::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, TerminateProcess, WaitForSingleObject, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SYNCHRONIZE, PROCESS_TERMINATE};

        let prefix = dir.to_string_lossy().to_lowercase();
        let prefix = prefix.trim_end_matches('\\').to_owned() + "\\";
        let own = std::process::id();
        unsafe {
            let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
            if snapshot == INVALID_HANDLE_VALUE {
                return;
            }
            let mut entry: PROCESSENTRY32W = std::mem::zeroed();
            entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
            let mut more = Process32FirstW(snapshot, &mut entry) != 0;
            while more {
                let pid = entry.th32ProcessID;
                if pid != own {
                    let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_TERMINATE | PROCESS_SYNCHRONIZE, 0, pid);
                    if !process.is_null() {
                        let mut buffer = [0u16; 1024];
                        let mut length = buffer.len() as u32;
                        if QueryFullProcessImageNameW(process, 0, buffer.as_mut_ptr(), &mut length) != 0 {
                            let path = String::from_utf16_lossy(&buffer[..length as usize]).to_lowercase();
                            if path.starts_with(&prefix) {
                                TerminateProcess(process, 0);
                                WaitForSingleObject(process, 3_000);
                            }
                        }
                        CloseHandle(process);
                    }
                }
                more = Process32NextW(snapshot, &mut entry) != 0;
            }
            CloseHandle(snapshot);
        }
    }

    /// Tymczasowy deinstalator i folder WebView2 instalatora usuwają się chwilę po zamknięciu.
    pub fn delete_after_exit(paths: &[PathBuf]) {
        let mut script = String::from("/C ping -n 3 127.0.0.1 >nul");
        for path in paths {
            let path = path.display();
            script.push_str(&format!(" & del /f /q \"{path}\" 2>nul & rmdir /s /q \"{path}\" 2>nul"));
        }
        let _ = std::process::Command::new("cmd").raw_arg(script).creation_flags(CREATE_NO_WINDOW).spawn();
    }

    pub fn spawn_detached(exe: &Path, args: &[&str]) -> std::io::Result<()> {
        const DETACHED_PROCESS: u32 = 0x0000_0008;
        std::process::Command::new(exe).args(args).creation_flags(DETACHED_PROCESS).spawn().map(drop)
    }

    /// Bez WebView2 nie da się pokazać interfejsu (rzadkie na Windows 10/11) — wskazujemy, skąd go pobrać.
    pub fn ensure_webview() -> bool {
        use windows_sys::Win32::UI::WindowsAndMessaging::{IDYES, MB_ICONINFORMATION, MB_YESNO};
        if tauri::webview_version().is_ok() {
            return true;
        }
        let question = "GEO5 Analyzer potrzebuje składnika Microsoft Edge WebView2, którego brakuje na tym komputerze.\n\nOtworzyć stronę Microsoft z instalatorem WebView2?";
        if message_box(question, MB_YESNO | MB_ICONINFORMATION) == IDYES {
            let _ = std::process::Command::new("cmd")
                .raw_arg("/C start \"\" \"https://developer.microsoft.com/microsoft-edge/webview2/\"")
                .creation_flags(CREATE_NO_WINDOW)
                .spawn();
        }
        false
    }

    pub fn message_box(text: &str, flags: u32) -> i32 {
        use windows_sys::Win32::UI::WindowsAndMessaging::MessageBoxW;
        let wide = |s: &str| s.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
        let (text, title) = (wide(text), wide(PRODUCT));
        unsafe { MessageBoxW(std::ptr::null_mut(), text.as_ptr(), title.as_ptr(), flags) }
    }
}

#[cfg(not(windows))]
mod other {
    use super::Installed;
    use std::path::{Path, PathBuf};

    pub fn installed() -> Option<Installed> {
        None
    }
    pub fn register(_: &Path, _: &str, _: u32) -> std::io::Result<()> {
        Ok(())
    }
    pub fn unregister() {}
    pub fn register_file_type(_: &Path) -> std::io::Result<()> {
        Ok(())
    }
    pub fn unregister_file_type() {}
    pub fn shortcut_paths() -> (Option<PathBuf>, Option<PathBuf>) {
        (None, None)
    }
    pub fn create_shortcut(_: &Path, _: &Path) -> Result<(), String> {
        Ok(())
    }
    pub fn kill_running(_: &Path) {}
    pub fn delete_after_exit(_: &[PathBuf]) {}
    pub fn spawn_detached(exe: &Path, args: &[&str]) -> std::io::Result<()> {
        std::process::Command::new(exe).args(args).spawn().map(drop)
    }
    pub fn ensure_webview() -> bool {
        true
    }
}
