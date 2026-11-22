import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes } from 'react-router'
import { AppLayout } from './layouts/AppLayout'
import { Dashboard } from './pages/Dashboard'
import { ImportPdf } from './pages/ImportPdf'
import { Analysis } from './pages/Analysis'
import { Assistant } from './pages/Assistant'
import { Settings } from './pages/Settings'
import './styles/app.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="import" element={<ImportPdf />} />
          <Route path="analiza" element={<Analysis />} />
          <Route path="analiza/:projectId" element={<Analysis />} />
          <Route path="asystent" element={<Assistant />} />
          <Route path="ustawienia" element={<Settings />} />
          <Route path="*" element={<Navigate replace to="/" />} />
        </Route>
      </Routes>
    </HashRouter>
  </StrictMode>,
)
