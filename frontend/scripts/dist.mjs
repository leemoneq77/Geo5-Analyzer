// Pliki do wydania (w folderze release/app): na Windows instalator — ten sam plik co program,
// nazwany tak, żeby uruchomił się jako instalator; na macOS obraz .dmg z aplikacją.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

const { version } = JSON.parse(readFileSync("package.json", "utf8"))
const out = join("..", "release", "app")
mkdirSync(out, { recursive: true })

function copy(source, name) {
  const target = join(out, name)
  copyFileSync(source, target)
  console.log(`${target} (${(statSync(target).size / 1024 / 1024).toFixed(1)} MB)`)
}

if (process.platform === "darwin") {
  // Wersja uniwersalna (Apple Silicon i Intel) albo lokalna dla bieżącego procesora.
  const dirs = ["src-tauri/target/universal-apple-darwin/release/bundle/dmg", "src-tauri/target/release/bundle/dmg"]
  const dmg = dirs.filter(existsSync).flatMap(dir => readdirSync(dir).filter(n => n.endsWith(".dmg") && n.includes(version)).map(n => join(dir, n)))[0]
  if (!dmg) throw new Error(`Nie znaleziono obrazu .dmg w wersji ${version}`)
  copy(dmg, `GEO5-Analyzer-${version}-mac.dmg`)
} else if (process.platform === "win32") {
  copy("src-tauri/target/release/geo5-analyzer.exe", `GEO5-Analyzer-Setup-${version}.exe`)
} else {
  copy("src-tauri/target/release/geo5-analyzer", `geo5-analyzer-${version}-linux`)
}
