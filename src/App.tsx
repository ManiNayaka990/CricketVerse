import { Link, Route, Routes } from 'react-router-dom';
import { isConfigured } from './lib/supabase';
import { AppLayout } from './components/layout/AppLayout';
import { ProtectedRoute, RequireAdmin } from './components/layout/Guards';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Players from './pages/Players';
import PlayerDetails from './pages/PlayerDetails';
import Teams from './pages/Teams';
import TeamDetails from './pages/TeamDetails';
import Matches from './pages/Matches';
import MatchDetails from './pages/MatchDetails';
import LiveCentre from './pages/LiveCentre';
import Tournaments from './pages/Tournaments';
import TournamentDetails from './pages/TournamentDetails';
import Venues from './pages/Venues';
import VenueDetails from './pages/VenueDetails';
import CommunityAuction from './pages/CommunityAuction';
import CampaignDetails from './pages/CampaignDetails';
import Analytics from './pages/Analytics';
import AdminConsole from './pages/AdminConsole';
import Profile from './pages/Profile';

function NotFound() {
  return <div className="p-10 text-center"><h1 className="text-2xl font-semibold text-white">Page not found</h1>
    <Link to="/" className="btn-primary mt-4 inline-flex">Back to dashboard</Link></div>;
}

export default function App() {
  if (!isConfigured) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="card max-w-lg space-y-2">
          <h1 className="text-xl font-semibold text-white">Supabase is not configured</h1>
          <p className="text-sm text-slate-300">Copy <code>.env.example</code> to <code>.env</code>, set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>, then restart <code>npm run dev</code>. See README.md for the full setup.</p>
        </div>
      </div>
    );
  }
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
        <Route index element={<Dashboard />} />
        <Route path="players" element={<Players />} />
        <Route path="players/:id" element={<PlayerDetails />} />
        <Route path="teams" element={<Teams />} />
        <Route path="teams/:id" element={<TeamDetails />} />
        <Route path="matches" element={<Matches />} />
        <Route path="matches/:id" element={<MatchDetails />} />
        <Route path="live" element={<LiveCentre />} />
        <Route path="tournaments" element={<Tournaments />} />
        <Route path="tournaments/:id" element={<TournamentDetails />} />
        <Route path="venues" element={<Venues />} />
        <Route path="venues/:id" element={<VenueDetails />} />
        <Route path="community" element={<CommunityAuction />} />
        <Route path="community/:id" element={<CampaignDetails />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="admin" element={<RequireAdmin><AdminConsole /></RequireAdmin>} />
        <Route path="profile" element={<Profile />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
