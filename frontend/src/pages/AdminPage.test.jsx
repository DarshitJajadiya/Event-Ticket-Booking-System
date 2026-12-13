import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { ApiError } from '../api/client';
import AdminPage from './AdminPage';
import { toDateTimeLocal } from '../events/eventForm';
import { formatEventSchedule } from '../events/format';
import { makeEvent, makeManagedEvent } from '../test/fixtures';
import { ADMIN, asRendered, renderWithRoutes, signedInClient } from '../test/utils';

const ROCK = makeManagedEvent({
  id: 1,
  eventCode: 'ROCK-2031',
  name: 'Rock Night',
  seatsAvailable: 42,
  ticketsSold: 5,
  confirmedBookings: 2,
  revenue: 2497.5,
});
const JAZZ = makeManagedEvent({ id: 2, eventCode: 'JAZZ-2031', name: 'Jazz Brunch', venue: 'Blue Room', ticketPrice: 0 });
const SOLD_OUT = makeManagedEvent({ id: 3, eventCode: 'SOLD-2031', name: 'Sold Out Show', seatsAvailable: 0, ticketsSold: 50 });
const LAST_YEAR = makeManagedEvent({
  id: 4,
  eventCode: 'OLD-2025',
  name: 'Old Gig',
  startsAt: '2025-03-01T13:00:00.000Z',
  endsAt: '2025-03-01T16:00:00.000Z',
  ticketsSold: 30,
  confirmedBookings: 12,
  revenue: 14985,
});

const UPCOMING_PATH = '/admin/events?when=upcoming';
const PAST_PATH = '/admin/events?when=past';
const SUMMARY_PATH = '/admin/summary';
const SUMMARY = { upcomingEvents: 3, pastEvents: 8, ticketsSold: 1250, confirmedBookings: 610, revenue: 123456.5 };

function renderAdmin(client) {
  renderWithRoutes(<Route path="/admin" element={<AdminPage />} />, { client, route: '/admin' });
  return client;
}

/** Answers the summary, and the Upcoming and Past tabs with their own lists. */
function adminWithTabs({ upcoming = [], past = [], summary = SUMMARY }) {
  const client = signedInClient(ADMIN);
  client.get.mockImplementation(async (path) => {
    if (path === SUMMARY_PATH) return { summary };
    return { events: path === PAST_PATH ? past : upcoming };
  });
  return client;
}

const adminWithEvents = (...events) => adminWithTabs({ upcoming: events });

const summaryTiles = () => screen.getByRole('region', { name: 'Summary' });
const tile = (label) => within(summaryTiles()).getByText(label).nextElementSibling;

const tab = (name) => screen.getByRole('button', { name });

const row = (code) => screen.getByRole('row', { name: new RegExp(code) });
const dialog = (name) => screen.getByRole('dialog', { name });

async function fillNewEvent() {
  await userEvent.type(screen.getByLabelText('Event code'), 'film-2031');
  await userEvent.type(screen.getByLabelText('Name'), 'Film Festival');
  await userEvent.type(screen.getByLabelText('Venue'), 'Grand Cinema');
  await userEvent.selectOptions(screen.getByLabelText('Category'), 'other');
  fireEvent.change(screen.getByLabelText('Starts at'), { target: { value: '2031-05-10T19:00' } });
  fireEvent.change(screen.getByLabelText('Ends at'), { target: { value: '2031-05-10T22:30' } });
  await userEvent.type(screen.getByLabelText('Ticket price'), '250');
  await userEvent.type(screen.getByLabelText('Seats available'), '80');
}

describe('AdminPage', () => {
  describe('the events table', () => {
    it('lists every upcoming event with its code, venue, price, tickets sold of capacity and revenue', async () => {
      const client = renderAdmin(adminWithEvents(ROCK, JAZZ));

      await screen.findByRole('heading', { name: 'Manage events' });
      const rock = await screen.findByRole('row', { name: /ROCK-2031/ });
      expect(client.get).toHaveBeenCalledWith(UPCOMING_PATH);
      expect(within(rock).getByText('Rock Night')).toBeInTheDocument();
      expect(within(rock).getByText('City Arena')).toBeInTheDocument();
      expect(within(rock).getByText('₹499.50')).toBeInTheDocument();
      // Capacity is what is left plus what was sold: 42 + 5.
      expect(within(rock).getByText('5 / 47')).toBeInTheDocument();
      expect(within(rock).getByText('₹2,497.50')).toBeInTheDocument();
      expect(within(rock).getByText(asRendered(formatEventSchedule(ROCK.startsAt, ROCK.endsAt)))).toBeInTheDocument();
      expect(within(row('JAZZ-2031')).getByText('Free')).toBeInTheDocument();
      expect(within(row('JAZZ-2031')).getByText('₹0.00')).toBeInTheDocument();
    });

    it('marks a sold-out event', async () => {
      renderAdmin(adminWithEvents(SOLD_OUT, ROCK));

      const soldOut = await screen.findByRole('row', { name: /SOLD-2031/ });

      expect(within(soldOut).getByText('50 / 50')).toBeInTheDocument();
      expect(within(soldOut).getByText('Sold out')).toBeInTheDocument();
      expect(within(row('ROCK-2031')).queryByText('Sold out')).not.toBeInTheDocument();
    });

    it('links each event to the list of who booked it', async () => {
      renderAdmin(adminWithEvents(ROCK, JAZZ));

      const rock = await screen.findByRole('row', { name: /ROCK-2031/ });

      expect(within(rock).getByRole('link', { name: 'View bookings for Rock Night' })).toHaveAttribute(
        'href',
        '/admin/events/1',
      );
    });

    it('shows a loading state, then an empty state with a prompt to create one', async () => {
      const client = adminWithEvents();
      const answer = client.get.getMockImplementation();
      let resolve;
      const events = new Promise((r) => { resolve = r; });
      client.get.mockImplementation((path) => (path === UPCOMING_PATH ? events : answer(path)));
      renderAdmin(client);

      expect(await screen.findByRole('status')).toHaveTextContent(/loading events/i);
      resolve({ events: [] });
      expect(await screen.findByText(/no upcoming events/i)).toBeInTheDocument();
    });

    it('shows an error with a way to try again', async () => {
      const client = adminWithEvents(ROCK);
      const answer = client.get.getMockImplementation();
      let failed = false;
      client.get.mockImplementation(async (path) => {
        if (path === UPCOMING_PATH && !failed) {
          failed = true;
          throw new ApiError(0, 'Unable to reach the server.');
        }
        return answer(path);
      });
      renderAdmin(client);

      expect(await screen.findByRole('alert')).toHaveTextContent('Unable to reach the server.');
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

      expect(await screen.findByRole('row', { name: /ROCK-2031/ })).toBeInTheDocument();
    });
  });

  describe('the summary', () => {
    it('shows upcoming events, tickets sold, confirmed bookings and revenue across all events', async () => {
      const client = renderAdmin(adminWithEvents(ROCK));

      await screen.findByRole('region', { name: 'Summary' });
      expect(client.get).toHaveBeenCalledWith(SUMMARY_PATH);
      expect(tile('Upcoming events')).toHaveTextContent('3');
      expect(tile('Tickets sold')).toHaveTextContent('1,250');
      expect(tile('Confirmed bookings')).toHaveTextContent('610');
      expect(tile('Revenue')).toHaveTextContent('₹1,23,456.50');
    });

    it('updates after an event is deleted', async () => {
      const client = adminWithEvents(ROCK);
      client.delete.mockResolvedValue(null);
      renderAdmin(client);

      await userEvent.click(await screen.findByRole('button', { name: 'Delete Rock Night' }));
      await userEvent.click(screen.getByRole('button', { name: 'Delete event' }));

      await screen.findByText('Rock Night deleted');
      expect(client.get.mock.calls.filter(([path]) => path === SUMMARY_PATH)).toHaveLength(2);
    });

    it('leaves the events usable when the summary cannot load', async () => {
      const client = adminWithEvents(ROCK);
      const answer = client.get.getMockImplementation();
      client.get.mockImplementation(async (path) => {
        if (path === SUMMARY_PATH) throw new ApiError(500, 'Something went wrong');
        return answer(path);
      });
      renderAdmin(client);

      expect(await screen.findByRole('row', { name: /ROCK-2031/ })).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Summary' })).not.toBeInTheDocument();
    });
  });

  describe('upcoming and past events', () => {
    it('starts on Upcoming', async () => {
      renderAdmin(adminWithTabs({ upcoming: [ROCK], past: [LAST_YEAR] }));

      await screen.findByRole('row', { name: /ROCK-2031/ });

      expect(tab('Upcoming')).toHaveAttribute('aria-pressed', 'true');
      expect(tab('Past')).toHaveAttribute('aria-pressed', 'false');
      expect(screen.queryByRole('row', { name: /OLD-2025/ })).not.toBeInTheDocument();
    });

    it('switches to past events and back', async () => {
      const client = renderAdmin(adminWithTabs({ upcoming: [ROCK], past: [LAST_YEAR] }));
      await screen.findByRole('row', { name: /ROCK-2031/ });

      await userEvent.click(tab('Past'));

      const old = await screen.findByRole('row', { name: /OLD-2025/ });
      expect(client.get).toHaveBeenLastCalledWith(PAST_PATH);
      expect(tab('Past')).toHaveAttribute('aria-pressed', 'true');
      expect(within(old).getByText('30 / 72')).toBeInTheDocument();
      expect(within(old).getByText('₹14,985.00')).toBeInTheDocument();
      expect(screen.queryByRole('row', { name: /ROCK-2031/ })).not.toBeInTheDocument();

      await userEvent.click(tab('Upcoming'));

      expect(await screen.findByRole('row', { name: /ROCK-2031/ })).toBeInTheDocument();
    });

    it('keeps past events read-only, but their bookings can still be viewed', async () => {
      renderAdmin(adminWithTabs({ past: [LAST_YEAR] }));
      await userEvent.click(await screen.findByRole('button', { name: 'Past' }));

      const old = await screen.findByRole('row', { name: /OLD-2025/ });

      expect(within(old).queryByRole('button')).not.toBeInTheDocument();
      expect(within(old).getByRole('link', { name: 'View bookings for Old Gig' })).toHaveAttribute(
        'href',
        '/admin/events/4',
      );
    });

    it('shows the upcoming list after creating an event from the Past tab', async () => {
      const client = adminWithTabs({ upcoming: [ROCK], past: [LAST_YEAR] });
      client.post.mockResolvedValue({ event: makeEvent({ id: 9, eventCode: 'FILM-2031', name: 'Film Festival' }) });
      renderAdmin(client);
      await userEvent.click(await screen.findByRole('button', { name: 'Past' }));
      await screen.findByRole('row', { name: /OLD-2025/ });

      await userEvent.click(screen.getByRole('button', { name: 'New event' }));
      await fillNewEvent();
      await userEvent.click(screen.getByRole('button', { name: 'Create event' }));

      expect(await screen.findByRole('row', { name: /ROCK-2031/ })).toBeInTheDocument();
      expect(tab('Upcoming')).toHaveAttribute('aria-pressed', 'true');
      expect(client.get.mock.calls.filter(([path]) => path === UPCOMING_PATH)).toHaveLength(2);
      expect(screen.getByRole('status')).toHaveTextContent('Film Festival created');
    });

    it('says when there are no past events', async () => {
      renderAdmin(adminWithTabs({ upcoming: [ROCK] }));
      await userEvent.click(await screen.findByRole('button', { name: 'Past' }));

      expect(await screen.findByText('No past events')).toBeInTheDocument();
    });
  });

  describe('creating an event', () => {
    it('sends the new event and adds it to the table', async () => {
      const client = adminWithEvents(ROCK);
      // The API returns the plain event, without sales figures.
      const created = makeEvent({
        id: 9,
        eventCode: 'FILM-2031',
        name: 'Film Festival',
        venue: 'Grand Cinema',
        seatsAvailable: 80,
      });
      client.post.mockResolvedValue({ event: created });
      renderAdmin(client);
      await screen.findByRole('row', { name: /ROCK-2031/ });

      await userEvent.click(screen.getByRole('button', { name: 'New event' }));
      expect(dialog('New event')).toBeInTheDocument();
      await fillNewEvent();
      await userEvent.click(screen.getByRole('button', { name: 'Create event' }));

      expect(client.post).toHaveBeenCalledWith('/events', {
        eventCode: 'FILM-2031',
        name: 'Film Festival',
        venue: 'Grand Cinema',
        category: 'other',
        startsAt: new Date('2031-05-10T19:00').toISOString(),
        endsAt: new Date('2031-05-10T22:30').toISOString(),
        ticketPrice: 250,
        seatsAvailable: 80,
      });
      const film = await screen.findByRole('row', { name: /FILM-2031/ });
      expect(within(film).getByText('0 / 80')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Film Festival created');
    });

    it('points out missing fields without calling the API', async () => {
      const client = renderAdmin(adminWithEvents(ROCK));
      await userEvent.click(await screen.findByRole('button', { name: 'New event' }));

      await userEvent.click(screen.getByRole('button', { name: 'Create event' }));

      expect(screen.getByLabelText('Event code')).toHaveAccessibleDescription('Event code is required');
      expect(screen.getByLabelText('Starts at')).toHaveAccessibleDescription('Start date and time is required');
      expect(screen.getByLabelText('Ends at')).toHaveAccessibleDescription('End date and time is required');
      expect(screen.getByLabelText('Seats available')).toHaveAccessibleDescription('Seats available is required');
      expect(client.post).not.toHaveBeenCalled();
    });

    it('will not create an event that ends before it starts', async () => {
      const client = renderAdmin(adminWithEvents(ROCK));
      await userEvent.click(await screen.findByRole('button', { name: 'New event' }));

      await fillNewEvent();
      fireEvent.change(screen.getByLabelText('Ends at'), { target: { value: '2031-05-10T18:00' } });
      await userEvent.click(screen.getByRole('button', { name: 'Create event' }));

      expect(screen.getByLabelText('Ends at')).toHaveAccessibleDescription('End must be after the start');
      expect(client.post).not.toHaveBeenCalled();
    });

    it('shows a duplicate event code on the code field', async () => {
      const client = adminWithEvents(ROCK);
      client.post.mockRejectedValue(new ApiError(409, 'An event with code FILM-2031 already exists'));
      renderAdmin(client);
      await userEvent.click(await screen.findByRole('button', { name: 'New event' }));

      await fillNewEvent();
      await userEvent.click(screen.getByRole('button', { name: 'Create event' }));

      expect(await screen.findByText('An event with code FILM-2031 already exists')).toBeInTheDocument();
      expect(screen.getByLabelText('Event code')).toHaveAccessibleDescription(
        'An event with code FILM-2031 already exists',
      );
    });
  });

  describe('editing an event', () => {
    it('opens the form filled in and saves only what changed', async () => {
      const client = adminWithEvents(ROCK);
      client.put.mockResolvedValue({ event: { ...ROCK, name: 'Rock Night Live' } });
      renderAdmin(client);

      await userEvent.click(await screen.findByRole('button', { name: 'Edit Rock Night' }));
      const form = dialog('Edit Rock Night');
      expect(within(form).getByLabelText('Event code')).toHaveValue('ROCK-2031');
      expect(within(form).getByLabelText('Seats available')).toHaveValue(42);
      expect(within(form).getByLabelText('Ends at')).toHaveValue(toDateTimeLocal(ROCK.endsAt));

      const name = within(form).getByLabelText('Name');
      await userEvent.clear(name);
      await userEvent.type(name, 'Rock Night Live');
      await userEvent.click(within(form).getByRole('button', { name: 'Save changes' }));

      expect(client.put).toHaveBeenCalledWith('/events/1', { name: 'Rock Night Live' });
      expect(await within(row('ROCK-2031')).findByText('Rock Night Live')).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Rock Night Live updated');
    });

    it('keeps the sales figures, which the update response does not include', async () => {
      const client = adminWithEvents(ROCK);
      const plainEvent = makeEvent({ id: 1, eventCode: 'ROCK-2031', name: 'Rock Night Live', seatsAvailable: 42 });
      client.put.mockResolvedValue({ event: plainEvent });
      renderAdmin(client);

      await userEvent.click(await screen.findByRole('button', { name: 'Edit Rock Night' }));
      const name = screen.getByLabelText('Name');
      await userEvent.clear(name);
      await userEvent.type(name, 'Rock Night Live');
      await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

      expect(await within(row('ROCK-2031')).findByText('Rock Night Live')).toBeInTheDocument();
      expect(within(row('ROCK-2031')).getByText('5 / 47')).toBeInTheDocument();
      expect(within(row('ROCK-2031')).getByText('₹2,497.50')).toBeInTheDocument();
    });

    it('just closes when nothing was changed', async () => {
      const client = renderAdmin(adminWithEvents(ROCK));

      await userEvent.click(await screen.findByRole('button', { name: 'Edit Rock Night' }));
      await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));

      expect(client.put).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('row actions', () => {
    it('offers only Edit and Delete for each event; seats are changed from Edit', async () => {
      renderAdmin(adminWithEvents(ROCK));

      const rock = await screen.findByRole('row', { name: /ROCK-2031/ });

      expect(within(rock).getAllByRole('button').map((button) => button.textContent)).toEqual(['Edit', 'Delete']);
      expect(within(rock).queryByRole('button', { name: /add seats/i })).not.toBeInTheDocument();
    });
  });

  describe('deleting an event', () => {
    it('asks first, saying how many bookings go with it, then removes the row', async () => {
      const client = adminWithEvents(ROCK, JAZZ);
      client.delete.mockResolvedValue(null);
      renderAdmin(client);

      await userEvent.click(await screen.findByRole('button', { name: 'Delete Rock Night' }));
      const confirm = dialog('Delete Rock Night?');
      expect(confirm).toHaveTextContent("2 bookings (5 tickets) will be deleted with it. This can't be undone.");
      await userEvent.click(within(confirm).getByRole('button', { name: 'Delete event' }));

      expect(client.delete).toHaveBeenCalledWith('/events/1');
      expect(await screen.findByRole('status')).toHaveTextContent('Rock Night deleted');
      expect(screen.queryByRole('row', { name: /ROCK-2031/ })).not.toBeInTheDocument();
      expect(row('JAZZ-2031')).toBeInTheDocument();
    });

    it('says so when nobody has booked the event yet', async () => {
      renderAdmin(adminWithEvents(JAZZ));

      await userEvent.click(await screen.findByRole('button', { name: 'Delete Jazz Brunch' }));

      expect(dialog('Delete Jazz Brunch?')).toHaveTextContent("Nobody has booked it yet. This can't be undone.");
    });

    it('uses the singular for a single booking and ticket', async () => {
      renderAdmin(adminWithEvents(makeManagedEvent({ id: 5, name: 'Solo Show', ticketsSold: 1, confirmedBookings: 1 })));

      await userEvent.click(await screen.findByRole('button', { name: 'Delete Solo Show' }));

      expect(dialog('Delete Solo Show?')).toHaveTextContent('1 booking (1 ticket) will be deleted with it.');
    });

    it('keeps the event and explains when the delete fails', async () => {
      const client = adminWithEvents(ROCK);
      client.delete.mockRejectedValue(new ApiError(404, 'Event not found'));
      renderAdmin(client);

      await userEvent.click(await screen.findByRole('button', { name: 'Delete Rock Night' }));
      await userEvent.click(screen.getByRole('button', { name: 'Delete event' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Event not found');
      expect(dialog('Delete Rock Night?')).toBeInTheDocument();
      expect(row('ROCK-2031')).toBeInTheDocument();
    });
  });
});
