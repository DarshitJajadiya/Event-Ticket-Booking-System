# Test Report

Last run: 2026-12-13 on Windows 11, Node.js 22.15.0, PostgreSQL (local).

| Suite | Runner | Test files | Tests | Result |
|-------|--------|-----------:|------:|--------|
| Backend API | Jest 30 + Supertest | 20 | 270 | All passed |
| Frontend | Vitest 5 + React Testing Library | 17 | 133 | All passed |
| **Total** | | **37** | **403** | **All passed** |

## How to reproduce

```bash
# Backend: uses its own event_booking_system_test database, created automatically
cd backend
npm test                 # 270 tests
npm run test:coverage    # with coverage

# Frontend: runs in jsdom with a fake API client, so no server is needed
cd frontend
npm test                 # 133 tests
npm run test:coverage    # with coverage
npm run lint             # ESLint, including the React Hooks / React Compiler rules
```

## Coverage

| Suite | Statements | Branches | Functions | Lines |
|-------|-----------:|---------:|----------:|------:|
| Backend | 94.84% (698/736) | 86.26% (314/364) | 97.84% (136/139) | 95.74% (630/658) |
| Frontend | 94.76% (634/669) | 88.44% (375/424) | 97.64% (207/212) | 96.15% (550/572) |

## Backend: what is tested

The backend tests run against a real PostgreSQL test database, not mocks, so SQL, constraints,
transactions and row locks are all exercised.

| Area | Test files | Covers |
|------|-----------|--------|
| Database | `db/schema`, `db/seed` | Tables and constraints (unique codes and emails ignoring case, non-negative price and seats, an end time after the start, valid statuses); the admin seed is idempotent and promotes an existing account |
| Registration | `auth/register`, `auth/register.errors` | Validation, duplicate email (case-insensitive), password hashing, a `role` in the body can never create an admin, concurrent sign-ups with the same email |
| Sessions | `auth/login`, `auth/session` | Login, short-lived access token, refresh-token rotation, reuse of a revoked token revokes every session, logout |
| Account | `users/account` | Name change (trimmed, validated; email and role in the body are ignored); password change checks the current password, rejects a same/short/too-long new one, signs out every session and returns a working new session |
| Authorization | `middlewares/auth` | Missing, malformed and expired tokens (401); non-admins on admin routes (403) |
| Events | `events/list`, `events/search`, `events/create`, `events/update`, `events/delete` | Upcoming events only, soonest first; every search filter alone and combined; validation of every field; end must be after start, also when an update moves only one of the two; duplicate codes (409); partial updates; deleting removes its bookings |
| Bookings | `bookings/book`, `bookings/cancel`, `bookings/myBookings`, `bookings/addSeats` | Invalid and excessive ticket counts change nothing; sold-out and already-started events; total = price × tickets with exact NUMERIC maths; **concurrent bookings never oversell**; only the owner can cancel, only once and only before the start; seats return on cancel |
| Utilities | `utils/dates`, `utils/duration`, `app` | Date parsing, duration parsing, health check, unknown routes, invalid JSON |

## Frontend: what is tested

| Test file | Tests | Covers |
|-----------|------:|--------|
| `api/client` | 10 | JSON requests with cookies, Bearer header, the API's error format, network failures, one shared silent refresh on 401 with retry, sign-out when refresh fails, no refresh loop on `/auth` calls |
| `api/useApiQuery` | 5 | Loading/ready/error states, reload, local updates, and ignoring a slow response for an outdated search |
| `auth/AuthContext` | 12 | Session restore on load, login, register then auto sign-in, logout (also when offline), session expiry, profile and password changes |
| `pages/LoginPage`, `pages/RegisterPage` | 15 | Placeholders, single password entry with show/hide, client-side validation matching the API, server errors per field or as a toast, welcome toasts, redirect back to the requested page |
| `pages/ProfilePage` | 10 | Name editable and email read-only, save only when changed, current/new password with show/hide, same-password and wrong-current-password errors, success toasts |
| `toast/ToastContext` | 7 | Success vs error roles, closes after 4 seconds, pauses on hover, dismiss button, at most three at once |
| `routes/ProtectedRoute` | 5 | Loading state, redirect to sign-in, admin-only pages |
| `components/AppLayout` | 11 | Role-aware navigation, current page, mobile menu, account menu (Profile and Sign out, arrow keys, Escape, outside click), sign-out toast |
| `events/format`, `components/EventCard` | 11 | Prices, seats left, start–end schedule (one or two dates), sold-out and started events can't be booked |
| `components/BookingDialog` | 8 | Ticket stepper and live total, limits, server refusals, confirmation |
| `pages/EventsPage` | 9 | List, loading/empty/error states, search and combined filters, invalid price range, booking refreshes seats |
| `pages/BookingsPage` | 8 | Status badges, Cancel only when allowed, confirmation step, in-place update, server refusals |
| `events/eventForm`, `pages/AdminPage` | 20 | Event validation matching the API (including end after start), create/edit (only changed fields)/delete, only Edit and Delete per row, duplicate codes |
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
