import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { ApiError } from '../api/client';
import AdminPage from './AdminPage';
import { toDateTimeLocal } from '../events/eventForm';
import { formatEventSchedule } from '../events/format';
import { makeEvent } from '../test/fixtures';
import { ADMIN, asRendered, renderWithRoutes, signedInClient } from '../test/utils';

const ROCK = makeEvent({ id: 1, eventCode: 'ROCK-2031', name: 'Rock Night', seatsAvailable: 42 });
const JAZZ = makeEvent({ id: 2, eventCode: 'JAZZ-2031', name: 'Jazz Brunch', venue: 'Blue Room', ticketPrice: 0 });

function renderAdmin(client) {
  renderWithRoutes(<Route path="/admin" element={<AdminPage />} />, { client, route: '/admin' });
  return client;
}

function adminWithEvents(...events) {
  const client = signedInClient(ADMIN);
  client.get.mockResolvedValue({ events });
  return client;
}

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
    it('lists every upcoming event with its code, venue, price and seats', async () => {
      const client = renderAdmin(adminWithEvents(ROCK, JAZZ));

      await screen.findByRole('heading', { name: 'Manage events' });
      const rock = await screen.findByRole('row', { name: /ROCK-2031/ });
      expect(client.get).toHaveBeenCalledWith('/events');
      expect(within(rock).getByText('Rock Night')).toBeInTheDocument();
      expect(within(rock).getByText('City Arena')).toBeInTheDocument();
      expect(within(rock).getByText('₹499.50')).toBeInTheDocument();
      expect(within(rock).getByText('42')).toBeInTheDocument();
      expect(within(rock).getByText(asRendered(formatEventSchedule(ROCK.startsAt, ROCK.endsAt)))).toBeInTheDocument();
      expect(within(row('JAZZ-2031')).getByText('Free')).toBeInTheDocument();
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
      const client = signedInClient(ADMIN);
      let resolve;
      client.get.mockReturnValue(new Promise((r) => { resolve = r; }));
      renderAdmin(client);

      expect(await screen.findByRole('status')).toHaveTextContent(/loading events/i);
      resolve({ events: [] });
      expect(await screen.findByText(/no upcoming events/i)).toBeInTheDocument();
    });

    it('shows an error with a way to try again', async () => {
      const client = signedInClient(ADMIN);
      client.get
        .mockRejectedValueOnce(new ApiError(0, 'Unable to reach the server.'))
        .mockResolvedValueOnce({ events: [ROCK] });
      renderAdmin(client);

      expect(await screen.findByRole('alert')).toHaveTextContent('Unable to reach the server.');
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

      expect(await screen.findByRole('row', { name: /ROCK-2031/ })).toBeInTheDocument();
    });
  });

  describe('creating an event', () => {
    it('sends the new event and adds it to the table', async () => {
      const client = adminWithEvents(ROCK);
      const created = makeEvent({ id: 9, eventCode: 'FILM-2031', name: 'Film Festival', venue: 'Grand Cinema' });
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
      expect(await screen.findByRole('row', { name: /FILM-2031/ })).toBeInTheDocument();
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
    it('asks first, warns that bookings go too, then removes the row', async () => {
      const client = adminWithEvents(ROCK, JAZZ);
      client.delete.mockResolvedValue(null);
      renderAdmin(client);

      await userEvent.click(await screen.findByRole('button', { name: 'Delete Rock Night' }));
      const confirm = dialog('Delete Rock Night?');
      expect(confirm).toHaveTextContent(/bookings for this event will be deleted too/i);
      await userEvent.click(within(confirm).getByRole('button', { name: 'Delete event' }));

      expect(client.delete).toHaveBeenCalledWith('/events/1');
      expect(await screen.findByRole('status')).toHaveTextContent('Rock Night deleted');
      expect(screen.queryByRole('row', { name: /ROCK-2031/ })).not.toBeInTheDocument();
      expect(row('JAZZ-2031')).toBeInTheDocument();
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
