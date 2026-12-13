import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import LoadingScreen from '../components/LoadingScreen';
import { homePath } from './redirect';

/**
 * Layout route that only renders its children for a signed-in user (and, with
 * `role`, only for that role). Visitors go to /login and come back afterwards;
 * someone with another role goes to their own home page.
 */
export default function ProtectedRoute({ role }) {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <LoadingScreen message="Loading your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (role && user.role !== role) return <Navigate to={homePath(user)} replace />;
  return <Outlet />;
}
