import { Settings2 } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'

export function Settings() {
  return (
    <>
      <PageHeader title="Ustawienia API" description="Informacje o konfiguracji usług AI." />
      <section className="panel max-w-3xl p-6" aria-labelledby="api-connection">
        <div className="flex items-center gap-3">
          <span className="icon-tile"><Settings2 size={22} aria-hidden /></span>
          <h2 id="api-connection" className="text-xl font-semibold">Połączenie z usługą AI</h2>
        </div>
        <dl className="mt-5 divide-y divide-slate-200">
          <div className="flex justify-between gap-4 py-3"><dt>Tryb pracy</dt><dd className="font-medium text-slate-600">Demonstracyjny</dd></div>
          <div className="flex justify-between gap-4 py-3"><dt>Połączenie API</dt><dd className="font-medium text-slate-600">Nieskonfigurowane</dd></div>
        </dl>
      </section>
    </>
  )
}
