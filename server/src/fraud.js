// Rule-based fraud flags — same rules as the C++ and web demo versions.
function fraudReasons({ amount, balanceBefore, recentCount = 0, isDebit = true }) {
  const reasons = [];
  if (amount > 50000) reasons.push('large_transaction_over_50000');
  if (isDebit && balanceBefore > 0 && amount > balanceBefore * 0.8) reasons.push('over_80_percent_of_balance');
  if (recentCount >= 5) reasons.push('rapid_transactions');
  return reasons;
}
module.exports = { fraudReasons };
