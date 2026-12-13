import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router';
import { ApiError } from '../api/client';
import EventsPage from './EventsPage';
import { makeEvent, makeHeldBooking } from '../test/fixtures';
import { renderWithRoutes, signedInClient } from '../test/utils';

const ROCK = makeEvent({ id: 1, name: 'Rock Night', category: 'concert', seatsAvailable: 42 });
const JAZZ = makeEvent({ id: 2, name: 'Jazz Brunch', category: 'concert', venue: 'Blue Room' });

function renderEvents(client) {
  renderWithRoutes(<Route path="/events" element={<EventsPage />} />, { client, route: '/events' });
  return client;
}

function clientWithEvents(...responses) {
  const client = signedInClient();
  responses.forEach((response) => client.get.mockResolvedValueOnce(response));
  return client;
}

const searchButton = () => screen.getByRole('button', { name: 'Search' });

describe('EventsPage', () => {
  it('lists the upcoming events with a count', async () => {
    const client = renderEvents(clientWithEvents({ events: [ROCK, JAZZ] }));

    expect(await screen.findByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Jazz Brunch' })).toBeInTheDocument();
    expect(screen.getByText('2 events')).toBeInTheDocument();
    expect(client.get).toHaveBeenCalledWith('/events');
  });

  it('shows a loading state until the events arrive', async () => {
    const client = signedInClient();
    client.get.mockReturnValue(new Promise(() => {}));
    renderEvents(client);

    expect(await screen.findByRole('status')).toHaveTextContent(/loading events/i);
  });

  it('says so when there are no events', async () => {
    renderEvents(clientWithEvents({ events: [] }));

    expect(await screen.findByText(/no events match/i)).toBeInTheDocument();
  });

  it('shows an error with a way to try again', async () => {
    const client = signedInClient();
    client.get
      .mockRejectedValueOnce(new ApiError(0, 'Unable to reach the server.'))
      .mockResolvedValueOnce({ events: [ROCK] });
    renderEvents(client);

    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to reach the server.');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
  });

  it('searches by name', async () => {
    const client = renderEvents(clientWithEvents({ events: [ROCK, JAZZ] }, { events: [JAZZ] }));
    await screen.findByRole('heading', { name: 'Rock Night' });

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search events' }), 'jazz');
    await userEvent.click(searchButton());

    expect(client.get).toHaveBeenLastCalledWith('/events/search?name=jazz');
    expect(await screen.findByText('1 event')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Rock Night' })).not.toBeInTheDocument();
  });

  it('combines every filter that has a value into one search', async () => {
    const client = renderEvents(clientWithEvents({ events: [ROCK] }, { events: [ROCK] }));
    await screen.findByRole('heading', { name: 'Rock Night' });

    await userEvent.type(screen.getByLabelText('Venue'), 'arena');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'concert');
    await userEvent.type(screen.getByLabelText('From'), '2031-03-01');
    await userEvent.type(screen.getByLabelText('To'), '2031-03-31');
    await userEvent.type(screen.getByLabelText('Min price'), '100');
    await userEvent.type(screen.getByLabelText('Max price'), '600');
    await userEvent.click(searchButton());

    expect(client.get).toHaveBeenLastCalledWith(
      '/events/search?venue=arena&category=concert&from=2031-03-01&to=2031-03-31&minPrice=100&maxPrice=600',
    );
  });

  it('catches an impossible price range before searching', async () => {
    const client = renderEvents(clientWithEvents({ events: [ROCK] }));
    await screen.findByRole('heading', { name: 'Rock Night' });

    await userEvent.type(screen.getByLabelText('Min price'), '500');
    await userEvent.type(screen.getByLabelText('Max price'), '100');
    await userEvent.click(searchButton());

    expect(screen.getByLabelText('Max price')).toHaveAccessibleDescription('Max price must not be below min price');
    expect(client.get).toHaveBeenCalledTimes(1);
  });

  it('clears the filters and shows every upcoming event again', async () => {
    const client = renderEvents(clientWithEvents({ events: [ROCK, JAZZ] }, { events: [JAZZ] }, { events: [ROCK, JAZZ] }));
    await screen.findByRole('heading', { name: 'Rock Night' });
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search events' }), 'jazz');
    await userEvent.click(searchButton());
    await screen.findByText('1 event');

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(screen.getByRole('searchbox', { name: 'Search events' })).toHaveValue('');
    expect(client.get).toHaveBeenLastCalledWith('/events');
    expect(await screen.findByText('2 events')).toBeInTheDocument();
  });

  it('books from a card and refreshes the seats left once they are held for payment', async () => {
    const client = clientWithEvents(
      { events: [ROCK] },
      { events: [{ ...ROCK, seatsAvailable: 41 }] },
    );
    client.post.mockResolvedValue({ booking: makeHeldBooking({ tickets: 1, totalPrice: 499.5 }) });
    renderEvents(client);
    await screen.findByText('42 seats left');

    await userEvent.click(screen.getByRole('button', { name: 'Book tickets for Rock Night' }));
    const dialog = screen.getByRole('dialog', { name: 'Book Rock Night' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Continue' }));
    await userEvent.type(within(dialog).getByLabelText('Your UPI ID'), 'asha@okaxis');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Send payment request' }));
    await within(dialog).findByLabelText('UTR or transaction ID');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText('41 seats left')).toBeInTheDocument();
  });
});
