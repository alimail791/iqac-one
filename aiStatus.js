// Remembers the last AI success/failure so the admin overview can show whether Claude is working.
const state = { lastOk: null, lastError: null, lastErrorAt: null };
module.exports = {
  ok() { state.lastOk = new Date().toISOString(); },
  fail(err) { state.lastError = `${err.status || ''} ${err.message || err}`.trim().slice(0, 200); state.lastErrorAt = new Date().toISOString(); },
  get() { return { ...state, configured: !!process.env.ANTHROPIC_API_KEY,
    healthy: !!process.env.ANTHROPIC_API_KEY && (!state.lastErrorAt || (state.lastOk && state.lastOk > state.lastErrorAt)) }; }
};
