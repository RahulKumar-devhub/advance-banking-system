# Advance Banking System — Backend, Customer Panel, Admin Panel

## Architecture

| Part | File | What it does |
|---|---|---|
| Customer panel | `index.html` (+ `api-client.js`) | Reference-style banking app: login, balance card, Add/Send/Pay, statement, chart. Demo mode (localStorage) when no backend URL is set; Connected mode when `ADVANCE_BANK_API_BASE` points to the API. |
| Admin panel | `admin.html` | Staff-only: admin login, stats (customers, accounts, total deposits, transactions, fraud alerts), customer list + detail drawer, all transactions, flagged review, freeze/unfreeze. Same black/pink design language. Demo data until backend is live. |
| Backend API | `server/` (Node + Express + MongoDB/Mongoose) | JWT auth, bcrypt PIN/password hashing, atomic transfer debit, fraud rules, role-protected admin APIs. |
| C++ version | `main.cpp` | Console OOP original. |

## API list

Customer: `POST /api/auth/register`, `POST /api/auth/login` (account+PIN or email+password),
`GET /api/profile`, `POST /api/accounts`, `POST /api/deposit`, `POST /api/withdraw`,
`POST /api/transfer`, `GET /api/statement`, `GET /api/search?q=` (balance masked).

Admin (role-protected): `POST /api/admin/login`, `GET /api/admin/stats`,
`GET /api/admin/customers`, `GET /api/admin/customers/:id`, `GET /api/admin/transactions?flagged=1`,
`POST /api/admin/accounts/:id/freeze`, `POST /api/admin/accounts/:id/unfreeze`,
`POST /api/admin/transactions/:id/review`.

Fraud rules (same as C++): amount > ₹50,000; debit > 80% of balance; 5+ transactions in 10 minutes → flagged for admin review.

## Run backend locally

```bash
cd server
npm install
cp .env.example .env   # set MONGODB_URI, JWT_SECRET, ADMIN_PASSWORD
npm run seed           # Rahul 501002345678/PIN 1234, Priya, admin
npm start              # http://localhost:5000/api/health
npm test               # API tests (in-memory MongoDB)
```

Then set `window.ADVANCE_BANK_API_BASE = 'http://localhost:5000'` before `api-client.js`
loads (or edit the default in `api-client.js`) to switch the frontend from Demo to Connected.

## Deploy (free)

1. MongoDB Atlas free cluster → copy connection string.
2. Render → New Web Service from this repo (`render.yaml` included) → set `MONGODB_URI` and `ADMIN_PASSWORD`.
3. Run seed once (Render shell or locally with the Atlas URI).
4. Put the Render URL into `api-client.js` (`ADVANCE_BANK_API_BASE`) and redeploy GitHub Pages.

## Demo credentials (seed)

- Customer: A/C `5010 0234 5678`, PIN `1234` (Rahul) · `5010 9876 5432`, PIN `4321` (Priya)
- Admin: `admin@advancebank.in` + the `ADMIN_PASSWORD` you set in `.env`/Render (never committed).

## Honest limits

Demo/learning project: no real bank, no real money, no KYC/OTP/2FA, no rate limiting yet,
PIN is 4 digits (bcrypt-hashed server-side). Backend is not live until Atlas + Render accounts are created.
