import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider, useAuth } from './auth/AuthContext';
import Button from './components/Button';
import Logo from './components/Logo';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProtectedRoute from './routes/ProtectedRoute';

/** Temporary landing page until the events list is built (next step). */
function EventsPlaceholder() {
  const { user, logout } = useAuth();
  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex items-center justify-between gap-4">
        <Logo />
        <Button variant="secondary" onClick={logout}>
          Sign out
        </Button>
      </div>
      <h1 className="mt-10 text-2xl font-bold">Hi {user.name}, events are coming soon.</h1>
    </main>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/events" element={<EventsPlaceholder />} />
          </Route>
          <Route path="*" element={<Navigate to="/events" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
