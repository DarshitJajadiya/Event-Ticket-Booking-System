import { downloadCsv } from './download';

describe('downloadCsv', () => {
  beforeEach(() => {
    // jsdom has no object URLs.
    URL.createObjectURL = vi.fn(() => 'blob:csv-1');
    URL.revokeObjectURL = vi.fn();
  });

  it('saves the text as a CSV file with the given name, then releases the URL', () => {
    let clicked;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() {
      clicked = { href: this.getAttribute('href'), download: this.download, attached: document.body.contains(this) };
    });

    downloadCsv('rock-bookings.csv', 'a,b');

    const blob = URL.createObjectURL.mock.calls[0][0];
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('text/csv;charset=utf-8');
    expect(clicked).toEqual({ href: 'blob:csv-1', download: 'rock-bookings.csv', attached: true });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:csv-1');
    expect(document.querySelector('a[download]')).toBeNull();
  });
});
