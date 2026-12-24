const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { User, Account, Transaction } = require('./models');
const { fraudReasons } = require('./fraud');

const SECRET = () => process.env.JWT_SECRET || 'dev-only-change-me';
const ref = (p) => p + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString('hex').toUpperCase();
const pubAccount = (a) => ({ id: a._id, accountNumber: a.accountNumber, type: a.type, balance: a.balance, status: a.status, ifsc: a.ifsc, branch: a.branch, cardLast4: a.cardLast4 });
const masked = (a, ownerName) => ({ accountNumber: a.accountNumber, holderName: ownerName, type: a.type, status: a.status, ifsc: a.ifsc, branch: a.branch });
const sign = (u, accountId) => jwt.sign({ sub: String(u._id), role: u.role, accountId: accountId ? String(accountId) : undefined }, SECRET(), { expiresIn: process.env.JWT_EXPIRES_IN || '1d' });
const err = (res, code, message) => res.status(code).json({ error: message });

function auth(req, res, next) {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) return err(res, 401, 'Login required');
  try { req.auth = jwt.verify(h.slice(7), SECRET()); next(); }
  catch { return err(res, 401, 'Invalid or expired token'); }
}
function adminOnly(req, res, next) {
  if (req.auth.role !== 'admin') return err(res, 403, 'Admin access only');
  next();
}
async function ownAccount(req, res) {
  const a = await Account.findById(req.auth.accountId || req.params.id);
  if (!a || String(a.owner) !== req.auth.sub) { err(res, 404, 'Account not found'); return null; }
  return a;
}
async function recentCount(accountId) {
  return Transaction.countDocuments({ account: accountId, createdAt: { $gte: new Date(Date.now() - 10 * 60 * 1000) } });
}
function validAmount(res, amount) {
  if (!Number.isFinite(amount) || amount <= 0) { err(res, 400, 'Amount must be greater than 0'); return false; }
  return true;
}

function createApp() {
  const app = express();
  app.use(cors({ origin: (process.env.CORS_ORIGIN || '*').split(',').map(s => s.trim()) }));
  app.use(express.json({ limit: '100kb' }));
  app.get('/api/health', (req, res) => res.json({ ok: true, service: 'advance-banking-api' }));

  // ---------- Customer auth ----------
  app.post('/api/auth/register', async (req, res) => {
    try {
      const { name, email, password, pin, phone, initialDeposit = 0, type = 'savings' } = req.body || {};
      if (!name || !email || !password || !/^\d{4}$/.test(String(pin || ''))) return err(res, 400, 'Name, email, password and 4-digit PIN required');
      if (await User.findOne({ email: email.toLowerCase() })) return err(res, 409, 'Email already registered');
      const user = await User.create({ name, email, phone, passwordHash: await bcrypt.hash(password, 10), customerId: 'CUST' + crypto.randomInt(100000, 999999) });
      let accountNumber;
      do { accountNumber = '5010' + String(crypto.randomInt(10000000, 99999999)); } while (await Account.findOne({ accountNumber }));
      const account = await Account.create({ accountNumber, owner: user._id, type, balance: Math.max(0, Number(initialDeposit) || 0), pinHash: await bcrypt.hash(String(pin), 10), cardLast4: String(crypto.randomInt(1000, 9999)) });
      if (account.balance > 0) await Transaction.create({ account: account._id, type: 'deposit', amount: account.balance, balanceAfter: account.balance, narration: 'Account opening deposit', reference: ref('DEP') });
      res.status(201).json({ token: sign(user, account._id), user: { name: user.name, email: user.email, customerId: user.customerId }, account: pubAccount(account) });
    } catch (e) { err(res, 500, e.message); }
  });

  app.post('/api/auth/login', async (req, res) => {
    const { accountNumber, pin, email, password } = req.body || {};
    if (accountNumber && pin) {
      const account = await Account.findOne({ accountNumber: String(accountNumber).replace(/\D/g, '') });
      if (!account || !(await bcrypt.compare(String(pin), account.pinHash))) return err(res, 401, 'Invalid account number or PIN');
      const user = await User.findById(account.owner);
      return res.json({ token: sign(user, account._id), user: { name: user.name, email: user.email, customerId: user.customerId }, account: pubAccount(account) });
    }
    if (email && password) {
      const user = await User.findOne({ email: email.toLowerCase() });
      if (!user || !(await bcrypt.compare(password, user.passwordHash))) return err(res, 401, 'Invalid email or password');
      const account = await Account.findOne({ owner: user._id });
      return res.json({ token: sign(user, account && account._id), user: { name: user.name, email: user.email, role: user.role, customerId: user.customerId }, account: account ? pubAccount(account) : null });
    }
    return err(res, 400, 'Provide accountNumber+PIN or email+password');
  });

  app.post('/api/admin/login', async (req, res) => {
    const { email, password } = req.body || {};
    const user = email && await User.findOne({ email: email.toLowerCase(), role: 'admin' });
    if (!user || !(await bcrypt.compare(String(password || ''), user.passwordHash))) return err(res, 401, 'Invalid admin credentials');
    res.json({ token: sign(user), user: { name: user.name, email: user.email, role: 'admin' } });
  });

  // ---------- Customer banking ----------
  app.get('/api/profile', auth, async (req, res) => {
    const user = await User.findById(req.auth.sub).select('-passwordHash');
    const accounts = await Account.find({ owner: user._id });
    res.json({ user, accounts: accounts.map(pubAccount) });
  });

  app.post('/api/accounts', auth, async (req, res) => {
    const { pin, type = 'savings', initialDeposit = 0 } = req.body || {};
    if (!/^\d{4}$/.test(String(pin || ''))) return err(res, 400, '4-digit PIN required');
    let accountNumber;
    do { accountNumber = '5010' + String(crypto.randomInt(10000000, 99999999)); } while (await Account.findOne({ accountNumber }));
    const account = await Account.create({ accountNumber, owner: req.auth.sub, type, balance: Math.max(0, Number(initialDeposit) || 0), pinHash: await bcrypt.hash(String(pin), 10), cardLast4: String(crypto.randomInt(1000, 9999)) });
    res.status(201).json({ account: pubAccount(account) });
  });

  async function debitCredit(req, res, kind) {
    const amount = Number(req.body && req.body.amount);
    if (!validAmount(res, amount)) return;
    const account = await ownAccount(req, res); if (!account) return;
    if (account.status === 'frozen') return err(res, 403, 'Account is frozen. Please contact the bank.');
    const before = account.balance;
    if (kind === 'withdraw' && amount > before) return err(res, 400, 'Insufficient balance');
    const reasons = fraudReasons({ amount, balanceBefore: before, recentCount: await recentCount(account._id), isDebit: kind !== 'deposit' });
    account.balance = kind === 'deposit' ? before + amount : before - amount;
    await account.save();
    const tx = await Transaction.create({ account: account._id, type: kind, amount, balanceAfter: account.balance, narration: req.body.narration || (kind === 'deposit' ? 'Cash deposit' : 'ATM withdrawal'), reference: ref(kind === 'deposit' ? 'DEP' : 'WDL'), flagged: reasons.length > 0, flagReasons: reasons });
    res.json({ account: pubAccount(account), transaction: tx, fraudAlert: reasons.length ? reasons : undefined });
  }
  app.post('/api/deposit', auth, (req, res) => debitCredit(req, res, 'deposit'));
  app.post('/api/withdraw', auth, (req, res) => debitCredit(req, res, 'withdraw'));

  app.post('/api/transfer', auth, async (req, res) => {
    const amount = Number(req.body && req.body.amount);
    const toNumber = String((req.body && req.body.toAccountNumber) || '').replace(/\D/g, '');
    if (!validAmount(res, amount)) return;
    if (!/^\d{12}$/.test(toNumber)) return err(res, 400, 'Beneficiary account number must be 12 digits');
    const from = await ownAccount(req, res); if (!from) return;
    if (from.accountNumber === toNumber) return err(res, 400, 'Cannot transfer to the same account');
    if (from.status === 'frozen') return err(res, 403, 'Account is frozen. Please contact the bank.');
    const to = await Account.findOne({ accountNumber: toNumber });
    if (!to) return err(res, 404, 'Beneficiary account not found');
    if (to.status === 'frozen') return err(res, 403, 'Beneficiary account is frozen');
    // Atomic debit: only succeeds if balance is still sufficient.
    const debited = await Account.findOneAndUpdate(
      { _id: from._id, status: 'active', balance: { $gte: amount } },
      { $inc: { balance: -amount } }, { new: true });
    if (!debited) return err(res, 400, 'Insufficient balance');
    try {
      const credited = await Account.findByIdAndUpdate(to._id, { $inc: { balance: amount } }, { new: true });
      const reasons = fraudReasons({ amount, balanceBefore: from.balance, recentCount: await recentCount(from._id) });
      const out = await Transaction.create({ account: from._id, counterpartyAccount: toNumber, type: 'transfer_out', amount, balanceAfter: debited.balance, narration: req.body.narration || 'Transfer to ' + toNumber, reference: ref('TRF'), flagged: reasons.length > 0, flagReasons: reasons });
      await Transaction.create({ account: to._id, counterpartyAccount: from.accountNumber, type: 'transfer_in', amount, balanceAfter: credited.balance, narration: 'Transfer from ' + from.accountNumber, reference: ref('TRF') });
      res.json({ account: pubAccount(debited), transaction: out, fraudAlert: reasons.length ? reasons : undefined });
    } catch (e) {
      await Account.findByIdAndUpdate(from._id, { $inc: { balance: amount } }); // compensate
      err(res, 500, 'Transfer failed and was reversed');
    }
  });

  app.get('/api/statement', auth, async (req, res) => {
    const account = await ownAccount(req, res); if (!account) return;
    const transactions = await Transaction.find({ account: account._id }).sort({ createdAt: -1 }).limit(100);
    res.json({ account: pubAccount(account), transactions });
  });

  app.get('/api/search', auth, async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ results: [] });
    const accounts = await Account.find({ accountNumber: { $regex: '^' + q.replace(/\D/g, '') } }).limit(10).populate('owner', 'name');
    let results = accounts.map(a => masked(a, a.owner && a.owner.name));
    if (!results.length) {
      const users = await User.find({ name: { $regex: q, $options: 'i' }, role: 'customer' }).limit(10);
      const byOwner = await Account.find({ owner: { $in: users.map(u => u._id) } }).populate('owner', 'name');
      results = byOwner.map(a => masked(a, a.owner && a.owner.name));
    }
    res.json({ results }); // balances never exposed
  });

  // ---------- Admin ----------
  app.get('/api/admin/stats', auth, adminOnly, async (req, res) => {
    const [customers, accounts, agg, transactions, flagged] = await Promise.all([
      User.countDocuments({ role: 'customer' }), Account.countDocuments(),
      Account.aggregate([{ $group: { _id: null, total: { $sum: '$balance' } } }]),
      Transaction.countDocuments(), Transaction.countDocuments({ flagged: true, reviewed: false }),
    ]);
    res.json({ customers, accounts, totalDeposits: (agg[0] && agg[0].total) || 0, transactions, flaggedUnreviewed: flagged });
  });

  app.get('/api/admin/customers', auth, adminOnly, async (req, res) => {
    const users = await User.find({ role: 'customer' }).select('-passwordHash').sort({ createdAt: -1 });
    const out = [];
    for (const u of users) {
      const accounts = await Account.find({ owner: u._id });
      out.push({ id: u._id, name: u.name, email: u.email, customerId: u.customerId, phone: u.phone, accounts: accounts.map(pubAccount), totalBalance: accounts.reduce((s, a) => s + a.balance, 0) });
    }
    res.json({ customers: out });
  });

  app.get('/api/admin/customers/:id', auth, adminOnly, async (req, res) => {
    const user = await User.findById(req.params.id).select('-passwordHash');
    if (!user) return err(res, 404, 'Customer not found');
    const accounts = await Account.find({ owner: user._id });
    const transactions = await Transaction.find({ account: { $in: accounts.map(a => a._id) } }).sort({ createdAt: -1 }).limit(100);
    res.json({ customer: user, accounts: accounts.map(pubAccount), transactions });
  });

  app.get('/api/admin/transactions', auth, adminOnly, async (req, res) => {
    const filter = req.query.flagged === '1' ? { flagged: true } : {};
    const transactions = await Transaction.find(filter).sort({ createdAt: -1 }).limit(200)
      .populate({ path: 'account', select: 'accountNumber owner', populate: { path: 'owner', select: 'name' } });
    res.json({ transactions });
  });

  app.post('/api/admin/accounts/:id/freeze', auth, adminOnly, async (req, res) => {
    const account = await Account.findByIdAndUpdate(req.params.id, { status: 'frozen' }, { new: true });
    if (!account) return err(res, 404, 'Account not found');
    res.json({ account: pubAccount(account) });
  });
  app.post('/api/admin/accounts/:id/unfreeze', auth, adminOnly, async (req, res) => {
    const account = await Account.findByIdAndUpdate(req.params.id, { status: 'active' }, { new: true });
    if (!account) return err(res, 404, 'Account not found');
    res.json({ account: pubAccount(account) });
  });
  app.post('/api/admin/transactions/:id/review', auth, adminOnly, async (req, res) => {
    const tx = await Transaction.findByIdAndUpdate(req.params.id, { reviewed: true }, { new: true });
    if (!tx) return err(res, 404, 'Transaction not found');
    res.json({ transaction: tx });
  });

  app.use((req, res) => err(res, 404, 'Route not found'));
  return app;
}
module.exports = { createApp };
