// Bez okna konsoli w wydaniu.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod app;
mod installer;
mod project;
mod system;

fn main() {
    // Jeden kontekst (zasoby interfejsu wbudowane raz) dla aplikacji, instalatora i deinstalatora.
    let context = tauri::generate_context!();
    match installer::detect_mode() {
        installer::Mode::App => {
            if system::ensure_webview() {
                app::run(context);
            }
        }
        mode => installer::run(mode, context),
    }
}
