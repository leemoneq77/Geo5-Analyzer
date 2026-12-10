import { AnimatePresence, motion } from "motion/react"
import { CircleAlert, FolderOpen, LoaderCircle, Plus, X } from "lucide-react"
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { EASE_OUT } from "@/components/common/motion"
import { cn } from "@/lib/utils"
import { backend, isDesktop, MOD_KEY, type ProjectMeta } from "@/platform"
import { cleanAuthors } from "@/platform/project"

export interface ProjectValues { name: string; description: string; authors: string[]; folder?: string }

const NAME_MAX = 80
const DESCRIPTION_MAX = 400

/** Autorzy jako znaczniki: Enter albo przecinek dodaje osobę, Backspace w pustym polu usuwa ostatnią. */
function AuthorsField({ id, value, onChange, draft, onDraft }: { id: string; value: string[]; onChange: (v: string[]) => void; draft: string; onDraft: (v: string) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const commit = () => {
    if (!draft.trim()) return
    onChange(cleanAuthors([...value, ...draft.split(",")]))
    onDraft("")
  }
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); commit() }
    else if (e.key === "Backspace" && !draft && value.length) onChange(value.slice(0, -1))
  }
  return (
    <div onClick={() => input.current?.focus()}
      className="flex min-h-10 w-full cursor-text flex-wrap items-center gap-1.5 rounded-md border border-input bg-transparent px-2 py-1.5 shadow-xs transition-[color,box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 dark:bg-input/30">
      <AnimatePresence initial={false}>
        {value.map(author => (
          <motion.span key={author} layout initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }} transition={{ duration: 0.18 }}
            className="inline-flex h-7 items-center gap-1 rounded-md bg-secondary pr-1 pl-2.5 text-sm font-medium text-secondary-foreground">
            {author}
            <button type="button" aria-label={`Usuń: ${author}`} onClick={e => { e.stopPropagation(); onChange(value.filter(a => a !== author)) }}
              className="grid size-5 place-items-center rounded text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"><X className="size-3" /></button>
          </motion.span>
        ))}
      </AnimatePresence>
      <input ref={input} id={id} value={draft} onChange={e => onDraft(e.target.value)} onKeyDown={onKey} onBlur={commit}
        placeholder={value.length ? "Dodaj kolejną osobę…" : "Imię i nazwisko, Enter dodaje"}
        className="h-7 min-w-[160px] flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground" />
    </div>
  )
}

/** Okno tworzenia projektu i edycji jego nazwy, opisu i autorów. */
export function ProjectDialog({ open, onOpenChange, initial, onSubmit }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Edycja istniejącego projektu; bez tego — nowy projekt. */
  initial?: ProjectMeta
  onSubmit: (values: ProjectValues) => Promise<void>
}) {
  const ids = useId()
  const editing = !!initial
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [authors, setAuthors] = useState<string[]>([])
  const [draft, setDraft] = useState("")
  const [folder, setFolder] = useState("")
  const [exists, setExists] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const chooseFolder = isDesktop && !editing

  useEffect(() => {
    if (!open) return
    setName(initial?.name ?? "")
    setDescription(initial?.description ?? "")
    setAuthors(initial?.authors ?? [])
    setDraft("")
    setError(null)
    setBusy(false)
    if (chooseFolder) void backend().defaultFolder?.().then(setFolder)
  }, [open, initial, chooseFolder])

  const path = chooseFolder && folder && name.trim() ? backend().pathFor?.(folder, name) ?? "" : ""
  useEffect(() => {
    if (!path) { setExists(false); return }
    const timer = setTimeout(() => void backend().exists?.(path).then(setExists), 180)
    return () => clearTimeout(timer)
  }, [path])

  const valid = name.trim().length > 0 && !exists
  const submit = async () => {
    if (!valid || busy) return
    setBusy(true)
    setError(null)
    try {
      await onSubmit({ name: name.trim(), description: description.trim(), authors: cleanAuthors([...authors, ...draft.split(",")]), folder: chooseFolder ? folder : undefined })
      onOpenChange(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const pickFolder = async () => {
    const next = await backend().pickFolder?.(folder).catch(() => null)
    if (next) setFolder(next)
  }

  return (
    <Dialog open={open} onOpenChange={next => { if (!busy) onOpenChange(next) }}>
      <DialogContent className="gap-0 p-0 sm:max-w-[560px]" onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void submit() } }}>
        <DialogHeader className="px-7 pt-7 pb-5">
          <DialogTitle className="text-xl tracking-tight">{editing ? "Edytuj projekt" : "Nowy projekt"}</DialogTitle>
          <DialogDescription>
            {editing ? "Nazwa, opis i autorzy są widoczne na ekranie głównym i w pliku projektu."
              : "Projekt zbiera raporty GEO5 jednej ściany: kolejne warianty, ocenę i historię zmian."}
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-5 px-7 pb-6" onSubmit={e => { e.preventDefault(); void submit() }}>
          <div className="space-y-2">
            <Label htmlFor={`${ids}-name`}>Nazwa projektu</Label>
            <Input id={`${ids}-name`} autoFocus value={name} maxLength={NAME_MAX} onChange={e => setName(e.target.value)}
              placeholder="np. Ściana oporowa — wariant z zębem" className="h-10" aria-invalid={exists || undefined} />
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <Label htmlFor={`${ids}-description`}>Opis <span className="font-normal text-muted-foreground">(opcjonalnie)</span></Label>
              <span className={cn("text-xs tabular-nums text-muted-foreground transition-opacity", description.length < DESCRIPTION_MAX * 0.7 && "opacity-0")}>{description.length}/{DESCRIPTION_MAX}</span>
            </div>
            <Textarea id={`${ids}-description`} value={description} maxLength={DESCRIPTION_MAX} onChange={e => setDescription(e.target.value)} rows={3}
              placeholder="Czego dotyczy projekt: obiekt, wysokość ściany, założenia, grupa…" className="min-h-[88px] resize-none" />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`${ids}-authors`}>Autorzy <span className="font-normal text-muted-foreground">(opcjonalnie)</span></Label>
            <AuthorsField id={`${ids}-authors`} value={authors} onChange={setAuthors} draft={draft} onDraft={setDraft} />
          </div>

          {chooseFolder && (
            <div className="space-y-2">
              <Label>Miejsce zapisu</Label>
              <button type="button" onClick={() => void pickFolder()} title={folder}
                className="group flex w-full items-center gap-3 rounded-md border border-input px-3 py-2.5 text-left shadow-xs transition-colors hover:bg-accent/60 dark:bg-input/30">
                <FolderOpen className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{folder || "…"}</span>
                  <span className="block truncate text-xs text-muted-foreground">{path ? path.split(/[\\/]/).pop() : "Plik projektu .g5a"}</span>
                </span>
                <span className="text-xs font-semibold text-primary">Zmień</span>
              </button>
            </div>
          )}

          <AnimatePresence initial={false}>
            {(exists || error) && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25, ease: EASE_OUT }} className="overflow-hidden">
                <p role="alert" className="flex items-start gap-2 rounded-md bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
                  <CircleAlert className="mt-0.5 size-4 shrink-0" />
                  {error ?? "W tym folderze jest już projekt o tej nazwie. Zmień nazwę albo folder."}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
          <button type="submit" hidden />
        </form>

        <DialogFooter className="items-center border-t bg-muted/40 px-7 py-4 sm:justify-between">
          <span className="hidden text-xs text-muted-foreground sm:block">{MOD_KEY} + Enter — {editing ? "zapisz" : "utwórz"}</span>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Anuluj</Button>
            <Button onClick={() => void submit()} disabled={!valid || busy} className="min-w-[140px]">
              {busy ? <LoaderCircle className="animate-spin" /> : !editing && <Plus />}
              {editing ? "Zapisz zmiany" : "Utwórz projekt"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
