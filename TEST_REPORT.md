# Test Report

Last run: 2026-12-12 on Windows 11, Node.js 22.15.0, PostgreSQL (local).

| Suite | Runner | Test files | Tests | Result |
|-------|--------|-----------:|------:|--------|
| Backend API | Jest 30 + Supertest | 19 | 241 | All passed |
| Frontend | Vitest 5 + React Testing Library | 15 | 98 | All passed |
| **Total** | | **34** | **339** | **All passed** |

## How to reproduce

```bash
# Backend: uses its own event_booking_system_test database, created automatically
cd backend
npm test                 # 241 tests
npm run test:coverage    # with coverage

# Frontend: runs in jsdom with a fake API client, so no server is needed
cd frontend
npm test                 # 98 tests
npm run test:coverage    # with coverage
npm run lint             # ESLint, including the React Hooks / React Compiler rules
```

## Coverage

| Suite | Statements | Branches | Functions | Lines |
|-------|-----------:|---------:|----------:|------:|
| Backend | 94.57% (627/663) | 86.56% (290/335) | 97.56% (120/123) | 95.22% (558/586) |
| Frontend | 93.95% (513/546) | 89.37% (328/367) | 96.95% (159/164) | 95.71% (447/467) |

## Backend: what is tested

The backend tests run against a real PostgreSQL test database, not mocks, so SQL, constraints,
transactions and row locks are all exercised.

| Area | Test files | Covers |
|------|-----------|--------|
| Database | `db/schema`, `db/seed` | Tables and constraints (unique codes and emails ignoring case, non-negative price and seats, valid statuses); the admin seed is idempotent and promotes an existing account |
| Registration | `auth/register`, `auth/register.errors` | Validation, duplicate email (case-insensitive), password hashing, a `role` in the body can never create an admin, concurrent sign-ups with the same email |
| Sessions | `auth/login`, `auth/session` | Login, short-lived access token, refresh-token rotation, reuse of a revoked token revokes every session, logout |
| Authorization | `middlewares/auth` | Missing, malformed and expired tokens (401); non-admins on admin routes (403) |
| Events | `events/list`, `events/search`, `events/create`, `events/update`, `events/delete` | Upcoming events only, soonest first; every search filter alone and combined; validation of every field; duplicate codes (409); partial updates; deleting removes its bookings |
| Bookings | `bookings/book`, `bookings/cancel`, `bookings/myBookings`, `bookings/addSeats` | Invalid and excessive ticket counts change nothing; sold-out and already-started events; total = price × tickets with exact NUMERIC maths; **concurrent bookings never oversell**; only the owner can cancel, only once and only before the start; seats return on cancel |
| Utilities | `utils/dates`, `utils/duration`, `app` | Date parsing, duration parsing, health check, unknown routes, invalid JSON |

## Frontend: what is tested

| Test file | Tests | Covers |
|-----------|------:|--------|
| `api/client` | 9 | JSON requests with cookies, Bearer header, the API's error format, network failures, one shared silent refresh on 401 with retry, sign-out when refresh fails, no refresh loop on `/auth` calls |
| `api/useApiQuery` | 5 | Loading/ready/error states, reload, local updates, and ignoring a slow response for an outdated search |
| `auth/AuthContext` | 9 | Session restore on load, login, register then auto sign-in, logout (also when offline), session expiry |
| `pages/LoginPage`, `pages/RegisterPage` | 12 | Client-side validation matching the API, server errors shown per field, redirect back to the requested page |
| `routes/ProtectedRoute` | 5 | Loading state, redirect to sign-in, admin-only pages |
| `components/AppLayout` | 6 | Role-aware navigation, current page, mobile menu, sign-out |
| `events/format`, `components/EventCard` | 8 | Prices, seats left, sold-out and started events can't be booked |
| `components/BookingDialog` | 8 | Ticket stepper and live total, limits, server refusals, confirmation |
| `pages/EventsPage` | 9 | List, loading/empty/error states, search and combined filters, invalid price range, booking refreshes seats |
| `pages/BookingsPage` | 8 | Status badges, Cancel only when allowed, confirmation step, in-place update, server refusals |
| `events/eventForm`, `pages/AdminPage` | 18 | Event validation matching the API, create/edit (only changed fields)/add seats/delete, duplicate codes |
| `App` | 1 | A visitor without a session lands on the sign-in page |

Tests query the page the way users do (roles, labels, accessible names), so they also check
that forms, dialogs and error messages are accessible.

## Known gaps

- **No end-to-end browser tests.** Frontend tests use a fake API client, and backend tests call
  the API directly. No automated test runs the two together in a real browser.
- **Responsive layout is not tested automatically.** jsdom does not apply CSS, so layouts at
  phone, tablet and desktop widths have to be checked by hand.
- **Lower coverage spots:** `backend/src/db/migrator.js` (44% lines: its create-database and error
  paths run only from the CLI) and `frontend/src/components/Modal.jsx` (67% lines: keyboard focus
  trapping with Tab is not tested).
