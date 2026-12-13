import { useState } from 'react';
import { useApiClient } from '../../auth/AuthContext';
import Button from '../Button';
import Modal from '../Modal';
import { formatTickets } from '../../events/format';
import { useToast } from '../../toast/ToastContext';

/** What deleting takes with it, so the admin knows the impact before confirming. */
function impact({ confirmedBookings, ticketsSold }) {
  if (confirmedBookings === 0) return 'Nobody has booked it yet.';
  const bookings = `${confirmedBookings} ${confirmedBookings === 1 ? 'booking' : 'bookings'}`;
  return `${bookings} (${formatTickets(ticketsSold)}) will be deleted with it.`;
}

export default function DeleteEventDialog({ event, onClose, onDeleted }) {
  const client = useApiClient();
  const toast = useToast();
  const [submitting, setSubmitting] = useState(false);

  async function confirmDelete() {
    setSubmitting(true);
    try {
      await client.delete(`/events/${event.id}`);
      onDeleted(event);
    } catch (apiError) {
      toast.error(apiError.message);
      setSubmitting(false);
    }
  }

  return (
    <Modal title={`Delete ${event.name}?`} onClose={onClose}>
      <p className="text-slate-600">
        {impact(event)} This can&apos;t be undone.
      </p>
      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose}>
          Keep event
        </Button>
        <Button variant="danger" onClick={confirmDelete} disabled={submitting}>
          {submitting ? 'Deleting…' : 'Delete event'}
        </Button>
      </div>
    </Modal>
  );
}
