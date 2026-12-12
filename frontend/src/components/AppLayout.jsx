import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import Button from './Button';
import LoadingScreen from './LoadingScreen';
import Logo from './Logo';

const linkClass = ({ isActive }) =>
  `flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold transition ${
    isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;

/** Signed-in shell: sticky header with navigation (a menu on small screens) and the page below. */
export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  // Normally behind ProtectedRoute; this covers the moment while a session restores or ends.
  if (!user) return <LoadingScreen />;

  async function handleSignOut() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="relative mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Logo />

          <button
            type="button"
            aria-label="Menu"
            aria-expanded={menuOpen}
            aria-controls="main-menu"
            onClick={() => setMenuOpen((open) => !open)}
            className="inline-flex size-11 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 md:hidden"
          >
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              {menuOpen ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>

          <div
            id="main-menu"
            className={`${menuOpen ? 'flex' : 'hidden'} absolute inset-x-0 top-16 flex-col gap-4 border-b border-slate-200 bg-white p-4 shadow-lg md:static md:flex md:flex-1 md:flex-row md:items-center md:justify-between md:border-0 md:p-0 md:shadow-none`}
          >
            <nav aria-label="Main" className="flex flex-col gap-1 md:ml-6 md:flex-row">
              <NavLink to="/events" className={linkClass} onClick={closeMenu}>
                Events
              </NavLink>
              <NavLink to="/bookings" className={linkClass} onClick={closeMenu}>
                My bookings
              </NavLink>
              {user.role === 'admin' && (
                <NavLink to="/admin" className={linkClass} onClick={closeMenu}>
                  Admin
                </NavLink>
              )}
            </nav>

            <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4 md:border-0 md:pt-0">
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex size-9 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700"
                  aria-hidden="true"
                >
                  {user.name.charAt(0).toUpperCase()}
                </span>
                <span className="max-w-40 truncate text-sm font-medium text-slate-700">{user.name}</span>
              </div>
              <Button variant="secondary" onClick={handleSignOut}>
                Sign out
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-sm text-slate-500">
        Seatwise · Book seats for the events you love
      </footer>
    </div>
  );
}
