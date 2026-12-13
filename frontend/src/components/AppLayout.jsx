import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { APP_NAME, APP_TAGLINE } from '../brand';
import { homePath } from '../routes/redirect';
import { useToast } from '../toast/ToastContext';
import LoadingScreen from './LoadingScreen';
import Logo from './Logo';
import UserMenu from './UserMenu';

const linkClass = ({ isActive }) =>
  `flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold transition ${
    isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;

/**
 * Attendees browse and book; admins run events and never book, so they get the
 * console only. "Manage events" stays highlighted on an event's own page too,
 * but not on All bookings, which also lives under /admin.
 */
function navLinks(user) {
  if (user.role === 'admin') {
    return [
      { to: '/admin', label: 'Manage events', end: true, alsoCurrent: '/admin/events/' },
      { to: '/admin/bookings', label: 'All bookings' },
    ];
  }
  return [
    { to: '/events', label: 'Events' },
    { to: '/bookings', label: 'My bookings' },
  ];
}

/**
 * Signed-in shell: sticky header with navigation (a menu on small screens), the
 * account menu on the right, and the page below.
 */
export default function AppLayout() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  // Normally behind ProtectedRoute; this covers the moment while a session restores or ends.
  if (!user) return <LoadingScreen />;

  async function handleSignOut() {
    await logout();
    toast.success('You have been signed out');
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="relative mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
          <Logo to={homePath(user)} />

          <nav
            id="main-menu"
            aria-label="Main"
            className={`${menuOpen ? 'flex' : 'hidden'} absolute inset-x-0 top-16 flex-col gap-1 border-b border-slate-200 bg-white p-4 shadow-lg md:static md:ml-6 md:flex md:flex-row md:border-0 md:bg-transparent md:p-0 md:shadow-none`}
          >
            {navLinks(user).map(({ to, label, end, alsoCurrent }) => {
              const current = alsoCurrent && pathname.startsWith(alsoCurrent);
              return (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) => linkClass({ isActive: isActive || current })}
                  onClick={closeMenu}
                >
                  {label}
                </NavLink>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            <UserMenu user={user} onOpen={closeMenu} onSignOut={handleSignOut} />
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
          </div>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-sm text-slate-500">
        {APP_NAME} · {APP_TAGLINE}
      </footer>
    </div>
  );
}
