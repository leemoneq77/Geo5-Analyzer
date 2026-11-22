import { FileCheck2, FileText, FolderOpen, Plus, Timer } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '../components/PageHeader'
import { projects } from '../lib/projects'

const metrics = [
  { label: 'Wszystkie projekty', value: projects.length, icon: FolderOpen },
  { label: 'Zakończone analizy', value: projects.filter(project => project.status === 'Zakończona').length, icon: FileCheck2 },
  { label: 'Analizy w toku', value: projects.filter(project => project.status === 'W toku').length, icon: Timer },
]

const statusClasses = {
  Zakończona: 'bg-emerald-50 text-emerald-800',
  'W toku': 'bg-blue-50 text-blue-800',
  'Do analizy': 'bg-slate-100 text-slate-700',
}

export function Dashboard() {
  return (
    <>
      <PageHeader title="Dashboard" description="Zarządzaj projektami geotechnicznymi i raportami GEO5."
        action={<Link className="button" to="/import"><Plus size={18} aria-hidden /> Importuj PDF</Link>} />
      <div className="mb-9 grid gap-4 sm:grid-cols-3">
        {metrics.map(({ label, value, icon: Icon }) => (
          <div key={label} className="panel flex items-center gap-4 p-5">
            <span className="icon-tile"><Icon size={22} aria-hidden /></span>
            <div><p className="text-sm text-slate-600">{label}</p><p className="mt-1 text-2xl font-bold tabular-nums">{value}</p></div>
          </div>
        ))}
      </div>
      <section aria-labelledby="project-list" className="panel">
        <div className="border-b border-slate-200 px-5 py-5 sm:px-6">
          <h2 id="project-list" className="text-xl font-semibold">Projekty</h2>
          <p className="mt-1 text-sm text-slate-600">Wybierz projekt, aby zobaczyć jego raport i stan analizy.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-slate-50 text-slate-600"><tr>{['Projekt', 'Moduł GEO5', 'Stan analizy', 'Ostatnia aktywność'].map(label =>
              <th key={label} scope="col" className="px-5 py-4 font-medium">{label}</th>
            )}</tr></thead>
            <tbody className="divide-y divide-slate-200">
              {projects.map(project => (
                <tr key={project.id} className="hover:bg-slate-50">
                  <th scope="row" className="px-5 py-5"><Link to={`/analiza/${project.id}`} className="inline-flex items-center gap-2 font-semibold hover:text-blue-700"><FileText size={18} className="text-blue-700" aria-hidden />{project.name}</Link></th>
                  <td className="px-5 py-5 text-slate-600">{project.module}</td>
                  <td className="px-5 py-5"><span className={`rounded-full px-3 py-1 font-medium ${statusClasses[project.status]}`}>{project.status}</span></td>
                  <td className="px-5 py-5 tabular-nums text-slate-600">{project.updated}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
