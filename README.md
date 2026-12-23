# Advance Banking System

A console-based banking system written in C++ using object-oriented programming. It lets a user register an account, log in with a PIN, deposit and withdraw money, check the balance, and view a mini-statement, with simple rule-based fraud alerts and file-based persistence.

## Features

- Register a new account (account number, name, PIN, initial balance)
- PIN-based login
- Deposit money
- Withdraw money (with an insufficient-balance check)
- Check balance / account details
- Mini-statement showing the last 5 transactions for the account
- Rule-based fraud alerts for:
  - large transactions (over ₹50,000)
  - unusual withdrawals (over 80% of the balance)
  - frequent recent transactions (3 or more among the last 5 transactions)
- Accounts saved to `accounts.txt` and transactions saved to `transactions.txt` (file-based persistence)

## Tech Stack

- C++17
- Object-oriented programming (classes for accounts and fraud detection)
- File handling with `fstream`

## How to Compile and Run

```bash
g++ -std=c++17 main.cpp -o banking
./banking
```

On Windows, run `banking.exe` instead of `./banking`.

## Sample Menu Flow

```text
BANK SYSTEM
1. Register
2. Login
3. Exit
Enter choice: 1
Enter Account No: 1001
Enter Name: Rahul
Set PIN: 1234
Enter Initial Balance: 5000
 Account Created Successfully!

BANK SYSTEM
1. Register
2. Login
3. Exit
Enter choice: 2
Enter Account No: 1001
Enter PIN: 1234
 Login Successful!

1. Deposit
2. Withdraw
3. Check Balance
4. Mini Statement
5. Logout
Enter choice: 1
Enter amount: 1000
 Amount Deposited Successfully!
```
