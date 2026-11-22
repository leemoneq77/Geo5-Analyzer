import { FileText, FileUp, X } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'
import { usePdfSelection } from '../hooks/usePdfSelection'

export function ImportPdf() {
  const { file, error, select, clear } = usePdfSelection()
  return (
    <>
      <PageHeader title="Import PDF" description="Wybierz raport wyeksportowany z GEO5. Plik pozostaje na tym urządzeniu." />
      <section className="panel max-w-3xl p-5 sm:p-8" aria-labelledby="import-label">
        <h2 id="import-label" className="text-lg font-semibold">Raport źródłowy</h2>
        <div className="mt-4 grid justify-items-center gap-3 rounded-xl border border-dashed border-blue-300 bg-blue-50/65 px-5 py-10 text-center">
          <span className="icon-tile"><FileUp size={23} aria-hidden /></span>
          <label htmlFor="pdf-file" className="font-semibold">Wybierz plik PDF</label>
          <input id="pdf-file" type="file" accept=".pdf,application/pdf" aria-describedby={error ? 'pdf-error' : undefined} className="w-full max-w-xs rounded-lg text-sm text-slate-600 file:mr-3 file:cursor-pointer file:rounded-lg file:bg-blue-700 file:px-4 file:py-2 file:font-medium file:text-white" onChange={event => {
            const selected = event.currentTarget.files?.[0]
            if (selected) select(selected)
            event.currentTarget.value = ''
          }} />
        </div>
        {error && <p id="pdf-error" role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
        {file && <div className="mt-4 flex items-center gap-3 rounded-lg border border-slate-200 p-3">
          <FileText className="shrink-0 text-blue-700" size={20} aria-hidden />
          <p role="status" className="min-w-0 flex-1 wrap-anywhere text-sm"><strong>{file.name}</strong><span className="ml-2 text-slate-600">· {(file.size / 1024).toLocaleString('pl-PL', { maximumFractionDigits: 1 })} KB</span></p>
          <button type="button" onClick={clear} className="rounded-lg p-2 hover:bg-slate-100" aria-label="Usuń wybrany plik"><X size={18} aria-hidden /></button>
        </div>}
      </section>
    </>
  )
}
