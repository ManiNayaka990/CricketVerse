import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { LoadingBlock } from '../common/ui';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="flex min-h-screen items-center justify-center"><LoadingBlock text="Loading CricketVerse..." /></div>;
  if (!session) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  return <>{children}</>;
}

/** UI guard only. The database independently enforces administrator permissions with RLS. */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { isAdmin, profile } = useAuth();
  if (!profile) return <LoadingBlock />;
  if (!isAdmin) return <Navigate to="/" replace />;
  return <>{children}</>;
}
