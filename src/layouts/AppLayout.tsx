import { BarChart3, FileUp, LayoutDashboard, Layers3, MessageSquare, Settings2 } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'

const navigation = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/import', label: 'Import PDF', icon: FileUp },
  { to: '/analiza', label: 'Analiza GEO5', icon: BarChart3 },
  { to: '/asystent', label: 'Asystent AI', icon: MessageSquare },
  { to: '/ustawienia', label: 'Ustawienia API', icon: Settings2 },
]

export function AppLayout() {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[232px_minmax(0,1fr)]">
      <aside className="flex flex-col bg-[#10213b] px-4 py-5 text-white md:sticky md:top-0 md:h-dvh md:py-7">
        <NavLink to="/" className="mb-6 flex items-center gap-3 px-2 md:mb-10">
          <span className="grid size-10 place-items-center rounded-xl bg-blue-600"><Layers3 size={22} aria-hidden /></span>
          <span className="leading-tight"><strong className="block text-lg">GEO5</strong><span className="text-sm text-blue-200">AI Assistant</span></span>
        </NavLink>
        <nav aria-label="Nawigacja główna" className="flex gap-1 overflow-x-auto md:flex-col">
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) =>
              `flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${isActive ? 'bg-[#243f68] text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`
            }>
              <Icon size={18} aria-hidden />{label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto hidden border-t border-white/15 px-2 pt-5 text-sm text-slate-300 md:block">Tryb demonstracyjny</div>
      </aside>
      <main className="mx-auto w-full max-w-[1440px] min-w-0 px-5 py-8 sm:px-8 md:py-11 lg:px-12">
        <Outlet />
      </main>
    </div>
  )
}
