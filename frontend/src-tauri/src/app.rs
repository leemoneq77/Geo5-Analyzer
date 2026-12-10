//! Okno aplikacji: jedno okno bez systemowej ramki (na macOS z przyciskami okna nad treścią),
//! otwieranie plików `.g5a` z argumentów, z Findera i z drugiej uruchomionej kopii.
use std::sync::Mutex;
use std::time::Duration;
use crate::system;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

/// Plik projektu czekający na odebranie przez interfejs (np. dwuklik na `.g5a` przed startem okna).
#[derive(Default)]
pub struct PendingFile(Mutex<Option<String>>);

fn project_arg<I: IntoIterator<Item = String>>(args: I) -> Option<String> {
    args.into_iter().skip(1).find(|arg| arg.to_lowercase().ends_with(".g5a"))
}

/// Zapamiętuje plik i daje znać interfejsowi; interfejs odbiera go przez `take_pending_file`.
fn deliver(app: &AppHandle, path: String) {
    if let Some(state) = app.try_state::<PendingFile>() {
        *state.0.lock().unwrap() = Some(path);
    }
    focus(app);
    let _ = app.emit("project:open-file", ());
}

fn focus(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[tauri::command]
fn take_pending_file(state: tauri::State<PendingFile>) -> Option<String> {
    state.0.lock().unwrap().take()
}

#[tauri::command]
fn app_platform() -> &'static str {
    if cfg!(windows) { "windows" } else if cfg!(target_os = "macos") { "macos" } else { "linux" }
}

fn create_window(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title("GEO5 Analyzer")
        .inner_size(1440.0, 900.0)
        .min_inner_size(1100.0, 720.0)
        .visible(false)
        .center();
    // macOS: przyciski okna zostają, ale nad własnym paskiem tytułu. Windows/Linux: własne przyciski.
    #[cfg(target_os = "macos")]
    let builder = builder
        .title_bar_style(tauri::TitleBarStyle::Overlay)
        .hidden_title(true)
        .traffic_light_position(tauri::LogicalPosition::new(18.0, 18.0));
    #[cfg(not(target_os = "macos"))]
    let builder = builder.decorations(false);
    let window = builder.build()?;
    // Interfejs pokazuje okno po pierwszym renderze; to tylko zabezpieczenie, gdyby się nie zgłosił.
    let fallback = window.clone();
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(Duration::from_secs(5)).await;
        if !fallback.is_visible().unwrap_or(true) {
            let _ = fallback.show();
        }
    });
    Ok(window)
}

pub fn run(context: tauri::Context) {
    let startup = project_arg(std::env::args());
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| match project_arg(args) {
            Some(path) => deliver(app, path),
            None => focus(app),
        }))
        .plugin(tauri_plugin_dialog::init())
        .manage(PendingFile(Mutex::new(startup)))
        .invoke_handler(tauri::generate_handler![
            take_pending_file,
            app_platform,
            crate::project::project_create,
            crate::project::project_open,
            crate::project::project_save,
            crate::project::project_set_meta,
            crate::project::project_put_pdf,
            crate::project::project_get_pdf,
            crate::project::project_delete_pdf,
            crate::project::project_exists,
            crate::project::recent_list,
            crate::project::recent_remove,
            crate::project::recent_pin,
            crate::project::default_project_dir,
            crate::project::pick_project_file,
            crate::project::pick_folder,
            crate::project::reveal_path,
        ])
        .setup(|app| {
            system::cleanup_after_update();
            create_window(app.handle())?;
            Ok(())
        })
        .build(context)
        .expect("nie udało się uruchomić GEO5 Analyzer")
        .run(|app, event| {
            // macOS: dwuklik na pliku `.g5a` w Finderze (także gdy aplikacja już działa).
            #[cfg(any(target_os = "macos", target_os = "ios"))]
            if let tauri::RunEvent::Opened { urls } = &event {
                if let Some(path) = urls.iter().filter_map(|url| url.to_file_path().ok()).next() {
                    deliver(app, path.to_string_lossy().into_owned());
                }
            }
            let _ = (app, &event);
        });
}
