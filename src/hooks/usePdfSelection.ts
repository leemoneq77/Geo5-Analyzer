import { useState } from 'react'

export function usePdfSelection() {
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')

  function select(candidate: File) {
    if (!candidate.size || (candidate.type !== 'application/pdf' && !/\.pdf$/i.test(candidate.name))) {
      setFile(null)
      setError('Wybierz poprawny, niepusty plik PDF.')
      return
    }
    setFile(candidate)
    setError('')
  }

  function clear() {
    setFile(null)
    setError('')
  }

  return { file, error, select, clear }
}
