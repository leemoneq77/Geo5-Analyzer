/** Przechowuje oryginalne pliki PDF w IndexedDB, żeby można było pokazać stronę źródłową liczby (M3B). */
const DB = "geo5a-pdf"
const STORE = "files"

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function savePdf(id: string, data: ArrayBuffer) {
  try {
    const db = await open()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite")
      tx.objectStore(STORE).put(data, id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    }).finally(() => db.close())
    return true
  } catch {
    return false
  }
}

export async function loadPdf(id: string): Promise<ArrayBuffer | null> {
  try {
    const db = await open()
    return await new Promise((resolve, reject) => {
      const req = db.transaction(STORE).objectStore(STORE).get(id)
      req.onsuccess = () => resolve((req.result as ArrayBuffer) ?? null)
      req.onerror = () => reject(req.error)
    })
  } catch {
    return null
  }
}

export async function deletePdf(id: string) {
  try {
    const db = await open()
    db.transaction(STORE, "readwrite").objectStore(STORE).delete(id)
  } catch {
    /* pomijamy */
  }
}

export async function clearPdfs() {
  try {
    const db = await open()
    db.transaction(STORE, "readwrite").objectStore(STORE).clear()
  } catch {
    /* pomijamy */
  }
}
