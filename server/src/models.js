const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  customerId: { type: String, unique: true, sparse: true },
  phone: String,
}, { timestamps: true });

const accountSchema = new mongoose.Schema({
  accountNumber: { type: String, required: true, unique: true, match: /^\d{12}$/ },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['savings', 'current'], default: 'savings' },
  balance: { type: Number, default: 0, min: 0 },
  status: { type: String, enum: ['active', 'frozen'], default: 'active' },
  pinHash: { type: String, required: true },
  ifsc: { type: String, default: 'ADVB0001234' },
  branch: { type: String, default: 'Chandigarh' },
  cardLast4: String,
}, { timestamps: true });

const transactionSchema = new mongoose.Schema({
  account: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true },
  counterpartyAccount: String,
  type: { type: String, enum: ['deposit', 'withdraw', 'transfer_out', 'transfer_in', 'interest'], required: true },
  amount: { type: Number, required: true, min: 0 },
  balanceAfter: Number,
  narration: String,
  reference: { type: String, unique: true },
  flagged: { type: Boolean, default: false },
  flagReasons: [String],
  reviewed: { type: Boolean, default: false },
}, { timestamps: true });

module.exports = {
  User: mongoose.models.User || mongoose.model('User', userSchema),
  Account: mongoose.models.Account || mongoose.model('Account', accountSchema),
  Transaction: mongoose.models.Transaction || mongoose.model('Transaction', transactionSchema),
};
