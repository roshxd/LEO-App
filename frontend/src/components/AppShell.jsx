import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import Icon from './Icons.jsx';
import { LeoLogo } from './Lion.jsx';
import { useApp } from '../lib/context.jsx';
import { store } from '../lib/store.js';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: 'home' },
  { to: '/children', label: 'Children', icon: 'users' },
  { to: '/assessments', label: 'Assessments', icon: 'clipboard' },
  { to: '/practice', label: 'Practice', icon: 'gamepad' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
];

function NavItem({ to, label, icon, onClick }) {
  return (
    <NavLink
      to={to}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl px-3 h-10 text-[14.5px] font-bold transition ${
          isActive ? 'bg-teal-50 text-teal-700' : 'text-ink-soft hover:bg-canvas hover:text-navy'
        }`}
    >
      <Icon name={icon} size={18} />
      {label}
    </NavLink>
  );
}

export default function AppShell() {
  const { user } = useApp();
  const navigate = useNavigate();
  const [menu, setMenu] = useState(false);
  const initial = (user?.name || 'P').trim()[0].toUpperCase();

  return (
    <div className="min-h-full lg:flex">
      {/* Sidebar (desktop) */}
      <aside className="no-print hidden lg:flex w-[232px] shrink-0 flex-col border-r border-line bg-white px-4 py-5 sticky top-0 h-screen">
        <LeoLogo className="px-2 mb-7" />
        <nav className="flex flex-col gap-1">{NAV.map((n) => <NavItem key={n.to} {...n} />)}</nav>
        <div className="mt-auto relative">
          <button onClick={() => setMenu((m) => !m)} className="w-full flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-canvas text-left">
            <span className="grid place-items-center w-9 h-9 rounded-full bg-navy text-white font-extrabold text-sm">{initial}</span>
            <span className="min-w-0">
              <span className="block text-[14px] font-extrabold text-navy truncate">{user?.name}</span>
              <span className="block text-[12px] text-ink-faint">Parent account</span>
            </span>
          </button>
          {menu && (
            <div className="absolute bottom-14 left-0 right-0 card p-1.5 animate-pop">
              <div className="px-3 py-2 text-[12px] text-ink-faint truncate">{user?.email}</div>
              <button
                onClick={async () => { await store.signOut(); navigate('/signin'); }}
                className="w-full flex items-center gap-2 rounded-lg px-3 h-9 text-[14px] font-bold text-coral hover:bg-coral-50"
              >
                <Icon name="logout" size={17} /> Sign out
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Top bar (mobile) */}
      <header className="no-print lg:hidden sticky top-0 z-20 flex items-center justify-between bg-white/95 backdrop-blur border-b border-line px-4 h-14">
        <LeoLogo size={26} />
        <button
          onClick={async () => { await store.signOut(); navigate('/signin'); }}
          className="flex items-center gap-2 text-[13px] font-bold text-ink-soft"
          aria-label="Sign out"
        >
          <span className="grid place-items-center w-8 h-8 rounded-full bg-navy text-white font-extrabold text-xs">{initial}</span>
          <Icon name="logout" size={17} />
        </button>
      </header>

      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-5 lg:py-7 pb-24 lg:pb-8">
        <Outlet />
      </main>

      {/* Bottom nav (mobile) */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-20 grid grid-cols-5 bg-white border-t border-line h-16">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to}
            className={({ isActive }) => `flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${isActive ? 'text-teal-700' : 'text-ink-faint'}`}>
            <Icon name={n.icon} size={20} />
            {n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export function PageHeader({ title, subtitle, avatar, actions }) {
  return (
    <div className="flex flex-wrap items-center gap-4 justify-between mb-5">
      <div className="flex items-center gap-3.5 min-w-0">
        {avatar}
        <div className="min-w-0">
          <h1 className="text-[22px] sm:text-[24px] font-extrabold leading-tight">{title}</h1>
          {subtitle && <p className="text-[14px] text-ink-soft mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2 no-print">{actions}</div>}
    </div>
  );
}

export function Avatar({ child, size = 44 }) {
  return (
    <span className="grid place-items-center rounded-full text-white font-extrabold shrink-0"
      style={{ width: size, height: size, background: child?.color || '#1F8A7A', fontSize: size * 0.42 }}>
      {(child?.name || '?')[0].toUpperCase()}
    </span>
  );
}
