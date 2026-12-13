# Event Booking System

A full-stack web application for discovering events, booking tickets, and managing reservations. The platform provides event management capabilities for administrators and a simple booking experience for users.

## Features

- User registration and authentication
- Secure login using JWT authentication
- Profile page to update your name and change your password
- Browse upcoming events
- Search and filter events
- Book tickets for available events, paying by UPI (simulated: see [Payment](#payment-simulated-upi))
- Seats are held for 10 minutes while you pay; unpaid holds expire and the seats go back on sale
- A ticket for every confirmed booking: a random ticket code and its QR code, shown in the app and in the confirmation email
- Confirmation email for every confirmed booking (Gmail SMTP, sent from a database-backed queue; saved as HTML files in development when SMTP is not set)
- View personal booking history
- Cancel eligible bookings
- Admin console for event management, including who booked each event (admins run events and do not book)
- Manage event details and available seats

## Technology Stack

**Frontend**
- React 19 (Vite)
- React Router 7
- Tailwind CSS v4

**Backend**
- Node.js
- Express.js
- RESTful APIs
- JWT Authentication

**Database**
- PostgreSQL

**Testing**
- Backend: Jest + Supertest against a real PostgreSQL test database
- Frontend: Vitest + React Testing Library

**Tools**
- Git
- GitHub
- Postman
- Visual Studio Code

## Project Structure

```text
Event-Booking-System/
│
├── backend/
├── frontend/
├── docs/
├── prompts/
│
├── README.md
├── TEST_REPORT.md
└── .gitignore
```

## Getting Started

### Prerequisites

Make sure you have the following installed:

- Node.js
- npm
- PostgreSQL
- Git

### Installation

Clone the repository:

```bash
git clone https://github.com/DarshitJajadiya/Event-Booking-System.git
```

Navigate to the project directory:

```bash
cd Event-Booking-System
```

### Backend Setup

```bash
cd backend
npm install
cp .env.example .env      # then set DB_PASSWORD, JWT_SECRET, the ADMIN_* values and (optionally) SMTP_*
npm run db:setup          # creates the database, applies migrations and creates the admin account
npm run dev               # starts the API on http://localhost:5000 with auto-reload
```

`npm run db:setup` runs two commands you can also run on their own:

- `npm run db:migrate`: creates the database if missing and applies pending migrations.
- `npm run db:seed`: creates the admin account from `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
  Registration only ever creates regular users, so this is how the admin is made. Running it again
  changes nothing; if a regular account already uses that email, it is promoted to admin.

Check it is running: `GET http://localhost:5000/api/health` returns `{ "status": "ok" }`.

To send confirmation emails, set `SMTP_USER` (your Gmail address) and `SMTP_PASS` (a Gmail
[app password](https://myaccount.google.com/apppasswords), which needs 2-Step Verification) in
`backend/.env`. Without them the app still works: in development each email is saved as an HTML
file in `backend/tmp/emails/` (the server logs the path), so you can open it in a browser and see
the ticket with its QR code. In production without SMTP, emails wait in the outbox and are sent
once email is configured. Never commit `.env`.

`npm run db:migrate` is safe to run repeatedly: it only applies migrations that have not run yet
(tracked in the `schema_migrations` table). `npm test` sets up its own `event_booking_system_test`
database automatically, so your development data is never touched.

#### Database schema

| Table      | Purpose | Key rules enforced by the database |
|------------|---------|-------------------------------------|
| `users`    | Accounts that can log in (`role` is `user` or `admin`) | Email unique (case-insensitive) |
| `events`   | Code, name, venue, category, start and end time, ticket price, seats available | Event code unique (case-insensitive); ends after it starts; price and seats never negative; known categories only |
| `bookings` | User, event, tickets, total price, booked at, status, payer UPI ID, hold expiry, UTR, paid at, ticket code | At least 1 ticket; status `pending_payment`, `confirmed`, `cancelled` or `expired`; `cancelled_at` set exactly when cancelled; a hold has a UPI ID and an expiry; UTR and paid-at go together; a UTR is used once; one open hold per user and event; every confirmed booking has a ticket code, and no two share one |
| `email_outbox` | Emails waiting to be sent: recipient, subject, text and HTML body, text to show as a QR code, status, attempts, last error | Status `pending`, `sent` or `failed` |

Migrations live in `backend/database/migrations/` as plain, numbered SQL files.

#### API

All errors share one shape: `{ "error": { "message": "...", "details": { "<field>": "..." } } }`.

| Method | Endpoint | Description | Responses |
|--------|----------|-------------|-----------|
| GET  | `/api/health` | Liveness check | 200 |
| POST | `/api/auth/register` | Register with `{ name, email, password }`. Every new account gets the `user` role. | 201 `{ user }`, 400 invalid input, 409 email already registered |
| POST | `/api/auth/login` | Log in with `{ email, password }`. Returns a short-lived access token and sets the refresh token cookie. | 200 `{ accessToken, user }`, 400 missing fields, 401 invalid email or password |
| POST | `/api/auth/refresh` | Uses the refresh cookie to issue a new access token, and rotates the refresh token. | 200 `{ accessToken, user }`, 401 missing, expired, revoked or reused token |
| POST | `/api/auth/logout` | Revokes the current refresh token and clears the cookie. | 204 |
| PATCH | `/api/users/me` | Change your name with `{ name }`. The email (your sign-in) and role cannot be changed; other fields are ignored. *Signed in.* | 200 `{ user }`, 400 invalid name |
| PUT | `/api/users/me/password` | Change your password with `{ currentPassword, newPassword }`. Signs out every session, then starts a new one for the caller (new access token and refresh cookie). *Signed in.* | 200 `{ accessToken, user }`, 400 wrong current password, invalid new password or same as current |
| GET | `/api/events` | Upcoming events, soonest first. *Signed in.* | 200 `{ events }` |
| GET | `/api/events/search` | Upcoming events filtered by `q` (part of the event name or the venue, up to 100 characters), `name`, `venue` (partial, case-insensitive), `category`, `from`/`to` (dates; a date-only `to` includes that day), `minPrice`/`maxPrice`. Filters combine. *Signed in.* | 200 `{ events }`, 400 invalid filter (including `q` over 100 characters) |
| POST | `/api/events` | Create an event with `{ eventCode, name, venue, category, startsAt, endsAt, ticketPrice, seatsAvailable }`. `startsAt` must be in the future and `endsAt` after it (ISO 8601 with a timezone). *Admin.* | 201 `{ event }`, 400 invalid input, 409 duplicate event code |
| PUT | `/api/events/:id` | Update the fields sent. Sending only one of `startsAt`/`endsAt` is checked against the stored other one. *Admin.* | 200 `{ event }`, 400 (including `endsAt` not after the start), 404, 409 duplicate event code |
| DELETE | `/api/events/:id` | Delete an event and its bookings. *Admin.* | 204, 404 |
| POST | `/api/events/:id/add-seats` | Add seats with `{ "seats": 50 }` (1 to 1,000,000) in one atomic update. *Admin.* The admin screen sets seats from Edit instead. | 200 `{ event }`, 400, 404 |
| POST | `/api/events/:id/book` | Hold seats with `{ "tickets": 2, "upiId": "name@bank" }`: the booking is `pending_payment` until paid, for 10 minutes or until the event starts, whichever is sooner (`expiresAt`). A free event needs no `upiId` and is `confirmed` at once, with its `ticketCode`. *Signed in, regular users only:* admins run events and do not book, so their bookings never distort the sales figures. | 201 `{ booking }`, 400 invalid count or UPI ID, more than seats available, or sold out, 403 admin, 404, 409 event already started or you already hold seats for it |
| POST | `/api/bookings/:id/pay` | Confirm your held booking with `{ "utr": "412345678901" }`, the UTR or transaction ID of the UPI payment (8–35 letters or digits). Issues the booking's `ticketCode` and queues the confirmation email. *Signed in.* | 200 `{ booking }`, 400 invalid UTR, 403 not your booking, 404, 409 already paid, cancelled, payment window closed, or UTR already used |
| GET | `/api/events/:id/bookings` | The event and everyone's bookings for it, newest first, each with the booker's `user: { id, name, email }`. Includes cancelled bookings and works for past events. *Admin.* | 200 `{ event, bookings }`, 404 |
| GET | `/api/admin/events?when=upcoming\|past` | Events with `ticketsSold`, `confirmedBookings` and `revenue`, counted from confirmed bookings only. `upcoming` (default) lists events not yet started, soonest first; `past` lists started events, most recent first. *Admin.* | 200 `{ events }`, 400 unknown `when` |
| GET | `/api/admin/summary` | Headline figures: `upcomingEvents`, `pastEvents`, and `ticketsSold`, `confirmedBookings` and `revenue` across every event (confirmed bookings only). *Admin.* | 200 `{ summary }` |
| GET | `/api/admin/bookings?status=&search=` | Every booking, newest first, with its `user` and `event`. `status` is `pending_payment`, `confirmed`, `cancelled` or `expired`; `search` matches the booker's name or email, the event's name or code, or the ticket code, ignoring case. *Admin.* | 200 `{ bookings }`, 400 unknown `status` or search over 100 characters |
| GET | `/api/bookings/me` | The signed-in user's bookings, newest first, with event details and `canCancel` and `canPay` flags. Holds that ran out are shown as `expired`. *Signed in.* | 200 `{ bookings }` |
| POST | `/api/bookings/:id/cancel` | Cancel your own booking, paid or held, before the event starts; its tickets return to the event. *Signed in.* | 200 `{ booking }`, 403 not your booking, 404, 409 already cancelled, expired or event started |

Event body (all fields required to create; any subset to update):

```json
{
  "eventCode": "ROCK-2027",
  "name": "Rock Night",
  "venue": "City Arena",
  "category": "concert",
  "startsAt": "2027-03-01T18:30:00Z",
  "ticketPrice": 499.5,
  "seatsAvailable": 100
}
```

- `eventCode`: 2–32 letters, digits, `-` or `_`; stored in upper case; unique regardless of letter case.
- `category`: `concert`, `conference`, `sports`, `theatre`, `comedy`, `workshop` or `other`.
- `startsAt`: ISO 8601 with a timezone, and in the future.
- `ticketPrice`: 0 or more, with at most 2 decimals.
- `seatsAvailable`: a whole number, 0 or more.

#### Booking rules and how they are enforced

| Rule | How |
|------|-----|
| Tickets are a whole number ≥ 1 and ≤ seats available; invalid requests change nothing | Validated before and inside the booking transaction; any failure rolls back |
| Past events cannot be booked | Start time checked inside the transaction |
| No overselling under concurrent bookings | The event row is locked (`SELECT … FOR UPDATE`) while seats are checked and reduced |
| Total price = ticket price at booking time × tickets | Calculated in SQL with exact `NUMERIC` arithmetic and stored on the booking |
| Only the booking's owner can cancel, only before the event starts, and only once | The booking row is locked while ownership, status and start time are checked; tickets return to the event in the same transaction |
| A hold that is not paid in time gives its seats back, exactly once | A background job (every 30 s), every booking for the event and My Bookings expire overdue holds with the event row locked; the status change and seat return share one transaction |
| A booking is paid once, and a UTR pays for one booking | The booking row is locked while paying; a unique index on `utr` rejects reuse, even under concurrent requests |
| No deadlocks between booking, paying, cancelling and expiry | Every change locks the event row first, then the booking row |

#### Payment (simulated UPI)

There is no payment gateway. Booking works like a UPI collect request:

1. The user picks tickets and enters **their UPI ID**. The seats are held for 10 minutes and the
   app says a payment request was sent.
2. The user pays from their UPI app and enters the **UTR** (12-digit UPI reference) or transaction
   ID. That confirms the booking.

The UTR is checked for format and reuse only, never with a bank, so a made-up UTR would be
accepted. This is a deliberate choice for a demo. A real deployment would swap step 2 for a
payment gateway's webhook (Razorpay, Cashfree and others offer UPI) without changing the hold and
expiry logic.

#### Emails

Confirmation emails are written to the `email_outbox` table in the same transaction that confirms
the booking, so a slow or failing mail server never holds up or undoes a booking. A background job
sends them every 15 seconds over SMTP (Nodemailer), locking each row with `FOR UPDATE SKIP LOCKED`
so two servers never send the same email. Failures are retried on later runs, up to 5 attempts.
Delivery is at least once: if the server stops between sending and recording, the email is sent
again.

The confirmation email is the user's ticket: the ticket code, its QR code, the event details (times
in IST), a link to My bookings and how to cancel. The QR code image is made when the email is sent
and attached inline (`cid:`), because Gmail and many other email apps block `data:` images. Without
SMTP in development, the mailer saves each email as an HTML file with the QR code embedded.

#### Tickets

A booking gets its ticket code when it is confirmed (paid, or free): 12 characters such as
`K7Q9-XWD3-M2PF`, from a cryptographically secure random source, without the easily confused 0, O,
1 and I. Booking ids are sequential and easy to guess, so the ticket carries this code instead. The
QR code holds just the ticket code. There is no scanner app: at the door, staff type the code (or
paste what a phone's QR scanner reads) into the All bookings search, which finds the booking and
shows its status. A cancelled booking keeps its code but shows as Cancelled.
#### Authentication flow

- **Access token:** a JWT (default lifetime 15 minutes, `ACCESS_TOKEN_EXPIRES_IN`). Send it as
  `Authorization: Bearer <accessToken>`. The frontend keeps it in memory only.
- **Refresh token:** a random value (default lifetime 7 days, `REFRESH_TOKEN_EXPIRES_IN`) in an
  `httpOnly` cookie limited to `/api/auth`, so page scripts cannot read it. Only its SHA-256 hash
  is stored in the database.
- **Rotation:** every refresh revokes the used token and issues a new one. If a revoked token is
  presented again, it may have been stolen, so all of that user's sessions are revoked.
- **Password change:** revokes every refresh token of the user (all devices) and issues a fresh
  session to the caller, so a stolen session cannot outlive the change. A wrong current password
  is a `400` on that field, not a `401`, because the caller is authenticated.
- **Protected routes:** require a valid access token (otherwise `401`). Admin-only routes also
  require the `admin` role (otherwise `403`).

### Frontend Setup

Start the backend first (see above), then in a second terminal:

```bash
cd frontend
npm install
npm run dev               # http://localhost:5173
```

Sign in with the admin account from `backend/.env` to manage events and see who booked them, or
register a new account to browse and book. Each role lands on its own home page: users on
`/events`, the admin on `/admin`.

The Vite dev server forwards `/api` to `http://localhost:5000`, so the browser sees a single origin
and the `SameSite=Strict` refresh cookie works without any CORS setup. To point it at another API,
set `VITE_API_PROXY_TARGET`. `npm run build` writes a production build to `frontend/dist`.

#### Pages

| Route | Who | What it does |
|-------|-----|--------------|
| `/login`, `/register` | Everyone | Sign in or create an account (password entered once, with a show/hide eye button). Fields are checked with the same rules as the API, and server errors show next to the field they belong to. |
| `/events` | Users | Upcoming events as cards (1 to 4 columns depending on screen width). One filter card: a single search box for the event name or venue, then category, date range and price. After a search, the Search button turns into Clear filters; changing any filter turns it back into Search. A search with no results offers Show all events. Sold-out and started events are marked and cannot be booked. Booking opens a step-by-step dialog: tickets (stepper and live total), your UPI ID (holds the seats, with a "payment request sent" toast), then the UTR, with a countdown for the time left. Once confirmed, the dialog shows the ticket with its QR code. |
| `/bookings` | Users | Your bookings with Awaiting payment / Confirmed / Cancelled / Expired / Past event badges. A held booking shows the time left and Complete payment; paying opens the ticket. A confirmed booking shows its ticket code and View ticket (the QR code), until the event ends. Cancel (after confirming) while the event has not started; the booking updates in place. |
| `/profile` | Signed in | Opened from the account menu (click your name, top right). Change your name (the email is shown but cannot be changed) and your password (current + new, each with a show/hide button). |
| `/admin` | Admin | Summary tiles (upcoming events, tickets sold, confirmed bookings, revenue across all events), then the events table (stacked cards on phones) with Upcoming and Past tabs, showing when each event runs, tickets sold of capacity (with a bar and a Sold out badge) and revenue. Past events are read-only. Create and edit with start and end date-times (only changed fields are sent; seats available is changed here too), and delete (the warning says how many bookings and tickets go with it). Each row links to its bookings. The admin's navigation shows only this console: admins don't book, so `/events` and `/bookings` redirect here. |
| `/admin/events/:id` | Admin | One event's details; tickets sold, seats left, confirmed bookings and revenue (confirmed bookings only); and every booking with the booker's name and email, tickets, amount, status, payment (UTR and payer UPI ID) and booking date. Export CSV downloads the list (for check-in). Works for past events too. |
| `/admin/bookings` | Admin | All bookings across events, newest first, with each event linked. Search by booker name or email, event name or code, or ticket code (for checking tickets at the door), filter by status, and export what is shown as CSV. Exported text that a spreadsheet would run as a formula is prefixed with `'`. |

#### How the frontend is organised

```text
frontend/src/
├── api/          client.js (fetch wrapper + silent token refresh), useApiQuery.js (loading/error/retry)
├── auth/         AuthContext (session state and account actions), form validation, shared form-submit hook
├── toast/        ToastProvider and useToast (success/error notifications)
├── routes/       ProtectedRoute (signed-in and admin-only routes)
├── pages/        Login, Register, Events, Bookings, Profile, Admin, AdminEvent, AdminBookings
├── components/   Layout, cards, dialogs, form fields (admin/ holds the admin dialogs, tables and stat tiles)
├── admin/        CSV building and file download for the admin exports
├── bookings/     UPI ID and UTR rules, the payment countdown
├── events/       formatting, search query building, event form rules
└── test/         test setup, fake API client, fixtures
```

- **Sessions:** the access token is kept in memory only. On page load the app asks
  `/api/auth/refresh` for a new one using the httpOnly cookie. When a request returns 401, the
  client refreshes once (concurrent requests share that refresh) and retries; if that fails, the
  user is signed out.
- **Feedback:** the result of every action (sign in, booking cancelled, event saved, a server
  refusal) appears as a toast that closes after 4 seconds, pauses while hovered or focused, and
  can be dismissed. Field-level problems still show next to their field, and a page that fails to
  load shows the reason with a "Try again" button.
- **Validation** runs in the browser with the same rules and messages as the API, for quick
  feedback. The server still validates everything.
- **Responsive and accessible:** designed mobile-first. The navbar collapses into a menu (the
  account menu stays visible and follows the menu-button keyboard pattern), dialogs
  become bottom sheets on phones, and the admin table becomes cards. Buttons are at least 44px tall.
  Form errors are linked to their fields, dialogs trap focus and close with Escape, and toasts are
  announced to screen readers (errors immediately, successes politely).
- **Design:** an original "Evently" brand (indigo and coral), named in `src/brand.js`. The layout uses common ticketing-site
  patterns such as event cards, search filters and a booking dialog. No other site's branding or
  assets are used.

## Testing

```bash
cd backend && npm test      # 407 tests against a separate PostgreSQL test database
cd frontend && npm test     # 234 tests with React Testing Library
```

Both suites have a `test:coverage` script. The frontend also has `npm run lint`. Results,
coverage and known gaps are in [TEST_REPORT.md](TEST_REPORT.md).

The project was built test-first (Red, Green, Refactor). The commit history shows most features
as a failing `test:` commit followed by a `feat:` commit that makes it pass, plus a separate
`refactor:` commit. In a few commits the tests and the code that passes them were committed
together.

## Documentation

The API, database schema, booking rules and authentication flow are documented in the
[Backend Setup](#backend-setup) section above. Test results are in [TEST_REPORT.md](TEST_REPORT.md).

## My AI Usage

**Tool:** Claude Code (Claude Opus 5.5) in VS Code, used throughout the project. Every
AI-assisted commit has a `Co-authored-by: Claude` trailer. The chat logs are in [`prompts/`](prompts/).

**How I used it**

- **Backend:** Claude drafted the failing tests for registration (validation, duplicate emails,
  password hashing, role escalation, concurrent sign-ups) and implemented the features against
  them. That covered registration, login with refresh-token rotation, role guards and the admin
  seed, event CRUD and search, and booking, cancelling and adding seats inside transactions with
  row locks. It also helped me debug a PostgreSQL parameter type error (`42P08`) in the booking insert.
- **Frontend:** for each feature (API client, authentication, events, bookings, admin) I asked
  Claude to write the failing tests first, reviewed them, and then had it write the code to make
  them pass. It also set up the Vite/Tailwind/Vitest project and later found duplicated loading
  logic across three pages, which became the `useApiQuery` refactor.
- **UPI payment and emails:** I described the flow I wanted (enter your UPI ID, get a "payment
  request sent" message, then confirm with the UTR) and chose to confirm on the UTR without admin
  checks, a 10-minute hold and Gmail for email. Claude proposed the seat-hold and email-outbox
  design, wrote the failing tests, then the migration, services, background jobs and the
  step-by-step booking dialog.
- **Docs:** Claude drafted this README's frontend section and TEST_REPORT.md from the actual test
  and coverage runs.

**What I did**

- Chose the stack and the order of work, and set the rules: tests before code, one commit per
  step in the brief's format, mobile-first design, and an original brand rather than a copy of an
  existing ticketing site.
- Reviewed the tests and code before every commit, ran the suites, and made every commit myself.
- Made the product decisions, for example that registration can never create an admin, that
  the admin is created by a seed script, and that payment is simulated with UPI ID and UTR.

**Reflection:** AI made it practical to cover edge cases I might have skipped, such as concurrent
bookings, refresh-token reuse and stale search responses, and to build an accessible, responsive
UI quickly. The trade-off is that I had to read everything carefully: code that passes its tests
can still have the wrong behaviour if the tests ask for the wrong thing, so the reviews of the
failing tests mattered most.

## License

This project is currently intended for educational and development purposes.