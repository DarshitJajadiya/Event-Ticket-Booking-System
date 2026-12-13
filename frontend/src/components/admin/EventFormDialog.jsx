import { useState } from 'react';
import { useApiClient } from '../../auth/AuthContext';
import Button from '../Button';
import FormField from '../FormField';
import Modal from '../Modal';
import { EVENT_CATEGORIES, formatCategory } from '../../events/format';
import { useToast } from '../../toast/ToastContext';
import { EMPTY_EVENT_FORM, changedFields, toEventForm, toEventPayload, validateEventForm } from '../../events/eventForm';

/**
 * Create an event (no `event`) or edit one (`event` given). Edits send only the
 * fields that changed; saving with no changes simply closes the dialog.
 */
export default function EventFormDialog({ event, onClose, onSaved }) {
  const client = useApiClient();
  const toast = useToast();
  const editing = Boolean(event);
  const [values, setValues] = useState(() => (editing ? toEventForm(event) : EMPTY_EVENT_FORM));
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const update = (e) => setValues({ ...values, [e.target.name]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    const errors = validateEventForm(values);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const payload = toEventPayload(values);
    const changes = editing ? changedFields(event, payload) : payload;
    if (editing && Object.keys(changes).length === 0) {
      onClose();
      return;
    }

    setSubmitting(true);
    try {
      const data = editing ? await client.put(`/events/${event.id}`, changes) : await client.post('/events', payload);
      onSaved(data.event);
    } catch (apiError) {
      // A duplicate code is a 409 without field details; it belongs on the code field.
      if (apiError.status === 409) setFieldErrors({ eventCode: apiError.message });
      else if (apiError.details) setFieldErrors(apiError.details);
      else toast.error(apiError.message);
      setSubmitting(false);
    }
  }

  const field = (name) => ({ name, value: values[name], onChange: update, error: fieldErrors[name] });

  return (
    <Modal title={editing ? `Edit ${event.name}` : 'New event'} onClose={onClose}>
      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Event code" {...field('eventCode')} autoCapitalize="characters" placeholder="ROCK-2031" className="sm:col-span-2" />
          <FormField label="Name" {...field('name')} className="sm:col-span-2" />
          <FormField label="Venue" {...field('venue')} />
          <FormField as="select" label="Category" {...field('category')}>
            <option value="">Choose…</option>
            {EVENT_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {formatCategory(category)}
              </option>
            ))}
          </FormField>
          <FormField label="Starts at" type="datetime-local" {...field('startsAt')} />
          {/* min stops the picker offering an end before the chosen start; validation still checks it. */}
          <FormField label="Ends at" type="datetime-local" min={values.startsAt || undefined} {...field('endsAt')} />
          <FormField label="Ticket price" type="number" min="0" step="0.01" inputMode="decimal" {...field('ticketPrice')} />
          <FormField label="Seats available" type="number" min="0" step="1" inputMode="numeric" {...field('seatsAvailable')} />
        </div>
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Saving…' : editing ? 'Save changes' : 'Create event'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
