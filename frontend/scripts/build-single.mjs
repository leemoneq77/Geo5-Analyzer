/**
 * Buduje aplikację jako JEDEN plik HTML (kod, style, fonty i worker PDF w środku),
 * który można otworzyć dwuklikiem — bez Node.js i bez serwera.
 * Uruchomienie: npm run build:single  →  release/GEO5-Analyzer.html
 */
import { randomUUID } from "node:crypto"
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { build } from "vite"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const outDir = path.join(root, "dist-single")
const releaseDir = path.resolve(root, "..", "release")

rmSync(outDir, { recursive: true, force: true })
await build({
  root,
  base: "./",
  logLevel: "warn",
  build: {
    outDir,
    emptyOutDir: true,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 100000,
    rolldownOptions: { output: { codeSplitting: false } },
  },
})

const assets = path.join(outDir, "assets")
let html = readFileSync(path.join(outDir, "index.html"), "utf8")

// Skrypty modułowe → wstawione bezpośrednio do HTML.
html = html.replace(/<script type="module" crossorigin src="\.\/assets\/([^"]+)"><\/script>/g, (_, file) => {
  const js = readFileSync(path.join(assets, file), "utf8").replace(/<\/script/gi, "<\\/script")
  return `<script type="module">${js}</script>`
})
// Arkusze stylów → <style>.
html = html.replace(/<link rel="stylesheet" crossorigin href="\.\/assets\/([^"]+)">/g, (_, file) => `<style>${readFileSync(path.join(assets, file), "utf8")}</style>`)
// Favicon → data URL.
html = html.replace(/href="\.\/favicon\.svg"/, () => `href="data:image/svg+xml;base64,${readFileSync(path.join(outDir, "favicon.svg")).toString("base64")}"`)

const leftovers = html.match(/(?:src|href)="\.\/assets\/[^"]+"/g)
if (leftovers) throw new Error(`Nie wszystkie pliki zostały osadzone: ${leftovers.join(", ")}`)

mkdirSync(releaseDir, { recursive: true })
// Zachowaj każdy samodzielny build do wysłania, nawet gdy kolejny powstanie przed publikacją.
const buildId = new Date().toISOString().replaceAll(":", "-") + "-" + randomUUID()
html += `\n<!-- GEO5 Analyzer build ${buildId} -->\n`
const target = path.join(releaseDir, "GEO5-Analyzer.html")
writeFileSync(target, html)
rmSync(outDir, { recursive: true, force: true })
const buildsDir = path.join(releaseDir, "builds")
mkdirSync(buildsDir, { recursive: true })
const archive = path.join(buildsDir, `GEO5-Analyzer-${buildId}.html`)
writeFileSync(archive + ".tmp", html, { flag: "wx" })
renameSync(archive + ".tmp", archive)
const size = (Buffer.byteLength(html) / 1024 / 1024).toFixed(1)
console.log(`✓ ${path.relative(path.resolve(root, ".."), target)} (${size} MB)`)
