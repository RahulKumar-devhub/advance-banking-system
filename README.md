# Advance Banking System

> ## 🌐 Live demo: https://rahulkumar-devhub.github.io/advance-banking-system/
>
> Open the link and click **"Open demo account"** (Account `1001`, PIN `1234`) — no setup, nothing to run.
> It is a **demo only**: data lives in your browser's localStorage, no real bank or money is involved.

A banking system in two forms:

1. **Interactive web version** (`index.html`) — polished browser UI mirroring and extending the C++ original.
2. **Original C++ console version** (`main.cpp`) — object-oriented, file-based persistence.

![Advance Banking System web demo](https://rahulkumar-devhub.github.io/advance-banking-system/)

## Web demo features

- Create account (auto account number, 4-digit PIN, initial balance)
- PIN login, with a prefilled demo account for instant trial
- Deposit and withdraw (insufficient-balance check)
- Transfer between accounts
- Balance dashboard with a balance-over-transactions chart
- Mini statement (latest transactions with timestamps)
- Search accounts by number or name (balances stay hidden)
- Rule-based fraud alerts, same rules as the C++ version:
  - large transactions (over ₹50,000)
  - unusual amounts (over 80% of the balance)
  - frequent recent transactions
- Data persists in browser `localStorage`; responsive on mobile

## C++ version features

- Register / PIN login / deposit / withdraw / balance / mini-statement (last 5)
- Fraud alerts (large, unusual, frequent transactions)
- Accounts saved to `accounts.txt`, transactions to `transactions.txt`

## Tech

- Web: HTML, CSS, vanilla JavaScript (no build step), Canvas chart, localStorage
- Original: C++17, OOP (Account + FraudDetector classes), `fstream` file handling

## Run the C++ version

```bash
g++ -std=c++17 main.cpp -o banking
./banking        # Windows: banking.exe
```

Sample flow: Register → account `1001`, name, PIN `1234`, balance `5000` → Login → Deposit / Withdraw / Balance / Mini Statement.

## Honest note

This is a learning project and demo. PINs are stored in plain text in the demo/local files, there is no real bank integration, and no real money moves. A production system would need hashed credentials, a server, a database, and regulated payment rails.
