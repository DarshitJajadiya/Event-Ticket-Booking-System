import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router';
import { useApiClient } from '../auth/AuthContext';
import Alert from '../components/Alert';
import Button from '../components/Button';
import DateTile from '../components/DateTile';
import LoadingScreen from '../components/LoadingScreen';
import Modal from '../components/Modal';
import { formatEventDate, formatPrice, formatTickets } from '../events/format';

const BOOKED_ON = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** The badge follows the API: canCancel is false once the event has started. */
function bookingStatus(booking) {
  if (booking.status === 'cancelled') return { label: 'Cancelled', className: 'bg-slate-100 text-slate-600' };
  if (booking.canCancel) return { label: 'Confirmed', className: 'bg-emerald-50 text-emerald-700' };
  return { label: 'Past event', className: 'bg-amber-50 text-amber-700' };
}

export default function BookingsPage() {
  const client = useApiClient();
  const [result, setResult] = useState({ status: 'loading', bookings: [], error: '' });
  const [cancelling, setCancelling] = useState(null);
  const [notice, setNotice] = useState('');

  const fetchBookings = useCallback(
    () =>
      client
        .get('/bookings/me')
        .then(
          ({ bookings }) => ({ status: 'ready', bookings, error: '' }),
          (error) => ({ status: 'error', bookings: [], error: error.message }),
        )
        .then(setResult),
    [client],
  );

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  function retry() {
    setResult((current) => ({ ...current, status: 'loading' }));
    fetchBookings();
  }

  function handleCancelled(updated) {
    setResult((current) => ({
      ...current,
      bookings: current.bookings.map((booking) => (booking.id === updated.id ? updated : booking)),
    }));
    setCancelling(null);
    setNotice(`Booking cancelled. ${formatTickets(updated.tickets)} released.`);
  }

  const { status, bookings, error } = result;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">My bookings</h1>
      <p className="mt-1 text-slate-600">Your tickets, newest first. Cancel any time before the event starts.</p>

      {notice && (
        <p role="status" className="mt-6 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </p>
      )}

      <div className="mt-6">
        {status === 'loading' && <LoadingScreen message="Loading your bookings…" />}

        {status === 'error' && (
          <div className="mx-auto max-w-md space-y-4 py-12 text-center">
            <Alert>{error}</Alert>
            <Button variant="secondary" onClick={retry}>
              Try again
            </Button>
          </div>
        )}

        {status === 'ready' && bookings.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <p className="text-lg font-semibold text-slate-900">You haven&apos;t booked anything yet</p>
            <p className="mt-1 text-slate-600">When you book tickets, they&apos;ll show up here.</p>
            <Link
              to="/events"
              className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Browse events
            </Link>
          </div>
        )}

        {status === 'ready' && bookings.length > 0 && (
          <ul className="space-y-4">
            {bookings.map((booking) => (
              <li key={booking.id}>
                <BookingCard booking={booking} onCancel={setCancelling} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {cancelling && (
        <CancelDialog booking={cancelling} onClose={() => setCancelling(null)} onCancelled={handleCancelled} />
      )}
    </div>
  );
}

function BookingCard({ booking, onCancel }) {
  const headingId = useId();
  const { event } = booking;
  const badge = bookingStatus(booking);
  const cancelled = booking.status === 'cancelled';

  return (
    <article
      aria-labelledby={headingId}
      className={`flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:p-5 ${cancelled ? 'opacity-75' : ''}`}
    >
      <div className="flex flex-1 items-start gap-4">
        <DateTile iso={event.startsAt} className="border border-slate-200" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={headingId} className={`text-lg font-semibold text-slate-900 ${cancelled ? 'line-through decoration-slate-400' : ''}`}>
              {event.name}
            </h2>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}>{badge.label}</span>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            <time dateTime={event.startsAt}>{formatEventDate(event.startsAt)}</time>
          </p>
          <p className="text-sm text-slate-600">{event.venue}</p>
          <p className="mt-2 text-xs text-slate-500">
            Booked {BOOKED_ON.format(new Date(booking.bookedAt))}
            {booking.cancelledAt && ` · Cancelled ${BOOKED_ON.format(new Date(booking.cancelledAt))}`}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
        <div className="sm:text-right">
          <p className="text-sm text-slate-600">{formatTickets(booking.tickets)}</p>
          <p className="text-lg font-bold text-slate-900">{formatPrice(booking.totalPrice)}</p>
        </div>
        {booking.canCancel && (
          <Button variant="secondary" aria-label={`Cancel booking for ${event.name}`} onClick={() => onCancel(booking)}>
            Cancel
          </Button>
        )}
      </div>
    </article>
  );
}

function CancelDialog({ booking, onClose, onCancelled }) {
  const client = useApiClient();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function confirmCancel() {
    setSubmitting(true);
    setError('');
    try {
      const data = await client.post(`/bookings/${booking.id}/cancel`);
      onCancelled(data.booking);
    } catch (apiError) {
      setError(apiError.message);
      setSubmitting(false);
    }
  }

  return (
    <Modal title="Cancel this booking?" onClose={onClose}>
      <p className="text-slate-600">
        {`${formatTickets(booking.tickets)} for ${booking.event.name}`} will be released for others to book. This
        can&apos;t be undone.
      </p>
      <div className="mt-4">
        <Alert>{error}</Alert>
      </div>
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose}>
          Keep booking
        </Button>
        <Button variant="danger" onClick={confirmCancel} disabled={submitting}>
          {submitting ? 'Cancelling…' : 'Yes, cancel'}
        </Button>
      </div>
    </Modal>
  );
}
