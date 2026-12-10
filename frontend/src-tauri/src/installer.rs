//! Własny instalator i deinstalator (Windows). To ten sam plik co aplikacja:
//! `GEO5-Analyzer-Setup-X.exe` instaluje się jako `GEO5 Analyzer.exe`, a `--uninstall` usuwa instalację.
//! Na innych systemach (`--setup` / `--uninstall`) okno działa jako podgląd — bez zmian na dysku.
use crate::system;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_dialog::DialogExt;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Mode {
    App,
    Setup,
    Uninstall,
}

impl Mode {
    fn route(self) -> &'static str {
        if self == Mode::Uninstall { "uninstall" } else { "setup" }
    }
}

static APP: OnceLock<AppHandle> = OnceLock::new();

fn has_arg(name: &str) -> bool {
    std::env::args().skip(1).any(|arg| arg == name)
}

fn arg_value(name: &str) -> Option<String> {
    let args: Vec<String> = std::env::args().collect();
    args.iter().position(|arg| arg == name).and_then(|i| args.get(i + 1).cloned())
}

/// Tryb z argumentów i nazwy pliku: pobrany `*Setup*.exe` to instalator, zainstalowany plik to aplikacja.
/// W wersji deweloperskiej także zmienna `G5A_MODE=setup|uninstall`.
pub fn detect_mode() -> Mode {
    if cfg!(debug_assertions) {
        match std::env::var("G5A_MODE").as_deref() {
            Ok("setup") => return Mode::Setup,
            Ok("uninstall") => return Mode::Uninstall,
            _ => {}
        }
    }
    if has_arg("--uninstall") {
        return Mode::Uninstall;
    }
    if has_arg("--setup") {
        return Mode::Setup;
    }
    let name = std::env::current_exe().ok().and_then(|exe| exe.file_stem().map(|s| s.to_string_lossy().to_lowercase())).unwrap_or_default();
    if cfg!(windows) && name.contains("setup") { Mode::Setup } else { Mode::App }
}

fn current_exe() -> Result<PathBuf, String> {
    std::env::current_exe().map_err(|_| "Nie udało się odczytać instalatora.".to_string())
}

/// Folder roboczy WebView2 instalatora — tymczasowy, żeby nie zostawiać śladów poza instalacją.
fn webview_data() -> PathBuf {
    std::env::temp_dir().join("GEO5-Analyzer-Setup")
}

fn version() -> String {
    APP.get().map(|app| app.package_info().version.to_string()).unwrap_or_else(|| "0.0.0".into())
}

#[derive(Clone, Serialize)]
struct Progress {
    step: &'static str,
    progress: f64,
}

fn report(step: &'static str, progress: f64) {
    if let Some(app) = APP.get() {
        let _ = app.emit("setup:progress", Progress { step, progress });
    }
}

// ---- Instalacja -----------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct InstallOptions {
    dir: String,
    desktop_shortcut: bool,
    start_menu_shortcut: bool,
    file_association: bool,
}

#[tauri::command]
fn setup_info() -> Value {
    let installed = system::installed();
    let dir = installed.as_ref().map(|i| PathBuf::from(&i.dir)).unwrap_or_else(system::default_dir);
    let size = std::env::current_exe().ok().and_then(|exe| exe.metadata().ok()).map(|m| m.len()).unwrap_or(0);
    let platform = if cfg!(windows) { "windows" } else if cfg!(target_os = "macos") { "macos" } else { "linux" };
    json!({
        "version": version(),
        "dir": dir.to_string_lossy(),
        "installed": installed,
        "sizeBytes": size,
        "platform": platform,
        "preview": !cfg!(windows),
    })
}

/// Wybór folderu; instalacja trafia do podfolderu „GEO5 Analyzer”, chyba że wybrano już taki.
#[tauri::command]
async fn setup_pick_dir(window: WebviewWindow, current: String) -> Option<String> {
    let (sender, receiver) = tokio::sync::oneshot::channel();
    let start = Path::new(&current).parent().map(Path::to_path_buf).unwrap_or_else(system::default_dir);
    window.dialog().file().set_parent(&window).set_title("Folder instalacji GEO5 Analyzer").set_directory(start).pick_folder(move |folder| {
        let _ = sender.send(folder);
    });
    let folder = receiver.await.ok()??.into_path().ok()?;
    let target = if folder.file_name().is_some_and(|name| name == system::PRODUCT) { folder } else { folder.join(system::PRODUCT) };
    Some(target.to_string_lossy().into_owned())
}

fn validate_dir(dir: &str) -> Result<PathBuf, String> {
    let path = PathBuf::from(dir.trim());
    if !path.is_absolute() || path.parent().is_none() {
        return Err("Wybierz pełną ścieżkę folderu instalacji.".into());
    }
    Ok(path)
}

fn now_ms() -> u128 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0)
}

/// Kopiuje instalator jako `GEO5 Analyzer.exe`; działający stary plik najpierw odsuwa na bok.
fn copy_binary(source: &Path, target: &Path) -> Result<u64, String> {
    let data = std::fs::read(source).map_err(|_| "Nie udało się odczytać instalatora.".to_string())?;
    if target.exists() && std::fs::remove_file(target).is_err() {
        let aside = target.with_extension(format!("{}.old", now_ms()));
        std::fs::rename(target, aside).map_err(|_| "GEO5 Analyzer jest nadal uruchomiony. Zamknij go i spróbuj ponownie.".to_string())?;
    }
    let mut file = std::fs::File::create(target).map_err(|_| "Brak uprawnień do zapisu w tym folderze. Wybierz inny folder.".to_string())?;
    let chunks = data.chunks(256 * 1024).collect::<Vec<_>>();
    for (index, chunk) in chunks.iter().enumerate() {
        file.write_all(chunk).map_err(|_| "Zabrakło miejsca na dysku albo zapis został przerwany.".to_string())?;
        report("copy", (index + 1) as f64 / chunks.len() as f64);
    }
    file.sync_all().map_err(|e| e.to_string())?;
    Ok(data.len() as u64)
}

fn install(options: &InstallOptions) -> Result<(), String> {
    let dir = validate_dir(&options.dir)?;
    let source = current_exe()?;
    let target = dir.join(system::EXE_NAME);

    report("prepare", 0.0);
    if let Some(previous) = system::installed() {
        system::kill_running(Path::new(&previous.dir));
    }
    system::kill_running(&dir);
    std::fs::create_dir_all(&dir).map_err(|_| "Nie udało się utworzyć folderu. Wybierz inny folder.".to_string())?;
    report("prepare", 1.0);

    let size = if source == target { source.metadata().map(|m| m.len()).unwrap_or(0) } else { copy_binary(&source, &target)? };

    report("shortcuts", 0.0);
    let (desktop, start_menu) = system::shortcut_paths();
    for (wanted, link) in [(options.desktop_shortcut, desktop), (options.start_menu_shortcut, start_menu)] {
        let Some(link) = link else { continue };
        if wanted {
            system::create_shortcut(&target, &link).map_err(|_| "Nie udało się utworzyć skrótu.".to_string())?;
        } else {
            let _ = std::fs::remove_file(link);
        }
    }
    report("shortcuts", 1.0);

    report("register", 0.0);
    system::register(&dir, &version(), (size / 1024) as u32).map_err(|_| "Nie udało się zarejestrować aplikacji w systemie.".to_string())?;
    if options.file_association {
        system::register_file_type(&target).map_err(|_| "Nie udało się skojarzyć plików .g5a z aplikacją.".to_string())?;
    } else {
        system::unregister_file_type();
    }
    report("register", 1.0);
    Ok(())
}

/// Podgląd na innych systemach: tylko przebieg kroków, bez zmian na dysku.
async fn simulate(steps: &[&'static str]) {
    for step in steps {
        for tick in 1..=6 {
            tokio::time::sleep(Duration::from_millis(110)).await;
            report(step, tick as f64 / 6.0);
        }
    }
}

#[tauri::command]
async fn setup_install(options: InstallOptions) -> Result<(), String> {
    if !cfg!(windows) {
        simulate(&["prepare", "copy", "shortcuts", "register"]).await;
        return Ok(());
    }
    tauri::async_runtime::spawn_blocking(move || install(&options)).await.map_err(|_| "Instalacja została przerwana.".to_string())?
}

/// Uruchamia zainstalowaną aplikację i zamyka instalator.
#[tauri::command]
fn setup_launch(app: AppHandle, dir: String) {
    let exe = PathBuf::from(dir).join(system::EXE_NAME);
    if cfg!(windows) {
        let _ = system::spawn_detached(&exe, &[]);
    }
    app.exit(0);
}

#[tauri::command]
fn setup_quit(app: AppHandle) {
    app.exit(0);
}

// ---- Deinstalacja ---------------------------------------------------------------------------

fn uninstall_dir() -> Option<PathBuf> {
    arg_value("--dir").map(PathBuf::from).or_else(|| system::installed().map(|i| PathBuf::from(i.dir)))
}

fn uninstall(remove_data: bool) -> Result<(), String> {
    let dir = uninstall_dir().ok_or("Nie znaleziono instalacji GEO5 Analyzer.")?;
    report("prepare", 0.0);
    system::kill_running(&dir);
    report("prepare", 1.0);

    report("files", 0.0);
    let (desktop, start_menu) = system::shortcut_paths();
    for link in [desktop, start_menu].into_iter().flatten() {
        let _ = std::fs::remove_file(link);
    }
    let exe = dir.join(system::EXE_NAME);
    if exe.exists() {
        std::fs::remove_file(&exe).map_err(|_| "GEO5 Analyzer jest nadal uruchomiony. Zamknij go i spróbuj ponownie.".to_string())?;
    }
    system::cleanup_dir(&dir);
    report("files", 1.0);

    report("register", 0.0);
    system::unregister();
    system::unregister_file_type();
    if remove_data {
        if let Some(app) = APP.get() {
            // Tylko ustawienia programu (lista ostatnich projektów). Pliki projektów .g5a zostają.
            for dir in [app.path().app_config_dir().ok(), app.path().app_local_data_dir().ok()].into_iter().flatten() {
                let _ = std::fs::remove_dir_all(dir);
            }
        }
    }
    report("register", 1.0);
    Ok(())
}

#[tauri::command]
async fn uninstall_run(remove_data: bool) -> Result<(), String> {
    if !cfg!(windows) {
        simulate(&["prepare", "files", "register"]).await;
        return Ok(());
    }
    tauri::async_runtime::spawn_blocking(move || uninstall(remove_data)).await.map_err(|_| "Deinstalacja została przerwana.".to_string())?
}

/// Deinstalator nie usunie pliku, z którego działa, więc przenosi się do katalogu tymczasowego.
fn relaunch_from_temp() -> bool {
    if !cfg!(windows) || has_arg("--temp") {
        return false;
    }
    let Ok(exe) = std::env::current_exe() else { return false };
    let Some(dir) = exe.parent().map(Path::to_path_buf) else { return false };
    let temp = std::env::temp_dir().join(format!("GEO5-Analyzer-Uninstall-{}.exe", std::process::id()));
    if std::fs::copy(&exe, &temp).is_err() {
        return false;
    }
    let dir = dir.to_string_lossy().into_owned();
    let mut args = vec!["--uninstall", "--temp", "--dir", dir.as_str()];
    if has_arg("--silent") {
        args.push("--silent");
    }
    system::spawn_detached(&temp, &args).is_ok()
}

fn after_uninstall() {
    if has_arg("--temp") {
        if let Ok(exe) = std::env::current_exe() {
            system::delete_after_exit(&[exe, webview_data()]);
        }
    }
}

// ---- Uruchomienie ---------------------------------------------------------------------------

fn create_window(app: &AppHandle, mode: Mode) -> tauri::Result<WebviewWindow> {
    // Tryb okna trafia do interfejsu przez skrypt startowy.
    let builder = WebviewWindowBuilder::new(app, "setup", WebviewUrl::App("index.html".into()))
        .initialization_script(format!("window.__G5A_SETUP__ = {:?};", mode.route()))
        .title(if mode == Mode::Uninstall { "Odinstaluj GEO5 Analyzer" } else { "Instalator GEO5 Analyzer" })
        .inner_size(960.0, 600.0)
        .resizable(false)
        .maximizable(false)
        .visible(false)
        .center();
    #[cfg(target_os = "macos")]
    let builder = builder.title_bar_style(tauri::TitleBarStyle::Overlay).hidden_title(true).traffic_light_position(tauri::LogicalPosition::new(18.0, 20.0));
    #[cfg(not(target_os = "macos"))]
    let builder = builder.decorations(false).data_directory(webview_data());
    let window = builder.build()?;
    let fallback = window.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(5)).await;
        if !fallback.is_visible().unwrap_or(true) {
            let _ = fallback.show();
        }
    });
    Ok(window)
}

pub fn run(mode: Mode, context: tauri::Context) {
    if mode == Mode::Uninstall && relaunch_from_temp() {
        return;
    }
    let silent = has_arg("--silent");
    if !silent && !system::ensure_webview() {
        return;
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![setup_info, setup_pick_dir, setup_install, setup_launch, setup_quit, uninstall_run])
        .setup(move |app| {
            let _ = APP.set(app.handle().clone());
            if mode == Mode::Uninstall && silent {
                if let Err(error) = uninstall(false) {
                    eprintln!("{error}");
                }
                after_uninstall();
                app.handle().exit(0);
                return Ok(());
            }
            create_window(app.handle(), mode)?;
            Ok(())
        })
        .build(context)
        .expect("nie udało się uruchomić instalatora")
        .run(move |_, event| {
            if let tauri::RunEvent::Exit = event {
                if mode == Mode::Uninstall {
                    after_uninstall();
                } else {
                    system::delete_after_exit(&[webview_data()]);
                }
            }
        });
}
