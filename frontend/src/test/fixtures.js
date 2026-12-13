/** Test data in the exact shape the API returns. */
let nextId = 1;

export function makeEvent(overrides = {}) {
  const id = overrides.id ?? nextId++;
  return {
    id,
    eventCode: `EVT-${id}`,
    name: 'Rock Night',
    venue: 'City Arena',
    category: 'concert',
    startsAt: '2031-03-01T13:00:00.000Z',
    endsAt: '2031-03-01T16:00:00.000Z',
    ticketPrice: 499.5,
    seatsAvailable: 42,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

/** An event as GET /admin/events returns it, with its sales figures. */
export function makeManagedEvent(overrides = {}) {
  return makeEvent({ ticketsSold: 0, confirmedBookings: 0, revenue: 0, ...overrides });
}

export function makeBooking(overrides = {}) {
  const id = overrides.id ?? nextId++;
  return {
    id,
    tickets: 2,
    totalPrice: 999,
    status: 'confirmed',
    bookedAt: '2026-12-10T09:30:00.000Z',
    cancelledAt: null,
    canCancel: true,
    event: {
      id: 7,
      eventCode: 'ROCK-2031',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'concert',
      startsAt: '2031-03-01T13:00:00.000Z',
      endsAt: '2031-03-01T16:00:00.000Z',
    },
    ...overrides,
  };
}
