export type ProjectStatus = 'Zakończona' | 'W toku' | 'Do analizy'

export interface Project {
  id: string
  name: string
  module: string
  fileName: string
  status: ProjectStatus
  updated: string
}
