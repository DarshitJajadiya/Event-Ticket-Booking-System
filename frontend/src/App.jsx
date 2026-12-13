import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AuthProvider } from './auth/AuthContext';
import AppLayout from './components/AppLayout';
import AdminBookingsPage from './pages/AdminBookingsPage';
import AdminEventPage from './pages/AdminEventPage';
import AdminPage from './pages/AdminPage';
import BookingsPage from './pages/BookingsPage';
import EventsPage from './pages/EventsPage';
import LoginPage from './pages/LoginPage';
import ProfilePage from './pages/ProfilePage';
import RegisterPage from './pages/RegisterPage';
import ProtectedRoute from './routes/ProtectedRoute';
import { ToastProvider } from './toast/ToastContext';

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/profile" element={<ProfilePage />} />
                {/* Attendee pages: admins run events and never book, so they go to their console. */}
                <Route element={<ProtectedRoute role="user" />}>
                  <Route path="/events" element={<EventsPage />} />
                  <Route path="/bookings" element={<BookingsPage />} />
                </Route>
                <Route element={<ProtectedRoute role="admin" />}>
                  <Route path="/admin" element={<AdminPage />} />
                  <Route path="/admin/events/:id" element={<AdminEventPage />} />
                  <Route path="/admin/bookings" element={<AdminBookingsPage />} />
                </Route>
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/events" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
