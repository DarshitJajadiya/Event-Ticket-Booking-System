import { useState } from 'react';
import { useApiClient } from '../../auth/AuthContext';
import Alert from '../Alert';
import Button from '../Button';
import FormField from '../FormField';
import Modal from '../Modal';
import { formatSeatsLeft } from '../../events/format';

const MAX_SEATS_PER_REQUEST = 1000000;
const SEATS_MESSAGE = `Seats must be a whole number from 1 to ${MAX_SEATS_PER_REQUEST}`;

export default function AddSeatsDialog({ event, onClose, onSaved }) {
  const client = useApiClient();
  const [seats, setSeats] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const count = Number(seats);
    const valid = /^\d+$/.test(seats.trim()) && count >= 1 && count <= MAX_SEATS_PER_REQUEST;
    setFieldError(valid ? '' : SEATS_MESSAGE);
    setFormError('');
    if (!valid) return;

    setSubmitting(true);
    try {
      const data = await client.post(`/events/${event.id}/add-seats`, { seats: count });
      onSaved(data.event, count);
    } catch (apiError) {
      if (apiError.details?.seats) setFieldError(apiError.details.seats);
      else setFormError(apiError.message);
      setSubmitting(false);
    }
  }

  return (
    <Modal title={`Add seats to ${event.name}`} onClose={onClose}>
      <p className="text-sm text-slate-600">Currently {formatSeatsLeft(event.seatsAvailable).toLowerCase()}.</p>
      <form noValidate onSubmit={handleSubmit} className="mt-4 space-y-4">
        <Alert>{formError}</Alert>
        <FormField
          label="Seats to add"
          type="number"
          min="1"
          step="1"
          inputMode="numeric"
          value={seats}
          onChange={(e) => setSeats(e.target.value)}
          error={fieldError}
        />
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Adding…' : 'Add seats'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
