import { useState } from 'react';
import { useApiClient } from '../../auth/AuthContext';
import Button from '../Button';
import Modal from '../Modal';
import { useToast } from '../../toast/ToastContext';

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
        This can&apos;t be undone. All bookings for this event will be deleted too.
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
