import { useCallback, useEffect, useRef, useState } from 'react';
import { useApiClient } from '../auth/AuthContext';
import Alert from '../components/Alert';
import BookingDialog from '../components/BookingDialog';
import Button from '../components/Button';
import EventCard from '../components/EventCard';
import FormField from '../components/FormField';
import LoadingScreen from '../components/LoadingScreen';
import { EVENT_CATEGORIES, formatCategory } from '../events/format';
import { EMPTY_FILTERS, buildEventsPath, validateFilters } from '../events/search';

export default function EventsPage() {
  const client = useApiClient();
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [filterErrors, setFilterErrors] = useState({});
  const [showFilters, setShowFilters] = useState(false);
  const [result, setResult] = useState({ status: 'loading', events: [], error: '' });
  const [activePath, setActivePath] = useState('/events');
  const [bookingEvent, setBookingEvent] = useState(null);
  const latestRequest = useRef(0);

  /** Loads `path`; only the newest request may update the list. */
  const fetchEvents = useCallback(
    (path) => {
      const requestId = ++latestRequest.current;
      return client
        .get(path)
        .then(
          ({ events }) => ({ status: 'ready', events, error: '' }),
          (error) => ({ status: 'error', events: [], error: error.message }),
        )
        .then((next) => {
          if (requestId === latestRequest.current) setResult(next);
        });
    },
    [client],
  );

  useEffect(() => {
    fetchEvents('/events');
  }, [fetchEvents]);

  function load(path) {
    setActivePath(path);
    setResult((current) => ({ ...current, status: 'loading' }));
    fetchEvents(path);
  }

  function handleSearch(event) {
    event.preventDefault();
    const errors = validateFilters(filters);
    setFilterErrors(errors);
    if (Object.keys(errors).length === 0) load(buildEventsPath(filters));
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
    setFilterErrors({});
    load('/events');
  }

  const update = (event) => setFilters({ ...filters, [event.target.name]: event.target.value });
  const { status, events, error } = result;

  return (
    <>
      <section className="bg-gradient-to-br from-brand-900 via-brand-700 to-brand-600 text-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Upcoming events</h1>
          <p className="mt-2 max-w-xl text-brand-100">Find something worth leaving the house for, and book in seconds.</p>

          <form noValidate onSubmit={handleSearch} className="mt-8" role="search">
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="search"
                name="name"
                aria-label="Search events"
                placeholder="Search by event name"
                value={filters.name}
                onChange={update}
                className="min-h-12 flex-1 rounded-xl border-0 bg-white px-4 text-base text-slate-900 shadow-sm placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-accent-400/50"
              />
              <div className="flex gap-3">
                <Button
                  variant="secondary"
                  className="flex-1 md:hidden"
                  aria-expanded={showFilters}
                  aria-controls="event-filters"
                  onClick={() => setShowFilters((open) => !open)}
                >
                  Filters
                </Button>
                <Button type="submit" className="min-h-12 flex-1 bg-accent-500 px-6 hover:bg-accent-500/90 sm:flex-none">
                  Search
                </Button>
              </div>
            </div>

            <div
              id="event-filters"
              className={`${showFilters ? 'grid' : 'hidden'} mt-4 gap-4 rounded-xl bg-white p-4 text-slate-900 shadow-sm sm:grid-cols-2 md:grid md:grid-cols-3 lg:grid-cols-6`}
            >
              <FormField label="Venue" name="venue" value={filters.venue} onChange={update} placeholder="Any venue" />
              <FormField as="select" label="Category" name="category" value={filters.category} onChange={update}>
                <option value="">All categories</option>
                {EVENT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {formatCategory(category)}
                  </option>
                ))}
              </FormField>
              <FormField label="From" name="from" type="date" value={filters.from} onChange={update} error={filterErrors.from} />
              <FormField label="To" name="to" type="date" value={filters.to} onChange={update} error={filterErrors.to} />
              <FormField label="Min price" name="minPrice" type="number" min="0" inputMode="decimal" value={filters.minPrice} onChange={update} error={filterErrors.minPrice} />
              <FormField label="Max price" name="maxPrice" type="number" min="0" inputMode="decimal" value={filters.maxPrice} onChange={update} error={filterErrors.maxPrice} />
              <div className="flex justify-end sm:col-span-2 md:col-span-3 lg:col-span-6">
                <Button variant="ghost" onClick={clearFilters}>
                  Clear filters
                </Button>
              </div>
            </div>
          </form>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8" aria-live="polite">
        {status === 'loading' && <LoadingScreen message="Loading events…" />}

        {status === 'error' && (
          <div className="mx-auto max-w-md space-y-4 py-12 text-center">
            <Alert>{error}</Alert>
            <Button variant="secondary" onClick={() => load(activePath)}>
              Try again
            </Button>
          </div>
        )}

        {status === 'ready' && events.length === 0 && (
          <div className="mx-auto max-w-md py-16 text-center">
            <p className="text-lg font-semibold text-slate-900">No events match right now</p>
            <p className="mt-1 text-slate-600">Try a different search, or clear the filters to see everything coming up.</p>
          </div>
        )}

        {status === 'ready' && events.length > 0 && (
          <>
            <p className="mb-4 text-sm font-medium text-slate-600">
              {events.length} {events.length === 1 ? 'event' : 'events'}
            </p>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {events.map((event) => (
                <EventCard key={event.id} event={event} onBook={setBookingEvent} />
              ))}
            </div>
          </>
        )}
      </section>

      {bookingEvent && (
        <BookingDialog
          event={bookingEvent}
          onClose={() => setBookingEvent(null)}
          // Refresh quietly in the background so the seats left stay accurate.
          onBooked={() => fetchEvents(activePath)}
        />
      )}
    </>
  );
}
