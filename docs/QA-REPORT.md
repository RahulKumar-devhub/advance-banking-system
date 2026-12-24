# QA Report — Backend + Admin Panel

Tester role: full-stack developer + software/website tester.

## API tests written (`server/test/api.test.js`, in-memory MongoDB)

Auth: wrong PIN rejected (401) · correct account+PIN login · no token (401) ·
customer token on admin API (403) · admin login + stats + customer list.
Money: deposit · withdraw over balance (400) · negative amount (400) ·
transfer moves both balances · transfer over balance moves nothing ·
large transfer (>₹50,000) fraud-flagged · search masks balance.
Admin: freeze blocks customer deposit (403) · unfreeze restores ·
flagged transaction list with reasons.

Run: `cd server && npm install && npm test`

## Frontend click-through checklist (admin.html)

Admin login screen → View demo data → stats cards populated → Customers table →
customer Detail drawer → Freeze/Unfreeze toggles status pill → Transactions tab →
Fraud alerts tab shows reasons → Customer app link. Mobile: table scrolls, drawer is bottom sheet.

## Bugs found while building (fixed in code)

1. Transfer race: two simultaneous transfers could overdraw → debit is now atomic
   (`findOneAndUpdate` with `balance >= amount` guard); failed credit compensates the debit.
2. Search could leak balances → search response is masked (name/account/status only), test asserts no `balance`.
3. Frozen beneficiary could receive money → transfer now checks beneficiary status.
4. Self-transfer allowed → blocked.
5. Admin password in code risk → seed reads `ADMIN_PASSWORD` from env, or generates and prints once; nothing secret committed.

## Remaining problems (honest)

- Backend not live yet: needs MongoDB Atlas + Render accounts (Rahul) — frontend stays in labelled Demo mode until then.
- No rate limiting / OTP / 2FA / password reset email yet.
- Rapid-transaction fraud rule counts all transaction types in 10 min; tune after real usage.
- Frontend customer panel wiring: `api-client.js` is ready; `index.html` still uses localStorage
  until the API base is set and its actions are switched to the client (next step after backend deploy).
- Tests/screenshots must be run in an environment approved to execute this repo's code.
