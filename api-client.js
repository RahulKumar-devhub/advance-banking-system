// AdvanceBank API client — set API_BASE to the deployed backend (Render URL).
// Empty string = Demo mode (localStorage only, clearly labelled in UI).
window.ADVANCE_BANK_API_BASE = window.ADVANCE_BANK_API_BASE || '';
window.AdvanceBankAPI = {
  get base() { return (window.ADVANCE_BANK_API_BASE || '').replace(/\/$/, ''); },
  get connected() { return !!this.base; },
  async call(path, opts = {}) {
    if (!this.base) throw new Error('Demo mode: backend not configured');
    const token = localStorage.getItem('advancebank_token');
    const res = await fetch(this.base + path, {
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || ('Request failed: ' + res.status));
    return data;
  },
  login: (accountNumber, pin) => AdvanceBankAPI.call('/api/auth/login', { method: 'POST', body: { accountNumber, pin } }),
  deposit: (amount) => AdvanceBankAPI.call('/api/deposit', { method: 'POST', body: { amount } }),
  withdraw: (amount) => AdvanceBankAPI.call('/api/withdraw', { method: 'POST', body: { amount } }),
  transfer: (toAccountNumber, amount) => AdvanceBankAPI.call('/api/transfer', { method: 'POST', body: { toAccountNumber, amount } }),
  statement: () => AdvanceBankAPI.call('/api/statement'),
};
