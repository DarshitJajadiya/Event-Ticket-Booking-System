import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EventCard from './EventCard';
import { formatEventSchedule } from '../events/format';
import { asRendered } from '../test/utils';
import { makeEvent } from '../test/fixtures';

describe('EventCard', () => {
  it('shows what a buyer needs to decide: name, date, venue, category, price and seats left', () => {
    const event = makeEvent();
    render(<EventCard event={event} onBook={() => {}} />);

    expect(screen.getByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.getByText(asRendered(formatEventSchedule(event.startsAt, event.endsAt)))).toBeInTheDocument();
    expect(screen.getByText('City Arena')).toBeInTheDocument();
    expect(screen.getByText('Concert')).toBeInTheDocument();
    expect(screen.getByText('₹499.50')).toBeInTheDocument();
    expect(screen.getByText('42 seats left')).toBeInTheDocument();
  });

  it('calls onBook with the event when Book is pressed', async () => {
    const event = makeEvent();
    const onBook = vi.fn();
    render(<EventCard event={event} onBook={onBook} />);

    await userEvent.click(screen.getByRole('button', { name: 'Book tickets for Rock Night' }));

    expect(onBook).toHaveBeenCalledWith(event);
  });

  it('marks a sold-out event and disables booking', () => {
    render(<EventCard event={makeEvent({ seatsAvailable: 0 })} onBook={() => {}} />);

    expect(screen.getByText('Sold out')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Book tickets for Rock Night' })).toBeDisabled();
  });

  it('marks an event that has already started and disables booking', () => {
    render(<EventCard event={makeEvent({ startsAt: '2020-01-01T10:00:00.000Z' })} onBook={() => {}} />);

    expect(screen.getByText('Started')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Book tickets for Rock Night' })).toBeDisabled();
  });
});
