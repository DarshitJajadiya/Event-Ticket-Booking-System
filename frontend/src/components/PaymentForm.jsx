import { useState } from 'react';
import { useApiClient } from '../auth/AuthContext';
import Button from './Button';
import FormField from './FormField';
import { formatMoney } from '../events/format';
import { formatCountdown, normaliseUtr, validateUtr } from '../bookings/payment';
import { useCountdown } from '../bookings/useCountdown';

/**
 * The second half of booking: the user pays the held booking from their UPI
 * app, then enters the payment's UTR here, which confirms the booking.
 * Payment is simulated: there is no gateway, so the UTR is not checked with a bank.
 */
export default function PaymentForm({ booking, onPaid }) {
  const client = useApiClient();
  const msLeft = useCountdown(booking.expiresAt);
  const [utr, setUtr] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(submitEvent) {
    submitEvent.preventDefault();
    const invalid = validateUtr(utr);
    setError(invalid);
    if (invalid) return;

    setSubmitting(true);
    try {
      const data = await client.post(`/bookings/${booking.id}/pay`, { utr: normaliseUtr(utr) });
      onPaid(data.booking);
    } catch (apiError) {
      // The UTR is the only input, so every refusal is shown beside it.
      setError(apiError.details?.utr || apiError.message);
      setSubmitting(false);
    }
  }

  const summary = (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl bg-slate-50 p-4 text-sm">
      <dt className="text-slate-500">Amount</dt>
      <dd className="text-right font-semibold text-slate-900">{formatMoney(booking.totalPrice)}</dd>
      <dt className="text-slate-500">Paying from</dt>
      <dd className="break-all text-right font-semibold text-slate-900">{booking.payerUpiId}</dd>
    </dl>
  );

  if (msLeft === 0) {
    return (
      <div className="space-y-4">
        {summary}
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
          The payment window has closed and the seats were released. Please book again.
        </p>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-5">
      {summary}
      <p className="text-sm font-semibold text-amber-700">Seats held for {formatCountdown(msLeft)}</p>
      <p className="text-sm text-slate-600">
        Approve the payment request in your UPI app. Then enter the UTR (the 12-digit UPI reference number) or the
        transaction ID from the payment details.
      </p>
      <FormField
        label="UTR or transaction ID"
        name="utr"
        value={utr}
        onChange={(e) => {
          setUtr(e.target.value);
          setError('');
        }}
        error={error}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder="e.g. 412345678901"
      />
      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting ? 'Confirming…' : 'Confirm payment'}
      </Button>
    </form>
  );
}
