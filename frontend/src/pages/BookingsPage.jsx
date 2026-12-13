import { useId, useState } from 'react';
import { Link } from 'react-router';
import { useApiQuery } from '../api/useApiQuery';
import { useApiClient } from '../auth/AuthContext';
import Button from '../components/Button';
import DateTile from '../components/DateTile';
import ErrorState from '../components/ErrorState';
import LoadingScreen from '../components/LoadingScreen';
import Modal from '../components/Modal';
import PaymentForm from '../components/PaymentForm';
import TicketPass from '../components/TicketPass';
import { formatDay, formatEventSchedule, formatPrice, formatTickets } from '../events/format';
import { formatCountdown } from '../bookings/payment';
import { useCountdown } from '../bookings/useCountdown';
import { useToast } from '../toast/ToastContext';

const GREY = 'bg-slate-100 text-slate-600';

/**
 * The badge follows the API: canCancel is false once the event has started.
 * A hold whose time has run out shows as expired at once, before the server
 * releases it.
 */
function bookingStatus(booking, holdActive) {
  if (booking.status === 'cancelled') return { label: 'Cancelled', className: GREY };
  if (booking.status === 'expired' || (booking.status === 'pending_payment' && !holdActive)) {
    return { label: 'Expired', className: GREY };
  }
  if (booking.status === 'pending_payment') return { label: 'Awaiting payment', className: 'bg-amber-50 text-amber-700' };
  if (booking.canCancel) return { label: 'Confirmed', className: 'bg-emerald-50 text-emerald-700' };
  return { label: 'Past event', className: 'bg-amber-50 text-amber-700' };
}

export default function BookingsPage() {
  const { status, data, error, reload, setData } = useApiQuery('/bookings/me');
  const toast = useToast();
  const [cancelling, setCancelling] = useState(null);
  const [paying, setPaying] = useState(null);
  const [viewingTicket, setViewingTicket] = useState(null);
  const bookings = data?.bookings ?? [];

  function replaceBooking(updated) {
    setData((current) => ({
      bookings: current.bookings.map((booking) => (booking.id === updated.id ? updated : booking)),
    }));
  }

  function handleCancelled(updated) {
    replaceBooking(updated);
    setCancelling(null);
    toast.success(`Booking cancelled. ${formatTickets(updated.tickets)} released.`);
  }

  function handlePaid(updated) {
    replaceBooking(updated);
    setPaying(null);
    setViewingTicket(updated);
    toast.success('Payment confirmed. Your ticket is ready.');
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">My bookings</h1>
      <p className="mt-1 text-slate-600">
        Your tickets, newest first. Finish paying within the time shown, and cancel any time before the event starts.
      </p>

      <div className="mt-6">
        {status === 'loading' && <LoadingScreen message="Loading your bookings…" />}

        {status === 'error' && <ErrorState message={error} onRetry={reload} />}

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
                <BookingCard booking={booking} onCancel={setCancelling} onPay={setPaying} onViewTicket={setViewingTicket} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {cancelling && (
        <CancelDialog booking={cancelling} onClose={() => setCancelling(null)} onCancelled={handleCancelled} />
      )}

      {paying && (
        <Modal title="Complete payment" onClose={() => setPaying(null)}>
          <p className="mb-4 text-sm text-slate-600">{`${formatTickets(paying.tickets)} for ${paying.event.name}`}</p>
          <PaymentForm booking={paying} onPaid={handlePaid} />
        </Modal>
      )}

      {viewingTicket && (
        <Modal title="Your ticket" onClose={() => setViewingTicket(null)}>
          <p className="font-semibold text-slate-900">{`${formatTickets(viewingTicket.tickets)} for ${viewingTicket.event.name}`}</p>
          <p className="mb-4 text-sm text-slate-600">
            {formatEventSchedule(viewingTicket.event.startsAt, viewingTicket.event.endsAt)} · {viewingTicket.event.venue}
          </p>
          <TicketPass ticketCode={viewingTicket.ticketCode} />
        </Modal>
      )}
    </div>
  );
}

function BookingCard({ booking, onCancel, onPay, onViewTicket }) {
  const headingId = useId();
  const { event } = booking;
  const msLeft = useCountdown(booking.status === 'pending_payment' ? booking.expiresAt : null);
  const awaitingPayment = booking.canPay && msLeft > 0;
  const badge = bookingStatus(booking, msLeft > 0);
  const cancelled = booking.status === 'cancelled';
  const holdOver = booking.status === 'pending_payment' && !awaitingPayment;
  const canCancel = booking.canCancel && !holdOver;
  // The ticket stays available until the event ends, for anyone arriving late.
  const hasTicket = booking.status === 'confirmed' && Boolean(booking.ticketCode) && new Date(event.endsAt) > new Date();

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
            <time dateTime={event.startsAt}>{formatEventSchedule(event.startsAt, event.endsAt)}</time>
          </p>
          <p className="text-sm text-slate-600">{event.venue}</p>
          <p className="mt-2 text-xs text-slate-500">
            Booked {formatDay(booking.bookedAt)}
            {booking.cancelledAt && ` · Cancelled ${formatDay(booking.cancelledAt)}`}
          </p>
          {hasTicket && <p className="font-mono text-xs font-semibold text-slate-700">{`Ticket ${booking.ticketCode}`}</p>}
          {booking.utr && <p className="text-xs text-slate-500">{`UTR ${booking.utr}`}</p>}
          {awaitingPayment && (
            <p className="mt-1 text-sm font-semibold text-amber-700">{`Pay within ${formatCountdown(msLeft)}`}</p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
        <div className="sm:text-right">
          <p className="text-sm text-slate-600">{formatTickets(booking.tickets)}</p>
          <p className="text-lg font-bold text-slate-900">{formatPrice(booking.totalPrice)}</p>
        </div>
        {(awaitingPayment || canCancel || hasTicket) && (
          <div className="flex flex-wrap justify-end gap-2">
            {hasTicket && (
              <Button aria-label={`View ticket for ${event.name}`} onClick={() => onViewTicket(booking)}>
                View ticket
              </Button>
            )}
            {awaitingPayment && (
              <Button aria-label={`Complete payment for ${event.name}`} onClick={() => onPay(booking)}>
                Complete payment
              </Button>
            )}
            {canCancel && (
              <Button variant="secondary" aria-label={`Cancel booking for ${event.name}`} onClick={() => onCancel(booking)}>
                Cancel
              </Button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function CancelDialog({ booking, onClose, onCancelled }) {
  const client = useApiClient();
  const toast = useToast();
  const [submitting, setSubmitting] = useState(false);

  async function confirmCancel() {
    setSubmitting(true);
    try {
      const data = await client.post(`/bookings/${booking.id}/cancel`);
      onCancelled(data.booking);
    } catch (apiError) {
      toast.error(apiError.message);
      setSubmitting(false);
    }
  }

  return (
    <Modal title="Cancel this booking?" onClose={onClose}>
      <p className="text-slate-600">
        {`${formatTickets(booking.tickets)} for ${booking.event.name}`} will be released for others to book. This
        can&apos;t be undone.
      </p>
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
