import { useState } from 'react';
import { bookingsToCsv } from '../admin/csv';
import { downloadCsv } from '../admin/download';
import { useApiQuery } from '../api/useApiQuery';
import Button from '../components/Button';
import ErrorState from '../components/ErrorState';
import FormField from '../components/FormField';
import LoadingScreen from '../components/LoadingScreen';
import BookingsTable from '../components/admin/BookingsTable';
import { formatCount } from '../events/format';

const NO_FILTERS = { search: '', status: '' };

/** The API path for the filters, leaving out the ones not set. */
function bookingsPath({ search, status }) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (search.trim()) params.set('search', search.trim());
  const query = params.toString();
  return query ? `/admin/bookings?${query}` : '/admin/bookings';
}

/** Every booking across all events, searchable by booker or event, and exportable. */
export default function AdminBookingsPage() {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [path, setPath] = useState('/admin/bookings');
  const { status, data, error, reload } = useApiQuery(path);
  const bookings = data?.bookings ?? [];

  /** A new path loads by itself; repeating the same search fetches it again. */
  function handleSearch(event) {
    event.preventDefault();
    const next = bookingsPath(filters);
    if (next === path) reload();
    else setPath(next);
  }

  const update = (event) => setFilters({ ...filters, [event.target.name]: event.target.value });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">All bookings</h1>
          <p className="mt-1 text-slate-600">Every booking across all events, newest first.</p>
        </div>
        {status === 'ready' && bookings.length > 0 && (
          <Button variant="secondary" onClick={() => downloadCsv('bookings.csv', bookingsToCsv(bookings))}>
            Export CSV
          </Button>
        )}
      </div>

      <form
        noValidate
        role="search"
        onSubmit={handleSearch}
        className="mt-6 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-[1fr_12rem_auto] sm:items-end"
      >
        <FormField
          label="Search"
          type="search"
          name="search"
          aria-label="Search bookings"
          placeholder="Name, email, event or ticket code"
          value={filters.search}
          onChange={update}
        />
        <FormField as="select" label="Status" name="status" value={filters.status} onChange={update}>
          <option value="">All statuses</option>
          <option value="pending_payment">Awaiting payment</option>
          <option value="confirmed">Confirmed</option>
          <option value="cancelled">Cancelled</option>
          <option value="expired">Expired</option>
        </FormField>
        <Button type="submit">Search</Button>
      </form>

      <div className="mt-6">
        {status === 'loading' && <LoadingScreen message="Loading bookings…" />}

        {status === 'error' && <ErrorState message={error} onRetry={reload} />}

        {status === 'ready' && bookings.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <p className="text-lg font-semibold text-slate-900">No bookings found</p>
            <p className="mt-1 text-slate-600">Try another search, or clear the status filter.</p>
          </div>
        )}

        {status === 'ready' && bookings.length > 0 && (
          <>
            <p className="mb-3 text-sm text-slate-500" aria-live="polite">
              {formatCount(bookings.length)} {bookings.length === 1 ? 'booking' : 'bookings'}
            </p>
            <BookingsTable bookings={bookings} showEvent />
          </>
        )}
      </div>
    </div>
  );
}
