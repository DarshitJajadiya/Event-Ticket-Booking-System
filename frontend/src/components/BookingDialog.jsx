import { useId, useState } from 'react';
import { Link } from 'react-router';
import { useApiClient } from '../auth/AuthContext';
import Alert from './Alert';
import Button from './Button';
import Modal from './Modal';
import { formatEventDate, formatPrice, formatTickets, totalPrice } from '../events/format';

function seatsLeftMessage(seats) {
  return `Only ${seats} ${seats === 1 ? 'seat' : 'seats'} left`;
}

/** Same rules the booking endpoint applies; the server re-checks inside its transaction. */
function validateTickets(count, seatsAvailable) {
  if (!Number.isInteger(count) || count < 1) return 'Tickets must be a whole number of at least 1';
  if (count > seatsAvailable) return seatsLeftMessage(seatsAvailable);
  return '';
}

/** Choose a ticket count, see the total, and book. Shows a confirmation on success. */
export default function BookingDialog({ event, onClose, onBooked }) {
  const client = useApiClient();
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const [tickets, setTickets] = useState('1');
  const [ticketError, setTicketError] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [booking, setBooking] = useState(null);

  const count = Number(tickets);
  const countIsValid = Number.isInteger(count) && count >= 1;

  function step(delta) {
    setTickets(String((countIsValid ? count : 1) + delta));
    setTicketError('');
  }

  async function handleSubmit(submitEvent) {
    submitEvent.preventDefault();
    const error = validateTickets(count, event.seatsAvailable);
    setTicketError(error);
    setFormError('');
    if (error) return;

    setSubmitting(true);
    try {
      const data = await client.post(`/events/${event.id}/book`, { tickets: count });
      setBooking(data.booking);
      onBooked(data.booking);
    } catch (apiError) {
      if (apiError.details?.tickets) setTicketError(apiError.details.tickets);
      else setFormError(apiError.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (booking) {
    return (
      <Modal title="You're booked!" onClose={onClose}>
        <div className="rounded-xl bg-emerald-50 p-4 text-emerald-900">
          <p className="font-semibold">{`${formatTickets(booking.tickets)} for ${event.name}`}</p>
          <p className="mt-1 text-sm">{formatEventDate(event.startsAt)} · {event.venue}</p>
          <p className="mt-3 text-sm">
            Total paid <span className="font-bold">{formatPrice(booking.totalPrice)}</span>
          </p>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Link
            to="/bookings"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            View my bookings
          </Link>
          <Button onClick={onClose}>Done</Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={`Book ${event.name}`} onClose={onClose}>
      <p className="text-sm text-slate-600">
        {formatEventDate(event.startsAt)} · {event.venue}
      </p>

      <form noValidate onSubmit={handleSubmit} className="mt-6 space-y-6">
        <Alert>{formError}</Alert>

        <div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <label htmlFor={inputId} className="block text-sm font-medium text-slate-700">
                Tickets
              </label>
              <span className="block text-xs text-slate-500">{formatPrice(event.ticketPrice)} each</span>
            </div>
            <div className="flex items-center gap-2">
              <StepButton label="Remove a ticket" disabled={!countIsValid || count <= 1} onClick={() => step(-1)}>
                −
              </StepButton>
              <input
                id={inputId}
                type="number"
                inputMode="numeric"
                min={1}
                max={event.seatsAvailable}
                value={tickets}
                onChange={(e) => {
                  setTickets(e.target.value);
                  setTicketError('');
                }}
                aria-invalid={ticketError ? 'true' : 'false'}
                aria-describedby={ticketError ? errorId : undefined}
                className="min-h-11 w-16 rounded-lg border border-slate-300 text-center text-base font-semibold [appearance:textfield] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/25 [&::-webkit-inner-spin-button]:appearance-none"
              />
              <StepButton
                label="Add a ticket"
                disabled={countIsValid && count >= event.seatsAvailable}
                onClick={() => step(1)}
              >
                +
              </StepButton>
            </div>
          </div>
          {ticketError && (
            <p id={errorId} className="mt-2 text-right text-sm text-accent-500">
              {ticketError}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 pt-4">
          <span className="text-sm text-slate-600">Total</span>
          <span data-testid="total" className="text-2xl font-bold text-slate-900">
            {countIsValid ? formatPrice(totalPrice(event.ticketPrice, count)) : '—'}
          </span>
        </div>

        <Button type="submit" className="w-full" disabled={submitting}>
          {submitting ? 'Booking…' : 'Confirm booking'}
        </Button>
      </form>
    </Modal>
  );
}

function StepButton({ label, children, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      className="inline-flex size-11 items-center justify-center rounded-full border border-slate-300 text-lg font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
      {...props}
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}
