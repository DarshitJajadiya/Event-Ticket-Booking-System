import { useState } from 'react';
import { useApiQuery } from '../api/useApiQuery';
import BookingDialog from '../components/BookingDialog';
import Button from '../components/Button';
import ErrorState from '../components/ErrorState';
import EventCard from '../components/EventCard';
import FormField from '../components/FormField';
import LoadingScreen from '../components/LoadingScreen';
import { EVENT_CATEGORIES, formatCategory } from '../events/format';
import { EMPTY_FILTERS, buildEventsPath, hasFilters, sameFilters, validateFilters } from '../events/search';

export default function EventsPage() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  // The filters behind the events shown. While the form still matches them,
  // the Search button becomes Clear filters.
  const [applied, setApplied] = useState(EMPTY_FILTERS);
  const [filterErrors, setFilterErrors] = useState({});
  const [path, setPath] = useState('/events');
  const [bookingEvent, setBookingEvent] = useState(null);
  const { status, data, error, reload, refresh } = useApiQuery(path);
  const events = data?.events ?? [];

  /** A new path loads by itself; repeating the same search fetches it again. */
  function load(nextPath) {
    if (nextPath === path) reload();
    else setPath(nextPath);
  }

  function handleSearch(event) {
    event.preventDefault();
    const errors = validateFilters(filters);
    setFilterErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setApplied(filters);
    load(buildEventsPath(filters));
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setFilterErrors({});
    load('/events');
  }

  const update = (event) => setFilters({ ...filters, [event.target.name]: event.target.value });
  const filtered = hasFilters(applied);
  const showClear = filtered && sameFilters(filters, applied);

  return (
    <>
      <section className="bg-gradient-to-br from-brand-900 via-brand-700 to-brand-600 text-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Upcoming events</h1>
          <p className="mt-2 max-w-xl text-brand-100">Find something worth leaving the house for, and book in seconds.</p>

          <form
            noValidate
            onSubmit={handleSearch}
            role="search"
            aria-label="Find events"
            className="mt-8 rounded-2xl bg-white p-4 text-slate-900 shadow-lg sm:p-5"
          >
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 md:grid-cols-6 lg:grid-cols-12 lg:items-start">
              <FormField
                label="Search events"
                name="q"
                type="search"
                value={filters.q}
                onChange={update}
                placeholder="Search by event or venue"
                autoComplete="off"
                enterKeyHint="search"
                maxLength={100}
                className="col-span-2 md:col-span-6 lg:col-span-8"
              />
              <FormField
                as="select"
                label="Category"
                name="category"
                value={filters.category}
                onChange={update}
                className="col-span-2 lg:col-span-4"
              >
                <option value="">All categories</option>
                {EVENT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {formatCategory(category)}
                  </option>
                ))}
              </FormField>
              <FormField
                label="From"
                name="from"
                type="date"
                value={filters.from}
                onChange={update}
                error={filterErrors.from}
                className="col-span-2 min-w-0 sm:col-span-1 md:col-span-2 lg:col-span-3"
              />
              <FormField
                label="To"
                name="to"
                type="date"
                value={filters.to}
                min={filters.from || undefined}
                onChange={update}
                error={filterErrors.to}
                className="col-span-2 min-w-0 sm:col-span-1 md:col-span-2 lg:col-span-3"
              />
              <FormField
                label="Min price"
                name="minPrice"
                type="number"
                min="0"
                inputMode="decimal"
                placeholder="₹0"
                value={filters.minPrice}
                onChange={update}
                error={filterErrors.minPrice}
                className="min-w-0 md:col-span-2"
              />
              <FormField
                label="Max price"
                name="maxPrice"
                type="number"
                min="0"
                inputMode="decimal"
                placeholder="Any"
                value={filters.maxPrice}
                onChange={update}
                error={filterErrors.maxPrice}
                className="min-w-0 md:col-span-2"
              />
              {/* Lines up with the inputs from md up: space for a label (20px line + 6px gap). */}
              <div className="col-span-2 md:pt-[26px]">
                {/* Separate keys: a fresh button each time, rather than one fading between styles. */}
                {showClear ? (
                  <Button key="clear" variant="secondary" className="w-full" onClick={clearFilters}>
                    <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden="true">
                      <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
                    </svg>
                    Clear filters
                  </Button>
                ) : (
                  <Button key="search" type="submit" className="w-full">
                    <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden="true">
                      <path
                        fillRule="evenodd"
                        d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.45 4.39l3.08 3.08a.75.75 0 1 1-1.06 1.06l-3.08-3.08A7 7 0 0 1 2 9Z"
                        clipRule="evenodd"
                      />
                    </svg>
                    Search
                  </Button>
                )}
              </div>
            </div>
          </form>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8" aria-live="polite">
        {status === 'loading' && <LoadingScreen message="Loading events…" />}

        {status === 'error' && <ErrorState message={error} onRetry={reload} />}

        {status === 'ready' && events.length === 0 && (
          <div className="mx-auto max-w-md py-16 text-center">
            <p className="text-lg font-semibold text-slate-900">No events match right now</p>
            {filtered ? (
              <>
                <p className="mt-1 text-slate-600">Try a different search, or see everything coming up.</p>
                <Button variant="secondary" className="mt-6" onClick={clearFilters}>
                  Show all events
                </Button>
              </>
            ) : (
              <p className="mt-1 text-slate-600">New events are added all the time. Check back soon.</p>
            )}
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
          onBooked={refresh}
        />
      )}
    </>
  );
}
