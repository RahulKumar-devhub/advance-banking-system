const { test, before, after } = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { createApp } = require('../src/app');
const { User, Account } = require('../src/models');

let mongo, app, custToken, adminToken, rahulAccountId;
const RAHUL = '501002345678', PRIYA = '501098765432';

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  app = createApp();
  const admin = await User.create({ name: 'Admin', email: 'admin@test.in', role: 'admin', passwordHash: await bcrypt.hash('Admin@12345', 10) });
  const rahul = await User.create({ name: 'Rahul Kumar', email: 'rahul@test.in', customerId: 'CUST1', passwordHash: await bcrypt.hash('Demo@1234', 10) });
  const priya = await User.create({ name: 'Priya Sharma', email: 'priya@test.in', customerId: 'CUST2', passwordHash: await bcrypt.hash('Demo@1234', 10) });
  const a1 = await Account.create({ accountNumber: RAHUL, owner: rahul._id, balance: 66031, pinHash: await bcrypt.hash('1234', 10), cardLast4: '6789' });
  await Account.create({ accountNumber: PRIYA, owner: priya._id, balance: 10000, pinHash: await bcrypt.hash('4321', 10), cardLast4: '4321' });
  rahulAccountId = String(a1._id);
});
after(async () => { await mongoose.disconnect(); await mongo.stop(); });

test('health', async () => { const r = await request(app).get('/api/health'); assert.equal(r.status, 200); });
test('wrong PIN rejected', async () => {
  const r = await request(app).post('/api/auth/login').send({ accountNumber: RAHUL, pin: '9999' });
  assert.equal(r.status, 401);
});
test('customer login with account+PIN', async () => {
  const r = await request(app).post('/api/auth/login').send({ accountNumber: RAHUL, pin: '1234' });
  assert.equal(r.status, 200); custToken = r.body.token; assert.equal(r.body.account.balance, 66031);
});
test('deposit works', async () => {
  const r = await request(app).post('/api/deposit').set('Authorization', 'Bearer ' + custToken).send({ amount: 1000 });
  assert.equal(r.status, 200); assert.equal(r.body.account.balance, 67031);
});
test('withdraw more than balance rejected', async () => {
  const r = await request(app).post('/api/withdraw').set('Authorization', 'Bearer ' + custToken).send({ amount: 999999 });
  assert.equal(r.status, 400);
});
test('negative amount rejected', async () => {
  const r = await request(app).post('/api/deposit').set('Authorization', 'Bearer ' + custToken).send({ amount: -5 });
  assert.equal(r.status, 400);
});
test('transfer to Priya works, balances move', async () => {
  const r = await request(app).post('/api/transfer').set('Authorization', 'Bearer ' + custToken).send({ toAccountNumber: PRIYA, amount: 2000 });
  assert.equal(r.status, 200); assert.equal(r.body.account.balance, 65031);
  const priya = await Account.findOne({ accountNumber: PRIYA }); assert.equal(priya.balance, 12000);
});
test('transfer insufficient balance rejected, no money moves', async () => {
  const r = await request(app).post('/api/transfer').set('Authorization', 'Bearer ' + custToken).send({ toAccountNumber: PRIYA, amount: 999999 });
  assert.equal(r.status, 400);
  const priya = await Account.findOne({ accountNumber: PRIYA }); assert.equal(priya.balance, 12000);
});
test('large transfer gets fraud flag', async () => {
  const r = await request(app).post('/api/transfer').set('Authorization', 'Bearer ' + custToken).send({ toAccountNumber: PRIYA, amount: 51000 });
  assert.equal(r.status, 200); assert.ok(r.body.fraudAlert && r.body.fraudAlert.includes('large_transaction_over_50000'));
});
test('search masks balance', async () => {
  const r = await request(app).get('/api/search?q=501098').set('Authorization', 'Bearer ' + custToken);
  assert.equal(r.status, 200); assert.equal(r.body.results[0].holderName, 'Priya Sharma');
  assert.equal(r.body.results[0].balance, undefined);
});
test('customer cannot access admin APIs', async () => {
  const r = await request(app).get('/api/admin/stats').set('Authorization', 'Bearer ' + custToken);
  assert.equal(r.status, 403);
});
test('no token rejected', async () => {
  const r = await request(app).get('/api/statement'); assert.equal(r.status, 401);
});
test('admin login + stats + customers', async () => {
  const login = await request(app).post('/api/admin/login').send({ email: 'admin@test.in', password: 'Admin@12345' });
  assert.equal(login.status, 200); adminToken = login.body.token;
  const stats = await request(app).get('/api/admin/stats').set('Authorization', 'Bearer ' + adminToken);
  assert.equal(stats.status, 200); assert.equal(stats.body.customers, 2); assert.ok(stats.body.flaggedUnreviewed >= 1);
  const custs = await request(app).get('/api/admin/customers').set('Authorization', 'Bearer ' + adminToken);
  assert.equal(custs.body.customers.length, 2);
});
test('admin freezes account, customer deposit then blocked, unfreeze restores', async () => {
  let r = await request(app).post('/api/admin/accounts/' + rahulAccountId + '/freeze').set('Authorization', 'Bearer ' + adminToken);
  assert.equal(r.body.account.status, 'frozen');
  r = await request(app).post('/api/deposit').set('Authorization', 'Bearer ' + custToken).send({ amount: 100 });
  assert.equal(r.status, 403);
  r = await request(app).post('/api/admin/accounts/' + rahulAccountId + '/unfreeze').set('Authorization', 'Bearer ' + adminToken);
  assert.equal(r.body.account.status, 'active');
  r = await request(app).post('/api/deposit').set('Authorization', 'Bearer ' + custToken).send({ amount: 100 });
  assert.equal(r.status, 200);
});
test('flagged transactions list for admin', async () => {
  const r = await request(app).get('/api/admin/transactions?flagged=1').set('Authorization', 'Bearer ' + adminToken);
  assert.equal(r.status, 200); assert.ok(r.body.transactions.length >= 1);
  assert.ok(r.body.transactions[0].flagReasons.length >= 1);
});
