import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { readFileSync } from "node:fs"
import { defineConfig } from "vite"

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string }

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  // Tauri (port 1420 w src-tauri/tauri.conf.json): bez czyszczenia terminala — widać logi Rusta.
  clearScreen: false,
  resolve: { alias: { "@": `${import.meta.dirname}/src` } },
  build: { chunkSizeWarningLimit: 2000 },
})
