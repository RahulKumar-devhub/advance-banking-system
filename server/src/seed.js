require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { User, Account, Transaction } = require('./models');

async function upsertCustomer({ name, email, password, accountNumber, pin, balance, cardLast4, customerId, txns }) {
  let user = await User.findOne({ email });
  if (!user) user = await User.create({ name, email, customerId, passwordHash: await bcrypt.hash(password, 10) });
  let account = await Account.findOne({ accountNumber });
  if (account) { account.pinHash = await bcrypt.hash(pin, 10); account.status='active'; await account.save(); }
  if (!account) {
    account = await Account.create({ accountNumber, owner: user._id, balance, cardLast4, pinHash: await bcrypt.hash(pin, 10) });
    for (const t of txns) await Transaction.create({ account: account._id, ...t, reference: t.reference || ('SEED' + crypto.randomBytes(4).toString('hex').toUpperCase()) });
  }
  return { user, account };
}

async function seed(connect=true) {
  if (connect) {
    if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required (see .env.example)');
    await mongoose.connect(process.env.MONGODB_URI);
  }
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@advancebank.in';
  let adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminPassword) { adminPassword = crypto.randomBytes(12).toString('base64url'); console.log('Generated ADMIN_PASSWORD (save it now):', adminPassword); }
  if (!(await User.findOne({ email: adminEmail }))) {
    await User.create({ name: 'Bank Admin', email: adminEmail, role: 'admin', passwordHash: await bcrypt.hash(adminPassword, 10) });
    console.log('Admin created:', adminEmail);
  }
  await upsertCustomer({ name: 'Rahul Kumar', email: 'rahul.demo@advancebank.in', password: 'Demo@1234', accountNumber: '501002345678', pin: '1234', balance: 66031, cardLast4: '6789', customerId: 'CUST100234',
    txns: [
      { type: 'deposit', amount: 45000, balanceAfter: 45000, narration: 'Salary credit — NEFT' },
      { type: 'withdraw', amount: 1500, balanceAfter: 43500, narration: 'ATM withdrawal — Chandigarh' },
      { type: 'deposit', amount: 20000, balanceAfter: 63500, narration: 'UPI credit' },
      { type: 'interest', amount: 2531, balanceAfter: 66031, narration: 'Savings interest @4% p.a.' },
    ] });
  await upsertCustomer({ name: 'Priya Sharma', email: 'priya.demo@advancebank.in', password: 'Demo@1234', accountNumber: '501098765432', pin: '4321', balance: 38450, cardLast4: '4321', customerId: 'CUST100235',
    txns: [{ type: 'deposit', amount: 38450, balanceAfter: 38450, narration: 'Account opening deposit' }] });
  console.log('Seed done. Demo customer: A/C 501002345678 PIN 1234');
  if (connect) await mongoose.disconnect();
}
if (require.main === module) seed().catch((e) => { console.error(e); process.exit(1); });
module.exports = { seed };
