import { changedFields, toDateTimeLocal, toEventPayload, validateEventForm } from './eventForm';

const VALID_FORM = {
  eventCode: 'rock-2031',
  name: ' Rock Night ',
  venue: 'City Arena',
  category: 'concert',
  startsAt: '2031-03-01T18:30',
  endsAt: '2031-03-01T21:30',
  ticketPrice: '499.50',
  seatsAvailable: '100',
};

describe('event form helpers', () => {
  it('accepts a complete, valid form', () => {
    expect(validateEventForm(VALID_FORM)).toEqual({});
  });

  it('reports every missing field with the same messages as the API', () => {
    const empty = Object.fromEntries(Object.keys(VALID_FORM).map((key) => [key, '']));

    expect(validateEventForm(empty)).toEqual({
      eventCode: 'Event code is required',
      name: 'Name is required',
      venue: 'Venue is required',
      category: 'Category is required',
      startsAt: 'Start date and time is required',
      endsAt: 'End date and time is required',
      ticketPrice: 'Ticket price is required',
      seatsAvailable: 'Seats available is required',
    });
  });

  it('rejects a bad code, a past start, a price with 3 decimals and fractional seats', () => {
    const errors = validateEventForm({
      ...VALID_FORM,
      eventCode: 'R',
      startsAt: '2020-01-01T10:00',
      ticketPrice: '9.999',
      seatsAvailable: '2.5',
    });

    expect(errors).toEqual({
      eventCode: 'Event code must be 2-32 characters: letters, digits, "-" or "_"',
      startsAt: 'Start must be in the future',
      ticketPrice: 'Ticket price can have at most 2 decimal places',
      seatsAvailable: 'Seats available must be a whole number from 0 to 1000000',
    });
  });

  it.each([
    ['before the start', '2031-03-01T17:00'],
    ['at the same time as the start', '2031-03-01T18:30'],
  ])('rejects an end %s, with the same message as the API', (_case, endsAt) => {
    expect(validateEventForm({ ...VALID_FORM, endsAt })).toEqual({ endsAt: 'End must be after the start' });
  });

  it('accepts an event that runs past midnight', () => {
    expect(validateEventForm({ ...VALID_FORM, endsAt: '2031-03-02T01:00' })).toEqual({});
  });

  it('builds the API payload: trimmed text, upper-case code, ISO start, numbers', () => {
    expect(toEventPayload(VALID_FORM)).toEqual({
      eventCode: 'ROCK-2031',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'concert',
      startsAt: new Date('2031-03-01T18:30').toISOString(),
      endsAt: new Date('2031-03-01T21:30').toISOString(),
      ticketPrice: 499.5,
      seatsAvailable: 100,
    });
  });

  it('converts an ISO time to a datetime-local value and back without drift', () => {
    const iso = '2031-03-01T13:00:00.000Z';

    expect(toDateTimeLocal(iso)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(new Date(toDateTimeLocal(iso)).toISOString()).toBe(iso);
  });

  it('keeps only the fields that changed, comparing start and end times as instants', () => {
    const original = {
      eventCode: 'ROCK-2031',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'concert',
      startsAt: '2031-03-01T13:00:00.000Z',
      endsAt: '2031-03-01T16:00:00.000Z',
      ticketPrice: 499.5,
      seatsAvailable: 42,
    };

    expect(
      changedFields(original, { ...original, startsAt: '2031-03-01T13:00:00Z', endsAt: '2031-03-01T16:00:00Z' }),
    ).toEqual({});
    expect(changedFields(original, { ...original, endsAt: '2031-03-01T17:00:00.000Z' })).toEqual({
      endsAt: '2031-03-01T17:00:00.000Z',
    });
    expect(changedFields(original, { ...original, name: 'Rock Night Live', seatsAvailable: 50 })).toEqual({
      name: 'Rock Night Live',
      seatsAvailable: 50,
    });
  });
});
