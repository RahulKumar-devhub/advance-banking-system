# Advance Banking System

> ## 🌐 Live demo: https://rahulkumar-devhub.github.io/advance-banking-system/
>
> Open the link and click **"Open demo"** (Account `5010 0234 5678`, PIN `1234`) — no setup, nothing to run.
> It is a **demo only**: data lives in your browser's localStorage, no real bank or money is involved.

A banking system in two forms, by **Rahul Kumar**:

1. **Interactive web version** (`index.html`) — VeloBank-style dashboard: black header, stacked gradient cards, GSAP animation mirroring and extending the C++ original.
2. **C++ console version** (`main.cpp`) — clean OOP design, file-based persistence, compiled and tested with `g++ -std=c++17`.

## Screenshots

![Customer dashboard](docs/screenshots/home.png)

![Mobile](docs/screenshots/mobile.png)

![Admin panel](docs/screenshots/admin.png)

## Web demo features

- Black header with greeting, hide/show balance and copy-account chip
- Stacked gradient cards (pink-magenta-orange front card, 3D tilt on hover, GSAP entrance + count-up)
- Add / Send / Pay / Statement pill actions, recent-people row (tap to send)
- Monthly Earnings/Spending bar chart (current month in pink gradient)
- Card Detail panel, floating black pill bottom navigation
- Realistic 12-digit account numbers, 16-digit masked card, IFSC `ADVB0001234`, customer ID
- Create account (auto 12-digit account number, 4-digit PIN, initial deposit)
- PIN login, with a one-click demo account for instant trial
- Deposit, withdraw (insufficient-balance check) and instant transfers
- Recent transactions + full mini statement (credit green, debit red)
- Balance-trend chart and account summary (total credited / debited)
- Search accounts by number or name (balances stay hidden)
- Rule-based fraud alerts, same rules as the C++ version:
  - large transactions (over ₹50,000)
  - unusual amounts (over 80% of the balance)
  - frequent recent transactions
- Fully responsive (mobile top-nav), data persists in `localStorage`

## C++ version features

- Clean OOP structure: `Account`, `Bank`, `Transaction` classes
- **Savings / Current** account types
- PIN stored only as a **salted hash** (never plain text)
- Login, deposit, withdraw, **account-to-account transfer**
- **Savings interest** calculation (4% p.a.)
- Full transaction history with **formatted receipts and mini statement**
- Rule-based fraud alerts (large / unusual / frequent)
- Search account by number or name (balance hidden)
- Input validation on every field; data saved to `bank_data.txt`
- Demo accounts seeded automatically: `5010 0234 5678 / 1234`, `5010 9876 5432 / 4321` (12-digit, `long long`)

## Tech

- Web: HTML, CSS, vanilla JavaScript + GSAP (CDN) animation, localStorage
- Console: C++17, OOP, `fstream` persistence, `std::hash` salted PIN hashing

## Run the C++ version

```bash
g++ -std=c++17 -O2 -o bank main.cpp
./bank        # Windows: bank.exe
```

Sample flow: Login `5010 0234 5678` / PIN `1234` → Deposit → Transfer to `5010 9876 5432` →
Mini statement → Apply savings interest → Logout.

## Honest note

This is a learning project and demo. The web version stores data only in
your browser; the C++ PIN hash is a simple salted hash for learning
(production would use bcrypt/argon2). There is no real bank integration
and no real money moves.
