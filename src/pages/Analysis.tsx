import { FileText, Sparkles } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { PageHeader } from '../components/PageHeader'
import { projects } from '../lib/projects'

const parameters = [
  { label: 'Stateczność globalna', value: '1,42', source: 'FS · str. 8' },
  { label: 'Kąt tarcia φ′', value: '32°', source: 'Nasyp · str. 3' },
  { label: 'Spójność c′', value: '18 kPa', source: 'Glina · str. 3' },
  { label: 'Ciężar objętościowy γ', value: '19 kN/m³', source: 'Nasyp · str. 3' },
]

export function Analysis() {
  const { projectId = projects[0].id } = useParams()
  const project = projects.find(item => item.id === projectId)
  if (!project) {
    return <PageHeader title="Nie znaleziono projektu" description="Wybierz projekt z listy." action={<Link className="button" to="/">Wróć do projektów</Link>} />
  }

  return (
    <>
      <PageHeader title="Analiza GEO5" description={project.name} action={<Link className="button" to="/asystent"><Sparkles size={18} aria-hidden /> Otwórz asystenta</Link>} />
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="panel p-6">
          <h2 className="text-xl font-semibold">Podgląd raportu</h2>
          <div className="mt-4 grid min-h-56 place-content-center justify-items-center gap-3 rounded-xl bg-background p-5 text-center">
            <span className="icon-tile"><FileText size={24} aria-hidden /></span>
            <p className="font-medium">{project.fileName}</p>
            <p className="text-sm text-muted">Raport przykładowy · podgląd PDF niedostępny</p>
          </div>
        </section>
        <section className="panel p-6">
          <h2 className="text-xl font-semibold">Wyniki analizy AI</h2>
          {project.id === 'w2' ? <>
            <p className="mt-4 rounded-lg bg-background p-4 text-sm text-foreground">Dane przykładowe. Współczynnik stateczności 1,42 przekracza próg 1,30 przyjęty w raporcie.</p>
            <dl className="mt-4 grid gap-3 sm:grid-cols-2">
              {parameters.map(({ label, value, source }) => <div key={label} className="rounded-lg border border-border p-3">
                <dt className="text-sm text-muted">{label}</dt><dd className="mt-1 text-xl font-bold">{value}</dd><dd className="mt-1 text-xs text-muted">{source}</dd>
              </div>)}
            </dl>
            <h3 className="mt-5 font-semibold">Sugestie optymalizacji</h3>
            <p className="mt-1 text-sm text-muted">Porównaj wariant z drenażem i sprawdź wrażliwość wyniku na zmianę kąta tarcia.</p>
          </> : <p className="mt-4 text-muted">Stan analizy: {project.status}. Wyniki nie są jeszcze dostępne.</p>}
        </section>
      </div>
    </>
  )
}
