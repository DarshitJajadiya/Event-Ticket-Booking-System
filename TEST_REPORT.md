# Test Report

Last run: 2026-12-13 on Windows 11, Node.js 22.15.0, PostgreSQL (local).

| Suite | Runner | Test files | Tests | Result |
|-------|--------|-----------:|------:|--------|
| Backend API | Jest 30 + Supertest | 30 | 407 | All passed |
| Frontend | Vitest 5 + React Testing Library | 26 | 234 | All passed |
| **Total** | | **56** | **641** | **All passed** |

## How to reproduce

```bash
# Backend: uses its own event_booking_system_test database, created automatically
cd backend
npm test                 # 407 tests
npm run test:coverage    # with coverage

# Frontend: runs in jsdom with a fake API client, so no server is needed
cd frontend
npm test                 # 234 tests
npm run test:coverage    # with coverage
npm run lint             # ESLint, including the React Hooks / React Compiler rules
```

## Coverage

| Suite | Statements | Branches | Functions | Lines |
|-------|-----------:|---------:|----------:|------:|
| Backend | 95.76% (995/1039) | 85.20% (426/500) | 98.06% (203/207) | 96.75% (894/924) |
| Frontend | 96.28% (881/915) | 91.45% (546/597) | 98.66% (295/299) | 97.20% (764/786) |

## Backend: what is tested

The backend tests run against a real PostgreSQL test database, not mocks, so SQL, constraints,
transactions and row locks are all exercised.

| Area | Test files | Covers |
|------|-----------|--------|
| Database | `db/schema`, `db/seed` | Tables and constraints (unique codes and emails ignoring case, non-negative price and seats, an end time after the start, valid statuses, hold and payment fields, a UTR used once, one open hold per user and event, a ticket code on every confirmed booking and never reused, the email outbox); the admin seed is idempotent and promotes an existing account |
| Registration | `auth/register`, `auth/register.errors` | Validation, duplicate email (case-insensitive), password hashing, a `role` in the body can never create an admin, concurrent sign-ups with the same email |
| Sessions | `auth/login`, `auth/session` | Login, short-lived access token, refresh-token rotation, reuse of a revoked token revokes every session, logout |
| Account | `users/account` | Name change (trimmed, validated; email and role in the body are ignored); password change checks the current password, rejects a same/short/too-long new one, signs out every session and returns a working new session |
| Authorization | `middlewares/auth` | Missing, malformed and expired tokens (401); non-admins on admin routes (403) |
| Events | `events/list`, `events/search`, `events/create`, `events/update`, `events/delete` | Upcoming events only, soonest first; one search (`q`) over the event name or venue, combined with other filters, blank ignored, `%`/`_` literal, at most 100 characters; every search filter alone and combined; validation of every field; end must be after start, also when an update moves only one of the two; duplicate codes (409); partial updates; deleting removes its bookings |
| Bookings | `bookings/book`, `bookings/cancel`, `bookings/myBookings`, `bookings/addSeats` | Invalid and excessive ticket counts and invalid UPI IDs change nothing; a booking holds the seats for 10 minutes (or until the event starts); one open hold per user and event, also for two requests at once; free events are confirmed at once with no UPI ID and get a ticket code, while a hold has none; sold-out and already-started events; total = price × tickets with exact NUMERIC maths; **concurrent bookings never oversell**; admins cannot book (403, nothing changes); only the owner can cancel, held or paid, only once and only before the start; seats return on cancel; expired holds cannot be cancelled |
| Payment | `bookings/pay`, `bookings/holds` | A valid UTR (or transaction ID) confirms the booking, issues a unique ticket code (kept if paid again) and queues the confirmation email with it; invalid UTRs (400); a UTR used before, an already paid, cancelled or expired booking (409); **two payments at once confirm once**; only the owner can pay; a hold that ran out is released when someone tries to pay it; the expiry sweep returns seats once, across events, even when two sweeps run at once; overdue holds are released before the next booking and shown as expired in My Bookings |
| Email | `email/outbox`, `email/templates`, `email/mailer` | Emails are queued as pending, sent oldest first and marked sent, never sent twice (also with two workers at once); a failure is recorded and retried, then marked failed after 5 attempts; the QR code text survives the queue; the confirmation email's content (ticket code, inline QR image by `cid`, what to show at the entrance, My bookings link, Indian time labelled IST, rupees, free bookings, HTML escaped); SMTP when configured, else HTML files with the QR code embedded (development), else none; the QR code goes as an inline PNG attachment |
| Admin views | `events/eventBookings`, `admin/events`, `admin/summary`, `admin/bookings` | Who booked an event (name and email, never the password hash), including cancelled bookings and past events; events with tickets sold, confirmed bookings and revenue counted from confirmed bookings only, upcoming or past; totals across all events; every booking filtered by status and searched by booker, event or ticket code (case-insensitive, `%` and `_` matched literally); invalid filters (400); regular users (403) |
| Utilities | `utils/dates`, `utils/duration`, `utils/ticketCode`, `app` | Date parsing, duration parsing, ticket codes (format, no look-alike characters, unique), health check, unknown routes, invalid JSON |

## Frontend: what is tested

| Test file | Tests | Covers |
|-----------|------:|--------|
| `api/client` | 10 | JSON requests with cookies, Bearer header, the API's error format, network failures, one shared silent refresh on 401 with retry, sign-out when refresh fails, no refresh loop on `/auth` calls |
| `api/useApiQuery` | 5 | Loading/ready/error states, reload, local updates, and ignoring a slow response for an outdated search |
| `auth/AuthContext` | 12 | Session restore on load, login, register then auto sign-in, logout (also when offline), session expiry, profile and password changes |
| `pages/LoginPage`, `pages/RegisterPage` | 17 | Placeholders, single password entry with show/hide, client-side validation matching the API, server errors per field or as a toast, welcome toasts, redirect back to the requested page, admins land on the admin console |
| `pages/ProfilePage` | 10 | Name editable and email read-only, save only when changed, current/new password with show/hide, same-password and wrong-current-password errors, success toasts |
| `toast/ToastContext` | 7 | Success vs error roles, closes after 4 seconds, pauses on hover, dismiss button, at most three at once |
| `routes/ProtectedRoute`, `routes/redirect` | 11 | Loading state, redirect to sign-in, each role's home page, admins kept out of booking pages and users out of admin pages |
| `components/AppLayout` | 12 | Role-aware navigation (admins see only Manage events and All bookings), logo to the user's home page, current page, mobile menu, account menu (Profile and Sign out, arrow keys, Escape, outside click), sign-out toast |
| `events/format`, `components/EventCard` | 11 | Prices, seats left, start–end schedule (one or two dates), sold-out and started events can't be booked |
| `components/BookingDialog` | 17 | Ticket stepper and live total, limits; UPI ID step (validation, back, server errors per field); the "payment request sent" toast and seat-hold countdown; UTR step (validation, server refusal beside the field, closed payment window); confirmation with the ticket and its QR code; free events skip payment |
| `bookings/payment`, `bookings/useCountdown` | 24 | UPI ID and UTR rules matching the API, the m:ss countdown, a timer that stops at zero |
| `events/search` | 10 | Search path from the filters (`q` for event or venue, fixed order, blanks dropped), whether any filter is set, whether the form still matches the search shown, date and price range rules |
| `pages/EventsPage` | 13 | List, loading/empty/error states; one box searching event or venue (button or Enter); combined filters; invalid price range; Search turns into Clear filters after a search and back when a filter changes; Clear resets every field; Show all events when nothing matches; holding seats refreshes the seats left |
| `components/TicketPass` | 2 | Ticket code as text and as a QR code (an accessible image), with what to show at the entrance |
| `pages/BookingsPage` | 15 | Status badges (including Awaiting payment and Expired), time left to pay, Complete payment with a UTR then the ticket opens, ticket code and View ticket on confirmed bookings until the event ends (none for cancelled, expired or held), UTR shown on paid bookings, Cancel only when allowed, confirmation step, in-place update, server refusals |
| `events/eventForm` | 9 | Event validation matching the API, including end after start |
| `pages/AdminPage` | 25 | Summary tiles (refreshed after a delete, hidden if they fail to load); Upcoming and Past tabs, past events read-only; tickets sold of capacity, Sold out badge and revenue; create/edit (only changed fields, sales figures kept)/delete with the number of bookings and tickets it removes; duplicate codes; link to each event's bookings |
| `pages/AdminEventPage` | 9 | Event details, who booked (name, email, tickets, amount, status, date), totals over confirmed bookings only, CSV export, empty/loading/error states |
| `pages/AdminBookingsPage` | 8 | Every booking with its ticket code, its event linked and its payment (UTR, payer UPI ID), search and every status in the filter, CSV export of what is shown, empty/loading/error states |
| `admin/csv`, `admin/download` | 6 | CSV quoting and line endings, formula-like text neutralised (CSV injection), booking columns (with the ticket code), the file download |
| `App` | 1 | A visitor without a session lands on the sign-in page |

Tests query the page the way users do (roles, labels, accessible names), so they also check
that forms, dialogs and error messages are accessible.

## Known gaps

- **Email delivery is not tested against a real SMTP server.** The outbox is tested with a fake
  mailer; sending through Gmail has to be checked by hand with real credentials.
- **The background job timers are not tested.** The work they run (expiring holds, sending
  emails) is tested directly.
- **No end-to-end browser tests.** Frontend tests use a fake API client, and backend tests call
  the API directly. No automated test runs the two together in a real browser.
- **CSV downloads are not tested in a real browser.** jsdom has no object URLs, so the download
  test stubs them; the CSV text itself is tested in full.
- **Responsive layout is not tested automatically.** jsdom does not apply CSS, so layouts at
  phone, tablet and desktop widths have to be checked by hand.
- **Lower coverage spots:** `backend/src/db/migrator.js` (45% lines: its create-database and error
  paths run only from the CLI) and `frontend/src/components/Modal.jsx` (67% lines: keyboard focus
  trapping with Tab is not tested).
