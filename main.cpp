// ============================================================
//  Advance Banking System
//  Author : Rahul Kumar
//  A console banking application in modern C++ (C++17).
//
//  Features
//    - Create savings / current accounts with a 4-digit PIN
//      (PIN is stored only as a salted hash, never in plain text)
//    - PIN login, deposit, withdraw, account-to-account transfer
//    - Transaction history + formatted mini statement / receipts
//    - Savings interest calculation
//    - Rule-based fraud alerts (large / unusual / frequent txn)
//    - Search account by number or name (balance stays hidden)
//    - Input validation everywhere; data saved to a local file
//
//  Build & run:
//    g++ -std=c++17 -O2 -o bank main.cpp && ./bank
//
//  Note: PIN hashing here is a simple salted hash for learning /
//  demo purposes. A production system would use bcrypt/argon2.
// ============================================================

#include <algorithm>
#include <cctype>
#include <chrono>
#include <cmath>
#include <ctime>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <limits>
#include <sstream>
#include <string>
#include <vector>

namespace {

// ---------- small helpers ----------
std::string nowString() {
    std::time_t t = std::chrono::system_clock::to_time_t(
        std::chrono::system_clock::now());
    char buf[32];
    std::strftime(buf, sizeof(buf), "%d-%m-%Y %H:%M", std::localtime(&t));
    return buf;
}

std::string money(double v) {
    std::ostringstream os;
    os << "Rs. " << std::fixed << std::setprecision(2) << v;
    return os.str();
}

std::string toLower(std::string s) {
    std::transform(s.begin(), s.end(), s.begin(),
                   [](unsigned char c) { return std::tolower(c); });
    return s;
}

// Salted hash for the PIN (demo-grade; see note at the top).
std::string hashPin(const std::string& pin, long long accNo) {
    std::size_t h = std::hash<std::string>{}(
        "advancebank$" + std::to_string(accNo) + "$" + pin);
    std::ostringstream os;
    os << std::hex << h;
    return os.str();
}

bool validPin(const std::string& pin) {
    return pin.size() == 4 &&
           std::all_of(pin.begin(), pin.end(),
                       [](unsigned char c) { return std::isdigit(c); });
}

// Read a whole line, trimmed. Returns false on EOF.
bool readLine(const std::string& prompt, std::string& out) {
    std::cout << prompt;
    if (!std::getline(std::cin, out)) return false;
    auto b = out.find_first_not_of(" \t\r\n");
    auto e = out.find_last_not_of(" \t\r\n");
    out = (b == std::string::npos) ? "" : out.substr(b, e - b + 1);
    return true;
}

bool readInt(const std::string& prompt, int& out) {
    std::string s;
    while (true) {
        if (!readLine(prompt, s)) return false;
        try {
            std::size_t used = 0;
            int v = std::stoi(s, &used);
            if (used == s.size()) { out = v; return true; }
        } catch (...) {}
        std::cout << "  Please enter a valid number.\n";
    }
}

// Read a 12-digit account number (spaces allowed, e.g. 5010 0234 5678).
bool readAccNo(const std::string& prompt, long long& out) {
    std::string s;
    while (true) {
        if (!readLine(prompt, s)) return false;
        std::string d;
        for (char c : s) if (c != ' ' && c != '-') d += c;
        if (d.size() == 12 &&
            std::all_of(d.begin(), d.end(),
                        [](unsigned char c) { return std::isdigit(c); })) {
            out = std::stoll(d);
            return true;
        }
        std::cout << "  Account number must be 12 digits "
                     "(e.g. 5010 0234 5678).\n";
    }
}

// 501002345678 -> "5010 0234 5678"
std::string fmtAcc(long long accNo) {
    std::string d = std::to_string(accNo), out;
    for (std::size_t i = 0; i < d.size(); ++i) {
        if (i && i % 4 == 0) out += ' ';
        out += d[i];
    }
    return out;
}

bool readAmount(const std::string& prompt, double& out) {
    std::string s;
    while (true) {
        if (!readLine(prompt, s)) return false;
        try {
            std::size_t used = 0;
            double v = std::stod(s, &used);
            if (used == s.size() && std::isfinite(v)) { out = v; return true; }
        } catch (...) {}
        std::cout << "  Please enter a valid amount.\n";
    }
}

void line(char c = '-', int n = 56) { std::cout << std::string(n, c) << "\n"; }

}  // namespace

// ---------- domain model ----------
enum class AccountType { Savings, Current };

std::string typeName(AccountType t) {
    return t == AccountType::Savings ? "Savings" : "Current";
}

struct Transaction {
    std::string time;
    std::string type;     // Deposit / Withdraw / Transfer to X / ...
    double amount = 0;
    double balanceAfter = 0;
    bool credit = false;
};

class Account {
public:
    Account(long long accNo, std::string name, AccountType type,
            std::string pinHash, double balance)
        : accNo_(accNo), name_(std::move(name)), type_(type),
          pinHash_(std::move(pinHash)), balance_(balance) {}

    long long accNo() const { return accNo_; }
    const std::string& name() const { return name_; }
    AccountType type() const { return type_; }
    double balance() const { return balance_; }
    const std::vector<Transaction>& history() const { return history_; }

    bool checkPin(const std::string& pin) const {
        return hashPin(pin, accNo_) == pinHash_;
    }

    void addTransaction(const std::string& type, double amount, bool credit) {
        balance_ += credit ? amount : -amount;
        history_.push_back({nowString(), type, amount, balance_, credit});
    }

    // Savings: 4% p.a. credited for the given number of months.
    double applyInterest(int months) {
        if (type_ != AccountType::Savings || months <= 0) return 0;
        double interest = balance_ * 0.04 * months / 12.0;
        if (interest > 0) addTransaction("Interest credit", interest, true);
        return interest;
    }

    // --- file persistence (simple pipe-separated format) ---
    std::string serialize() const {
        std::ostringstream os;
        os << accNo_ << '|' << name_ << '|'
           << (type_ == AccountType::Savings ? 0 : 1) << '|' << pinHash_
           << '|' << std::fixed << std::setprecision(2) << balance_;
        return os.str();
    }
    void restoreHistory(Transaction t) { history_.push_back(std::move(t)); }
    const std::string& pinHash() const { return pinHash_; }

private:
    long long accNo_;
    std::string name_;
    AccountType type_;
    std::string pinHash_;
    double balance_;
    std::vector<Transaction> history_;
};

class Bank {
public:
    explicit Bank(std::string file) : file_(std::move(file)) { load(); }

    Account* find(long long accNo) {
        for (auto& a : accounts_)
            if (a.accNo() == accNo) return &a;
        return nullptr;
    }

    Account& createAccount(const std::string& name, AccountType type,
                           const std::string& pin, double initial) {
        long long accNo = nextAccNo_++;
        accounts_.emplace_back(accNo, name, type, hashPin(pin, accNo), 0);
        Account& a = accounts_.back();
        if (initial > 0) a.addTransaction("Initial deposit", initial, true);
        save();
        return a;
    }

    std::vector<Account*> search(const std::string& query) {
        std::vector<Account*> hits;
        std::string q = toLower(query);
        for (auto& a : accounts_)
            if (std::to_string(a.accNo()).find(q) != std::string::npos ||
                toLower(a.name()).find(q) != std::string::npos)
                hits.push_back(&a);
        return hits;
    }

    int fraudAlerts() const { return fraudAlerts_; }
    void noteFraudAlert() { ++fraudAlerts_; save(); }
    std::size_t accountCount() const { return accounts_.size(); }

    void save() const {
        std::ofstream out(file_);
        if (!out) return;
        out << nextAccNo_ << ' ' << fraudAlerts_ << "\n";
        for (const auto& a : accounts_) {
            out << "A|" << a.serialize() << "\n";
            for (const auto& t : a.history())
                out << "T|" << a.accNo() << '|' << t.time << '|' << t.type
                    << '|' << std::fixed << std::setprecision(2) << t.amount
                    << '|' << t.balanceAfter << '|' << (t.credit ? 1 : 0)
                    << "\n";
        }
    }

private:
    void load() {
        std::ifstream in(file_);
        if (!in) { seedDemo(); return; }
        std::string row;
        if (std::getline(in, row)) {
            std::istringstream head(row);
            head >> nextAccNo_ >> fraudAlerts_;
        }
        while (std::getline(in, row)) {
            auto parts = split(row);
            if (parts.size() >= 6 && parts[0] == "A") {
                accounts_.emplace_back(
                    std::stoll(parts[1]), parts[2],
                    parts[3] == "0" ? AccountType::Savings
                                    : AccountType::Current,
                    parts[4], std::stod(parts[5]));
            } else if (parts.size() >= 7 && parts[0] == "T") {
                if (Account* a = find(std::stoll(parts[1])))
                    a->restoreHistory({parts[2], parts[3],
                                       std::stod(parts[4]),
                                       std::stod(parts[5]),
                                       parts[6] == "1"});
            }
        }
        if (accounts_.empty()) seedDemo();
    }

    static std::vector<std::string> split(const std::string& s) {
        std::vector<std::string> out;
        std::string cur;
        for (char c : s) {
            if (c == '|') { out.push_back(cur); cur.clear(); }
            else cur += c;
        }
        out.push_back(cur);
        return out;
    }

    void seedDemo() {
        accounts_.emplace_back(501002345678LL, "Rahul Kumar (Demo)",
                               AccountType::Savings,
                               hashPin("1234", 501002345678LL), 0);
        accounts_.back().addTransaction("NEFT CR Opening deposit", 25000, true);
        accounts_.back().addTransaction("SALARY CR Chandigarh University", 52000, true);
        accounts_.back().addTransaction("UPI DR House rent Sector 15", 12000, false);
        accounts_.back().addTransaction("ATM WDL Sector 17 Chandigarh", 5000, false);
        accounts_.emplace_back(501098765432LL, "Priya Sharma (Demo)",
                               AccountType::Savings,
                               hashPin("4321", 501098765432LL), 0);
        accounts_.back().addTransaction("NEFT CR Opening deposit", 48250, true);
        nextAccNo_ = 501002345680LL;
        save();
    }

    std::string file_;
    std::vector<Account> accounts_;
    long long nextAccNo_ = 501002345680LL;
    int fraudAlerts_ = 0;
};

// ---------- fraud rules (same as the web version) ----------
std::string fraudCheck(Bank& bank, Account& acc, double amount,
                       double balanceBefore) {
    std::vector<std::string> warns;
    if (amount > 50000) warns.push_back("large transaction (over Rs. 50,000)");
    if (balanceBefore > 0 && amount > 0.8 * balanceBefore)
        warns.push_back("unusual amount (over 80% of balance)");
    int recent = 0;
    const auto& h = acc.history();
    for (std::size_t i = h.size() > 5 ? h.size() - 5 : 0; i < h.size(); ++i)
        ++recent;
    if (recent >= 3) warns.push_back("frequent recent transactions");
    if (warns.empty()) return "";
    bank.noteFraudAlert();
    std::string out = "  [!] Fraud alert: ";
    for (std::size_t i = 0; i < warns.size(); ++i)
        out += (i ? " | " : "") + warns[i];
    return out + "\n";
}

void printReceipt(const Account& acc, const std::string& what, double amount) {
    line('=');
    std::cout << "  ADVANCE BANK  |  Transaction receipt\n";
    line();
    std::cout << "  Date/time : " << nowString() << "\n"
              << "  Account   : " << acc.accNo() << " (" << acc.name()
              << ", " << typeName(acc.type()) << ")\n"
              << "  Type      : " << what << "\n"
              << "  Amount    : " << money(amount) << "\n"
              << "  Balance   : " << money(acc.balance()) << "\n";
    line('=');
}

void printStatement(const Account& acc) {
    line('=');
    std::cout << "  ADVANCE BANK  |  Mini statement\n";
    line();
    std::cout << "  " << acc.name() << "  |  A/C " << acc.accNo() << "  |  "
              << typeName(acc.type()) << "\n";
    line();
    if (acc.history().empty()) {
        std::cout << "  No transactions yet.\n";
    } else {
        std::cout << "  " << std::left << std::setw(17) << "Date/time"
                  << std::setw(22) << "Type" << std::right << std::setw(14)
                  << "Amount" << std::setw(14) << "Balance" << "\n";
        for (const auto& t : acc.history())
            std::cout << "  " << std::left << std::setw(17) << t.time
                      << std::setw(22) << t.type << std::right
                      << std::setw(14)
                      << ((t.credit ? "+" : "-") +
                          money(t.amount).substr(4))
                      << std::setw(14) << money(t.balanceAfter).substr(4)
                      << "\n";
    }
    line();
    std::cout << "  Current balance: " << money(acc.balance()) << "\n";
    line('=');
}

// ---------- interactive session ----------
bool accountSession(Bank& bank, Account& acc) {
    std::cout << "\n  Welcome, " << acc.name() << "!\n";
    while (true) {
        std::cout << "\n  Balance: " << money(acc.balance())
                  << "   (A/C " << acc.accNo() << ", "
                  << typeName(acc.type()) << ")\n"
                  << "  1. Deposit\n  2. Withdraw\n  3. Transfer\n"
                  << "  4. Mini statement\n  5. Apply savings interest\n"
                  << "  6. Logout\n";
        int choice;
        if (!readInt("  Choose (1-6): ", choice)) return false;
        double amount = 0;
        std::string warn;
        switch (choice) {
            case 1:
            case 2: {
                if (!readAmount("  Amount (Rs.): ", amount)) return false;
                if (amount <= 0) {
                    std::cout << "  Amount must be positive.\n"; break;
                }
                if (choice == 2 && amount > acc.balance()) {
                    std::cout << "  Insufficient balance.\n"; break;
                }
                double before = acc.balance();
                acc.addTransaction(choice == 1 ? "Deposit" : "Withdraw",
                                   amount, choice == 1);
                warn = fraudCheck(bank, acc, amount, before);
                bank.save();
                printReceipt(acc, choice == 1 ? "Deposit" : "Withdraw",
                             amount);
                std::cout << warn;
                break;
            }
            case 3: {
                long long toNo;
                if (!readAccNo("  Receiver account no. (12-digit): ", toNo))
                    return false;
                Account* to = bank.find(toNo);
                if (!to) { std::cout << "  Receiver not found.\n"; break; }
                if (to->accNo() == acc.accNo()) {
                    std::cout << "  Cannot transfer to your own account.\n";
                    break;
                }
                std::cout << "  Receiver: " << to->name() << "\n";
                if (!readAmount("  Amount (Rs.): ", amount)) return false;
                if (amount <= 0) {
                    std::cout << "  Amount must be positive.\n"; break;
                }
                if (amount > acc.balance()) {
                    std::cout << "  Insufficient balance.\n"; break;
                }
                double before = acc.balance();
                acc.addTransaction("Transfer to " + std::to_string(toNo),
                                   amount, false);
                to->addTransaction(
                    "Transfer from " + std::to_string(acc.accNo()), amount,
                    true);
                warn = fraudCheck(bank, acc, amount, before);
                bank.save();
                printReceipt(acc, "Transfer to " + to->name(), amount);
                std::cout << warn;
                break;
            }
            case 4:
                printStatement(acc);
                break;
            case 5: {
                if (acc.type() != AccountType::Savings) {
                    std::cout << "  Interest applies to savings accounts "
                                 "only.\n";
                    break;
                }
                int months;
                if (!readInt("  Months of interest: ", months)) return false;
                double interest = acc.applyInterest(months);
                bank.save();
                std::cout << "  Interest credited: " << money(interest)
                          << "  |  New balance: " << money(acc.balance())
                          << "\n";
                break;
            }
            case 6:
                std::cout << "  Logged out. Thank you!\n";
                return true;
            default:
                std::cout << "  Invalid choice.\n";
        }
    }
}

int main() {
    Bank bank("bank_data.txt");
    line('=');
    std::cout << "        A D V A N C E   B A N K I N G   S Y S T E M\n"
              << "        by Rahul Kumar  |  C++17 console edition\n";
    line('=');
    std::cout << "  Demo account: 5010 0234 5678 / PIN 1234\n"
              << "  (Priya Sharma: 5010 9876 5432 / PIN 4321)\n";

    while (true) {
        std::cout << "\n  1. Login\n  2. Create account\n"
                  << "  3. Search account\n  4. Exit\n";
        int choice;
        if (!readInt("  Choose (1-4): ", choice)) break;

        if (choice == 1) {
            long long accNo;
            std::string pin;
            if (!readAccNo("  Account number (12-digit): ", accNo)) break;
            if (!readLine("  PIN: ", pin)) break;
            Account* acc = bank.find(accNo);
            if (!acc || !acc->checkPin(pin)) {
                std::cout << "  Invalid account number or PIN.\n";
                continue;
            }
            if (!accountSession(bank, *acc)) break;
        } else if (choice == 2) {
            std::string name, pin;
            int typeChoice;
            double initial;
            if (!readLine("  Full name: ", name)) break;
            if (name.empty()) { std::cout << "  Name required.\n"; continue; }
            if (!readInt("  Account type (1=Savings, 2=Current): ",
                         typeChoice)) break;
            if (!readLine("  Set 4-digit PIN: ", pin)) break;
            if (!validPin(pin)) {
                std::cout << "  PIN must be exactly 4 digits.\n"; continue;
            }
            if (!readAmount("  Initial deposit (Rs.): ", initial)) break;
            if (initial < 0) {
                std::cout << "  Initial deposit cannot be negative.\n";
                continue;
            }
            Account& acc = bank.createAccount(
                name,
                typeChoice == 2 ? AccountType::Current
                                : AccountType::Savings,
                pin, initial);
            line();
            std::cout << "  Account created successfully!\n"
                      << "  Account number : " << fmtAcc(acc.accNo()) << "\n"
                      << "  IFSC           : ADVB0001234\n"
                      << "  Name           : " << acc.name() << "\n"
                      << "  Type           : " << typeName(acc.type())
                      << "\n  Balance        : " << money(acc.balance())
                      << "\n  Keep your PIN safe. PIN is stored hashed.\n";
            line();
        } else if (choice == 3) {
            std::string q;
            if (!readLine("  Search by account no. or name: ", q)) break;
            auto hits = bank.search(q);
            if (hits.empty()) std::cout << "  No account found.\n";
            for (Account* a : hits)
                std::cout << "  A/C " << a->accNo() << "  |  " << a->name()
                          << "  |  " << typeName(a->type())
                          << "  |  Balance hidden\n";
        } else if (choice == 4) {
            std::cout << "\n  Thank you for banking with Advance Bank!\n";
            break;
        } else {
            std::cout << "  Invalid choice.\n";
        }
    }
    return 0;
}
