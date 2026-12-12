import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import LoadingScreen from '../components/LoadingScreen';

/**
 * Layout route that only renders its children for a signed-in user (and, with
 * `role`, only for that role). Visitors go to /login and come back afterwards.
 */
export default function ProtectedRoute({ role }) {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <LoadingScreen message="Loading your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (role && user.role !== role) return <Navigate to="/events" replace />;
  return <Outlet />;
}
