import { ChevronsUpDown, Download, FolderOpen, FolderSearch, LayoutGrid, Pencil, Plus } from "lucide-react"
import { useState } from "react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar"
import { AppLogo } from "@/components/common/AppLogo"
import { createProject, pickProject } from "@/features/home/actions"
import { variantsLabel } from "@/features/home/format"
import { ProjectDialog } from "@/features/home/ProjectDialog"
import { backend, FILE_MANAGER, MOD_KEY } from "@/platform"
import { closeProject, flushSave, getState, toast, updateProject, useProject, useRuns } from "@/state/store"

/** Nagłówek paska bocznego: otwarty projekt i działania na nim (edycja, plik, powrót do listy). */
export function ProjectSwitcher() {
  const project = useProject()
  const runs = useRuns()
  const { isMobile } = useSidebar()
  const [editing, setEditing] = useState(false)
  const [creating, setCreating] = useState(false)
  if (!project) return null
  const api = backend()
  const ref = getState().projectRef

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton size="lg" className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground">
                <AppLogo className="size-8" />
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-semibold">{project.name}</span>
                  <span className="truncate text-xs text-muted-foreground">{variantsLabel(runs.length)}</span>
                </div>
                <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-(--radix-dropdown-menu-trigger-width) min-w-64 rounded-lg" side={isMobile ? "bottom" : "right"} align="start" sideOffset={6}>
              <DropdownMenuLabel className="space-y-0.5 py-2">
                <span className="block truncate text-sm font-semibold">{project.name}</span>
                {project.description && <span className="line-clamp-2 block text-xs font-normal text-muted-foreground">{project.description}</span>}
                {project.authors.length > 0 && <span className="block truncate text-xs font-normal text-muted-foreground">{project.authors.join(", ")}</span>}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onSelect={() => setEditing(true)}><Pencil />Edytuj projekt…</DropdownMenuItem>
                {api.reveal && ref && <DropdownMenuItem onSelect={() => void flushSave().then(() => api.reveal!(ref))}><FolderSearch />Pokaż w {FILE_MANAGER}</DropdownMenuItem>}
                {api.exportFile && ref && <DropdownMenuItem onSelect={() => void flushSave().then(() => api.exportFile!(ref))}><Download />Pobierz plik .g5a</DropdownMenuItem>}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onSelect={() => setCreating(true)}><Plus />Nowy projekt…</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void pickProject()}><FolderOpen />{api.kind === "desktop" ? "Otwórz projekt…" : "Importuj plik .g5a…"}</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void closeProject()}><LayoutGrid />Wszystkie projekty<span className="ml-auto text-xs tracking-widest text-muted-foreground">{MOD_KEY}⇧W</span></DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <ProjectDialog open={editing} onOpenChange={setEditing} initial={project}
        onSubmit={async values => {
          updateProject({ name: values.name, description: values.description, authors: values.authors })
          await flushSave()
          toast("Zapisano zmiany projektu", { tone: "success" })
        }} />
      <ProjectDialog open={creating} onOpenChange={setCreating} onSubmit={createProject} />
    </>
  )
}
