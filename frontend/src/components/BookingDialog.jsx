import { useId, useState } from 'react';
import { Link } from 'react-router';
import { useApiClient } from '../auth/AuthContext';
import Button from './Button';
import FormField from './FormField';
import Modal from './Modal';
import PaymentForm from './PaymentForm';
import TicketPass from './TicketPass';
import { formatEventSchedule, formatMoney, formatPrice, formatTickets, totalPrice } from '../events/format';
import { normaliseUpiId, validateUpiId } from '../bookings/payment';
import { useToast } from '../toast/ToastContext';

function seatsLeftMessage(seats) {
  return `Only ${seats} ${seats === 1 ? 'seat' : 'seats'} left`;
}

/** Same rules the booking endpoint applies; the server re-checks inside its transaction. */
function validateTickets(count, seatsAvailable) {
  if (!Number.isInteger(count) || count < 1) return 'Tickets must be a whole number of at least 1';
  if (count > seatsAvailable) return seatsLeftMessage(seatsAvailable);
  return '';
}

/**
 * Booking in steps:
 *   tickets → UPI ID (holds the seats) → UTR (confirms the booking) → done.
 * Free events skip the payment steps. Payment is simulated: the user pays from
 * their UPI app and enters the transaction's UTR; there is no gateway.
 */
export default function BookingDialog({ event, onClose, onBooked }) {
  const client = useApiClient();
  const toast = useToast();
  const [step, setStep] = useState('tickets');
  const [tickets, setTickets] = useState('1');
  const [ticketError, setTicketError] = useState('');
  const [upiId, setUpiId] = useState('');
  const [upiError, setUpiError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [booking, setBooking] = useState(null);

  const count = Number(tickets);
  const free = event.ticketPrice === 0;

  /** Sends the booking request; for a paid event `payerUpiId` holds the seats until payment. */
  async function book(body) {
    setSubmitting(true);
    try {
      const data = await client.post(`/events/${event.id}/book`, body);
      setBooking(data.booking);
      onBooked(data.booking);
      return data.booking;
    } catch (apiError) {
      if (apiError.details?.tickets) {
        setTicketError(apiError.details.tickets);
        setStep('tickets');
      } else if (apiError.details?.upiId) {
        setUpiError(apiError.details.upiId);
      } else {
        toast.error(apiError.message);
      }
      return null;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTickets() {
    const error = validateTickets(count, event.seatsAvailable);
    setTicketError(error);
    if (error) return;

    if (!free) {
      setStep('upi');
      return;
    }
    if (await book({ tickets: count })) setStep('done');
  }

  async function handleUpi() {
    const error = validateUpiId(upiId);
    setUpiError(error);
    if (error) return;

    const held = await book({ tickets: count, upiId: normaliseUpiId(upiId) });
    if (!held) return;
    toast.success(
      `Payment request for ${formatMoney(held.totalPrice)} sent to ${held.payerUpiId}. ` +
        'Complete it in your UPI app, then enter the UTR or transaction ID.',
    );
    setStep('pay');
  }

  function handlePaid(paid) {
    setBooking(paid);
    setStep('done');
  }

  if (step === 'done') {
    return (
      <Modal title="You're booked!" onClose={onClose}>
        <div className="rounded-xl bg-emerald-50 p-4 text-emerald-900">
          <p className="font-semibold">{`${formatTickets(booking.tickets)} for ${event.name}`}</p>
          <p className="mt-1 text-sm">{formatEventSchedule(event.startsAt, event.endsAt)} · {event.venue}</p>
          <p className="mt-3 text-sm">
            Total paid <span className="font-bold">{formatPrice(booking.totalPrice)}</span>
          </p>
        </div>
        <div className="mt-4">
          <TicketPass ticketCode={booking.ticketCode} />
        </div>
        <p className="mt-3 text-center text-sm text-slate-600">
          Your ticket is always in My bookings. A copy will also be emailed to you.
        </p>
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
        {formatEventSchedule(event.startsAt, event.endsAt)} · {event.venue}
      </p>
      {!free && <StepIndicator step={step} />}

      <div className="mt-6">
        {step === 'tickets' && (
          <TicketsStep
            event={event}
            tickets={tickets}
            error={ticketError}
            submitting={submitting}
            submitLabel={free ? 'Confirm booking' : 'Continue'}
            onChange={(value) => {
              setTickets(value);
              setTicketError('');
            }}
            onSubmit={handleTickets}
          />
        )}

        {step === 'upi' && (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              handleUpi();
            }}
            className="space-y-5"
          >
            <p className="rounded-xl bg-slate-50 p-4 text-sm font-semibold text-slate-900">
              {`${formatTickets(count)} · ${formatMoney(totalPrice(event.ticketPrice, count))}`}
            </p>
            <FormField
              label="Your UPI ID"
              name="upiId"
              value={upiId}
              onChange={(e) => {
                setUpiId(e.target.value);
                setUpiError('');
              }}
              error={upiError}
              hint="We'll send a payment request to this UPI ID. Your seats are held for 10 minutes while you pay."
              placeholder="name@bank"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              inputMode="email"
            />
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <Button type="button" variant="secondary" className="sm:flex-1" onClick={() => setStep('tickets')}>
                Back
              </Button>
              <Button type="submit" className="sm:flex-[2]" disabled={submitting}>
                {submitting ? 'Sending…' : 'Send payment request'}
              </Button>
            </div>
          </form>
        )}

        {step === 'pay' && <PaymentForm booking={booking} onPaid={handlePaid} />}
      </div>
    </Modal>
  );
}

const STEPS = [
  ['tickets', 'Tickets'],
  ['upi', 'UPI ID'],
  ['pay', 'Pay'],
];

function StepIndicator({ step }) {
  const current = STEPS.findIndex(([key]) => key === step);
  return (
    <ol className="mt-4 flex gap-2 text-xs font-semibold" aria-label="Booking steps">
      {STEPS.map(([key, label], index) => (
        <li
          key={key}
          aria-current={index === current ? 'step' : undefined}
          className={`flex-1 rounded-full px-2 py-1 text-center ${
            index <= current ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'
          }`}
        >
          {`${index + 1}. ${label}`}
        </li>
      ))}
    </ol>
  );
}

function TicketsStep({ event, tickets, error, submitting, submitLabel, onChange, onSubmit }) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const count = Number(tickets);
  const countIsValid = Number.isInteger(count) && count >= 1;

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="space-y-6"
    >
      <div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <label htmlFor={inputId} className="block text-sm font-medium text-slate-700">
              Tickets
            </label>
            <span className="block text-xs text-slate-500">{formatPrice(event.ticketPrice)} each</span>
          </div>
          <div className="flex items-center gap-2">
            <StepButton
              label="Remove a ticket"
              disabled={!countIsValid || count <= 1}
              onClick={() => onChange(String(count - 1))}
            >
              −
            </StepButton>
            <input
              id={inputId}
              type="number"
              inputMode="numeric"
              min={1}
              max={event.seatsAvailable}
              value={tickets}
              onChange={(e) => onChange(e.target.value)}
              aria-invalid={error ? 'true' : 'false'}
              aria-describedby={error ? errorId : undefined}
              className="min-h-11 w-16 rounded-lg border border-slate-300 text-center text-base font-semibold [appearance:textfield] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/25 [&::-webkit-inner-spin-button]:appearance-none"
            />
            <StepButton
              label="Add a ticket"
              disabled={countIsValid && count >= event.seatsAvailable}
              onClick={() => onChange(String((countIsValid ? count : 0) + 1))}
            >
              +
            </StepButton>
          </div>
        </div>
        {error && (
          <p id={errorId} className="mt-2 text-right text-sm text-accent-500">
            {error}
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
        {submitting ? 'Booking…' : submitLabel}
      </Button>
    </form>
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
