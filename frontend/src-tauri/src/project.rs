//! Plik projektu `.g5a`: archiwum ZIP z `manifest.json` (nazwa, opis, autorzy…), `runs.json`
//! (warianty) i `pdf/<id>.pdf` (oryginalne raporty GEO5). Zapis zawsze do pliku tymczasowego
//! w tym samym folderze i podmiana — przerwany zapis nie psuje projektu.
//!
//! Lista ostatnich projektów leży w folderze ustawień aplikacji (`recent.json`).
use percent_encoding::percent_decode_str;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, Manager, WebviewWindow};
use tauri_plugin_dialog::DialogExt;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

const FORMAT: &str = "geo5-analyzer-project";
const FORMAT_VERSION: u64 = 1;
const MANIFEST: &str = "manifest.json";
const RUNS: &str = "runs.json";
const PDF_DIR: &str = "pdf/";
const EXTENSION: &str = "g5a";
const RECENT_LIMIT: usize = 40;

/// Jeden zapis naraz — kolejne zmiany czekają, zamiast nadpisywać się nawzajem.
static WRITE: Mutex<()> = Mutex::new(());
static RECENT: Mutex<()> = Mutex::new(());

type Result<T> = std::result::Result<T, String>;

#[derive(Serialize)]
pub struct Opened {
    #[serde(rename = "ref")]
    path: String,
    meta: Value,
    runs: Value,
}

// ---- Archiwum -------------------------------------------------------------------------------

fn project_path(path: &str) -> Result<PathBuf> {
    let path = PathBuf::from(path.trim());
    let ok = path.is_absolute() && path.extension().is_some_and(|ext| ext.eq_ignore_ascii_case(EXTENSION));
    ok.then_some(path).ok_or_else(|| "Nieprawidłowa ścieżka projektu (oczekiwano pliku .g5a).".into())
}

/// Identyfikator wariantu staje się nazwą pliku w archiwum — tylko bezpieczne znaki.
fn pdf_name(id: &str) -> Result<String> {
    let ok = !id.is_empty() && id.len() <= 80 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    ok.then(|| format!("{PDF_DIR}{id}.pdf")).ok_or_else(|| "Nieprawidłowy identyfikator raportu.".into())
}

fn open_archive(path: &Path) -> Result<ZipArchive<File>> {
    let file = File::open(path).map_err(|_| "Nie znaleziono pliku projektu. Mógł zostać przeniesiony albo usunięty.".to_string())?;
    ZipArchive::new(file).map_err(|_| "To nie jest projekt GEO5 Analyzer albo plik jest uszkodzony.".to_string())
}

fn read_entry(archive: &mut ZipArchive<File>, name: &str) -> Option<Vec<u8>> {
    let mut entry = archive.by_name(name).ok()?;
    let mut data = Vec::with_capacity(entry.size() as usize);
    entry.read_to_end(&mut data).ok()?;
    Some(data)
}

fn load(path: &Path) -> Result<(Value, Value)> {
    let mut archive = open_archive(path)?;
    let manifest: Value = read_entry(&mut archive, MANIFEST)
        .and_then(|data| serde_json::from_slice(&data).ok())
        .ok_or("Plik projektu nie ma opisu projektu (manifest.json).")?;
    if manifest["format"] != FORMAT {
        return Err("To nie jest projekt GEO5 Analyzer.".into());
    }
    if manifest["version"].as_u64().unwrap_or(0) > FORMAT_VERSION {
        return Err("Projekt zapisano w nowszej wersji GEO5 Analyzer. Zaktualizuj program, aby go otworzyć.".into());
    }
    let runs = read_entry(&mut archive, RUNS).and_then(|data| serde_json::from_slice(&data).ok()).unwrap_or_else(|| json!([]));
    Ok((manifest["meta"].clone(), runs))
}

/// Zmiana plików PDF przy przepisywaniu archiwum.
enum PdfChange<'a> {
    Keep,
    Put(&'a str, &'a [u8]),
    Delete(&'a str),
    Clear,
}

/// Przepisuje archiwum: nowe `manifest.json` / `runs.json` (gdy podane) i zmiana PDF.
/// Pozostałe pliki kopiowane bez ponownej kompresji.
fn write_failed<E>(_: E) -> String {
    "Nie udało się zapisać projektu. Sprawdź miejsce na dysku i uprawnienia do folderu.".to_string()
}

fn rewrite(path: &Path, meta: Option<&Value>, runs: Option<&Value>, change: PdfChange) -> Result<()> {
    let _guard = WRITE.lock().unwrap_or_else(|e| e.into_inner());
    let mut previous = if path.exists() { Some(open_archive(path)?) } else { None };
    let temp = path.with_extension(format!("{EXTENSION}.zapis"));

    let result = (|| -> Result<()> {
        let mut zip = ZipWriter::new(File::create(&temp).map_err(write_failed)?);
        let json_options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        // PDF z GEO5 jest już skompresowany — zapis bez kompresji jest szybszy i prawie tak samo mały.
        let pdf_options = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
        let replaced = match &change {
            PdfChange::Put(id, _) | PdfChange::Delete(id) => Some(pdf_name(id)?),
            _ => None,
        };

        if let Some(meta) = meta {
            let manifest = json!({ "format": FORMAT, "version": FORMAT_VERSION, "meta": meta });
            zip.start_file(MANIFEST, json_options).map_err(|e| e.to_string())?;
            zip.write_all(&serde_json::to_vec_pretty(&manifest).map_err(|e| e.to_string())?).map_err(write_failed)?;
        }
        if let Some(runs) = runs {
            zip.start_file(RUNS, json_options).map_err(|e| e.to_string())?;
            zip.write_all(&serde_json::to_vec(runs).map_err(|e| e.to_string())?).map_err(write_failed)?;
        }
        if let Some(archive) = previous.as_mut() {
            for index in 0..archive.len() {
                let entry = archive.by_index_raw(index).map_err(|_| "Plik projektu jest uszkodzony.".to_string())?;
                let name = entry.name().to_owned();
                let skip = (name == MANIFEST && meta.is_some())
                    || (name == RUNS && runs.is_some())
                    || (name.starts_with(PDF_DIR) && matches!(change, PdfChange::Clear))
                    || replaced.as_deref() == Some(name.as_str());
                if !skip {
                    zip.raw_copy_file(entry).map_err(write_failed)?;
                }
            }
        }
        if let PdfChange::Put(_, data) = change {
            zip.start_file(replaced.as_deref().unwrap_or_default(), pdf_options).map_err(|e| e.to_string())?;
            zip.write_all(data).map_err(write_failed)?;
        }
        zip.finish().map_err(write_failed)?.sync_all().map_err(write_failed)?;
        Ok(())
    })();

    drop(previous);
    match result {
        Ok(()) => fs::rename(&temp, path).map_err(|_| {
            let _ = fs::remove_file(&temp);
            "Nie udało się zapisać projektu — plik jest zablokowany przez inny program.".to_string()
        }),
        Err(error) => {
            let _ = fs::remove_file(&temp);
            Err(error)
        }
    }
}

async fn blocking<T: Send + 'static>(task: impl FnOnce() -> Result<T> + Send + 'static) -> Result<T> {
    tauri::async_runtime::spawn_blocking(task).await.map_err(|_| "Operacja na pliku została przerwana.".to_string())?
}

// ---- Komendy projektu -----------------------------------------------------------------------

#[tauri::command]
pub async fn project_create(app: AppHandle, path: String, meta: Value) -> Result<Opened> {
    let target = project_path(&path)?;
    if target.exists() {
        return Err("W tym folderze jest już projekt o tej nazwie. Wybierz inną nazwę albo folder.".into());
    }
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|_| "Nie udało się utworzyć folderu projektu.".to_string())?;
    }
    let (file, stored) = (target.clone(), meta.clone());
    blocking(move || rewrite(&file, Some(&stored), Some(&json!([])), PdfChange::Keep)).await?;
    touch_recent(&app, &path, &meta, true);
    Ok(Opened { path, meta, runs: json!([]) })
}

#[tauri::command]
pub async fn project_open(app: AppHandle, path: String) -> Result<Opened> {
    let file = project_path(&path)?;
    let (meta, runs) = blocking(move || load(&file)).await?;
    touch_recent(&app, &path, &meta, true);
    Ok(Opened { path, meta, runs })
}

#[tauri::command]
pub async fn project_save(app: AppHandle, path: String, meta: Value, runs: Value) -> Result<()> {
    let file = project_path(&path)?;
    let stored = meta.clone();
    blocking(move || rewrite(&file, Some(&stored), Some(&runs), PdfChange::Keep)).await?;
    touch_recent(&app, &path, &meta, false);
    Ok(())
}

/// Zmiana nazwy, opisu i autorów bez otwierania projektu (ekran główny).
#[tauri::command]
pub async fn project_set_meta(app: AppHandle, path: String, meta: Value) -> Result<()> {
    let file = project_path(&path)?;
    let stored = meta.clone();
    blocking(move || rewrite(&file, Some(&stored), None, PdfChange::Keep)).await?;
    touch_recent(&app, &path, &meta, false);
    Ok(())
}

fn header(request: &Request<'_>, name: &str) -> Result<String> {
    let raw = request.headers().get(name).and_then(|v| v.to_str().ok()).ok_or_else(|| format!("Brak nagłówka {name}."))?;
    Ok(percent_decode_str(raw).decode_utf8_lossy().into_owned())
}

/// Treść PDF przychodzi jako surowe bajty; ścieżka i identyfikator w nagłówkach (zakodowane URL).
#[tauri::command]
pub async fn project_put_pdf(request: Request<'_>) -> Result<()> {
    let InvokeBody::Raw(data) = request.body() else { return Err("Oczekiwano treści pliku PDF.".into()) };
    let file = project_path(&header(&request, "x-project")?)?;
    let id = header(&request, "x-id")?;
    pdf_name(&id)?;
    let data = data.clone();
    blocking(move || rewrite(&file, None, None, PdfChange::Put(&id, &data))).await
}

/// Pusta odpowiedź oznacza brak pliku PDF w projekcie.
#[tauri::command]
pub async fn project_get_pdf(path: String, id: String) -> Result<Response> {
    let file = project_path(&path)?;
    let name = pdf_name(&id)?;
    let data = blocking(move || Ok(open_archive(&file).ok().and_then(|mut archive| read_entry(&mut archive, &name)).unwrap_or_default())).await?;
    Ok(Response::new(data))
}

/// Bez `id` usuwa wszystkie raporty PDF z projektu.
#[tauri::command]
pub async fn project_delete_pdf(path: String, id: Option<String>) -> Result<()> {
    let file = project_path(&path)?;
    blocking(move || match id.as_deref() {
        Some(id) => rewrite(&file, None, None, PdfChange::Delete(id)),
        None => rewrite(&file, None, None, PdfChange::Clear),
    })
    .await
}

#[tauri::command]
pub fn project_exists(path: String) -> bool {
    project_path(&path).is_ok_and(|p| p.exists())
}

// ---- Ostatnie projekty ----------------------------------------------------------------------

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct RecentEntry {
    path: String,
    meta: Value,
    opened_at: i64,
    #[serde(default)]
    pinned: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentItem {
    #[serde(rename = "ref")]
    path: String,
    meta: Value,
    opened_at: i64,
    pinned: bool,
    missing: bool,
}

fn now_ms() -> i64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as i64).unwrap_or(0)
}

fn recent_file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|dir| dir.join("recent.json"))
}

fn read_recent(app: &AppHandle) -> Vec<RecentEntry> {
    recent_file(app).and_then(|file| fs::read(file).ok()).and_then(|data| serde_json::from_slice(&data).ok()).unwrap_or_default()
}

fn write_recent(app: &AppHandle, list: &[RecentEntry]) {
    let Some(file) = recent_file(app) else { return };
    if let Some(dir) = file.parent() {
        let _ = fs::create_dir_all(dir);
    }
    if let Ok(data) = serde_json::to_vec_pretty(list) {
        let temp = file.with_extension("json.zapis");
        if fs::write(&temp, data).is_ok() {
            let _ = fs::rename(temp, file);
        }
    }
}

fn same_path(a: &str, b: &str) -> bool {
    if cfg!(windows) || cfg!(target_os = "macos") { a.eq_ignore_ascii_case(b) } else { a == b }
}

fn update_recent(app: &AppHandle, change: impl FnOnce(&mut Vec<RecentEntry>)) {
    let _guard = RECENT.lock().unwrap_or_else(|e| e.into_inner());
    let mut list = read_recent(app);
    change(&mut list);
    list.truncate(RECENT_LIMIT);
    write_recent(app, &list);
}

/// Otwarcie przenosi projekt na początek listy; zapis tylko odświeża opis.
fn touch_recent(app: &AppHandle, path: &str, meta: &Value, opened: bool) {
    update_recent(app, |list| {
        let previous = list.iter().position(|e| same_path(&e.path, path)).map(|i| list.remove(i));
        let pinned = previous.as_ref().is_some_and(|e| e.pinned);
        let opened_at = if opened { now_ms() } else { previous.as_ref().map(|e| e.opened_at).unwrap_or_else(now_ms) };
        let entry = RecentEntry { path: path.to_owned(), meta: meta.clone(), opened_at, pinned };
        let index = if opened { 0 } else { list.iter().position(|e| e.opened_at < opened_at).unwrap_or(list.len()) };
        list.insert(index, entry);
    });
}

#[tauri::command]
pub fn recent_list(app: AppHandle) -> Vec<RecentItem> {
    read_recent(&app)
        .into_iter()
        .map(|e| RecentItem { missing: !Path::new(&e.path).exists(), path: e.path, meta: e.meta, opened_at: e.opened_at, pinned: e.pinned })
        .collect()
}

#[tauri::command]
pub fn recent_remove(app: AppHandle, path: String) {
    update_recent(&app, |list| list.retain(|e| !same_path(&e.path, &path)));
}

#[tauri::command]
pub fn recent_pin(app: AppHandle, path: String, pinned: bool) {
    update_recent(&app, |list| {
        if let Some(entry) = list.iter_mut().find(|e| same_path(&e.path, &path)) {
            entry.pinned = pinned;
        }
    });
}

// ---- Okna wyboru i system plików ------------------------------------------------------------

/// Domyślne miejsce nowych projektów: `Dokumenty/GEO5 Analyzer`.
#[tauri::command]
pub fn default_project_dir(app: AppHandle) -> String {
    let base = app.path().document_dir().or_else(|_| app.path().home_dir()).unwrap_or_else(|_| std::env::temp_dir());
    base.join("GEO5 Analyzer").to_string_lossy().into_owned()
}

#[tauri::command]
pub async fn pick_project_file(window: WebviewWindow) -> Option<String> {
    let (sender, receiver) = tokio::sync::oneshot::channel();
    window
        .dialog()
        .file()
        .set_parent(&window)
        .set_title("Otwórz projekt GEO5 Analyzer")
        .add_filter("Projekt GEO5 Analyzer", &[EXTENSION])
        .pick_file(move |file| {
            let _ = sender.send(file);
        });
    let file = receiver.await.ok()??.into_path().ok()?;
    Some(file.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn pick_folder(window: WebviewWindow, current: Option<String>) -> Option<String> {
    let (sender, receiver) = tokio::sync::oneshot::channel();
    let mut dialog = window.dialog().file().set_parent(&window).set_title("Folder projektu");
    if let Some(dir) = current.map(PathBuf::from).filter(|dir| dir.is_dir()) {
        dialog = dialog.set_directory(dir);
    }
    dialog.pick_folder(move |folder| {
        let _ = sender.send(folder);
    });
    let folder = receiver.await.ok()??.into_path().ok()?;
    Some(folder.to_string_lossy().into_owned())
}

/// Pokazuje plik w Finderze / Eksploratorze (zaznaczony w swoim folderze).
#[tauri::command]
pub fn reveal_path(path: String) -> Result<()> {
    let file = PathBuf::from(&path);
    if !file.exists() {
        return Err("Nie znaleziono pliku projektu.".into());
    }
    let status = if cfg!(target_os = "macos") {
        std::process::Command::new("open").arg("-R").arg(&file).spawn()
    } else if cfg!(windows) {
        explorer_select(&file)
    } else {
        std::process::Command::new("xdg-open").arg(file.parent().unwrap_or(&file)).spawn()
    };
    status.map(drop).map_err(|_| "Nie udało się otworzyć folderu projektu.".into())
}

#[cfg(windows)]
fn explorer_select(file: &Path) -> std::io::Result<std::process::Child> {
    use std::os::windows::process::CommandExt;
    std::process::Command::new("explorer").raw_arg(format!("/select,\"{}\"", file.display())).spawn()
}

#[cfg(not(windows))]
fn explorer_select(file: &Path) -> std::io::Result<std::process::Child> {
    std::process::Command::new("open").arg(file).spawn()
}
