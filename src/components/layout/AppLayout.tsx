import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BarChart3, CalendarDays, Gavel, LayoutDashboard, LogOut, MapPin, Menu, Radio, ShieldCheck, Trophy, UserCircle, Users, Shield, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Badge } from '../common/ui';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/players', label: 'Players', icon: Users },
  { to: '/teams', label: 'Teams', icon: Shield },
  { to: '/matches', label: 'Matches', icon: CalendarDays },
  { to: '/live', label: 'Live Centre', icon: Radio },
  { to: '/tournaments', label: 'Tournaments', icon: Trophy },
  { to: '/venues', label: 'Venues', icon: MapPin },
  { to: '/community', label: 'Community Auction', icon: Gavel },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
];

export function AppLayout() {
  const { profile, user, isAdmin, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const link = (to: string, label: string, Icon: typeof Users, end?: boolean) => (
    <NavLink key={to} to={to} end={end} onClick={() => setOpen(false)}
      className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-emerald-600/20 text-emerald-300 ring-1 ring-emerald-600/40' : 'text-slate-300 hover:bg-navy-800'}`}>
      <Icon className="h-4 w-4" />{label}
    </NavLink>
  );

  const handleLogout = async () => { await signOut(); navigate('/login', { replace: true }); };

  const sidebar = (
    <nav className="flex h-full flex-col gap-1 p-3" aria-label="Main navigation">
      <div className="mb-4 flex items-center gap-2 px-2 pt-1">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold text-white">CV</div>
        <span className="text-lg font-semibold tracking-tight text-white">CricketVerse</span>
      </div>
      {NAV.map((n) => link(n.to, n.label, n.icon, n.end))}
      {isAdmin && link('/admin', 'Admin Console', ShieldCheck)}
      <div className="mt-auto space-y-1 border-t border-navy-700 pt-3">
        {link('/profile', 'Profile', UserCircle)}
        <button onClick={handleLogout} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-navy-800">
          <LogOut className="h-4 w-4" />Logout
        </button>
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-full">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-navy-700 bg-navy-900 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 border-r border-navy-700 bg-navy-900">
            <button className="absolute right-2 top-2 rounded p-1 text-slate-400" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
            {sidebar}
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-navy-700 bg-navy-950/90 px-4 py-3 backdrop-blur">
          <button className="rounded p-1 text-slate-300 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-6 w-6" /></button>
          <div className="hidden text-sm text-slate-400 lg:block">Cricket statistics, scoring and community analytics</div>
          <div className="flex items-center gap-3">
            {profile && <Badge text={profile.role} />}
            <div className="text-right leading-tight"><p className="text-sm font-medium text-white">{profile?.full_name ?? '...'}</p><p className="hidden text-xs text-slate-500 sm:block">{user?.email}</p></div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
