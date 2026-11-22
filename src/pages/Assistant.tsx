import { useState, type FormEvent } from 'react'
import { Send, Sparkles } from 'lucide-react'
import { PageHeader } from '../components/PageHeader'

export function Assistant() {
  const [question, setQuestion] = useState('')
  const [questions, setQuestions] = useState<string[]>([])

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const submitted = question.trim()
    if (!submitted) return
    setQuestions(history => [...history, submitted])
    setQuestion('')
  }

  return (
    <>
      <PageHeader title="Asystent AI" description="Przetestuj interfejs rozmowy o przykładowym raporcie." />
      <section className="panel max-w-3xl p-5 sm:p-7" aria-label="Rozmowa demonstracyjna">
        <div className="flex items-center gap-3 border-b border-slate-200 pb-4">
          <span className="icon-tile"><Sparkles size={20} aria-hidden /></span>
          <h2 className="font-semibold">Rozmowa demonstracyjna</h2>
        </div>
        <div role="log" aria-label="Wiadomości" className="my-5 flex max-h-80 flex-col gap-3 overflow-y-auto">
          <p className="self-start rounded-xl bg-slate-100 px-4 py-3">Zapytaj o wyniki lub założenia obliczeń w raporcie GEO5.</p>
          {questions.map((message, index) => (
            <div key={index} className="grid gap-3">
              <p className="max-w-[85%] justify-self-end rounded-xl bg-blue-700 px-4 py-3 wrap-anywhere text-white">{message}</p>
              <p className="max-w-[90%] justify-self-start rounded-xl bg-slate-100 px-4 py-3">Przykład odpowiedzi: w raporcie W2 na stronie 8 podano FS = 1,42 przy progu 1,30.</p>
            </div>
          ))}
        </div>
        <form onSubmit={send} className="flex flex-wrap gap-2">
          <label htmlFor="question" className="sr-only">Pytanie do asystenta</label>
          <input id="question" value={question} onChange={event => setQuestion(event.target.value)} placeholder="Napisz pytanie dotyczące raportu…" className="flex-1 basis-52 rounded-lg border border-slate-300 px-3 py-2" />
          <button className="button" type="submit" disabled={!question.trim()}><Send size={16} aria-hidden /> Wyślij</button>
        </form>
      </section>
    </>
  )
}
