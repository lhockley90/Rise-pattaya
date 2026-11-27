/* RISE: connection to the bookings and staff database (Supabase).
   The site can only call the checked rise_* functions; the tables themselves are private.
   Manager sign-ins and the clock-in tablet each keep their own session on the device. */
(() => {
  'use strict';
  const BASE = 'https://jymwfrtnbnjlywzntwpb.supabase.co/rest/v1/rpc/';
  const KEY = 'sb_publishable_SndQXImyIDRCXRWNy95O0Q_6hmydx6X';   // publishable key, safe to ship in the browser
  const K_MGR = 'rise-manager', K_KIOSK = 'rise-kiosk';

  const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } };
  const write = (k, v) => { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch (_) {} };
  let mgr = read(K_MGR), kiosk = read(K_KIOSK);
  if (mgr && typeof mgr.token !== 'string') mgr = null;
  if (kiosk && typeof kiosk.token !== 'string') kiosk = null;

  const subs = [];
  const changed = () => subs.forEach(f => { try { f(); } catch (_) {} });

  async function call(fn, args) {
    let res;
    try {
      res = await fetch(BASE + fn, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: KEY },
        body: JSON.stringify(args || {}),
      });
    } catch (_) {
      const e = new Error('network'); e.code = 'network'; throw e;
    }
    let body = null;
    try { body = await res.json(); } catch (_) {}
    if (!res.ok) {
      const e = new Error((body && body.message) || 'HTTP ' + res.status);
      e.code = body && body.code === '28000' ? 'auth' : 'server';
      throw e;
    }
    return body;
  }

  // Staff calls. If the server rejects the session, that sign-in is removed from the device.
  async function withSession(s, fn, args) {
    try {
      return await call(fn, Object.assign({ p_token: s ? s.token : null }, args));
    } catch (e) {
      if (e.code === 'auth' && s) {
        if (s === mgr) { mgr = null; write(K_MGR, null); }
        else if (s === kiosk) { kiosk = null; write(K_KIOSK, null); }
        changed();
      }
      throw e;
    }
  }

  window.RISE_API = {
    call,
    manager: (fn, args) => withSession(mgr, fn, args),
    device: (fn, args) => withSession(mgr || kiosk, fn, args),   // clock-in works for a manager or the tablet
    me: () => mgr,
    isManager: () => !!mgr,
    isKiosk: () => !mgr && !!kiosk,
    hasDevice: () => !!(mgr || kiosk),
    signIn(s) { mgr = s; write(K_MGR, s); changed(); },
    update(patch) { if (mgr) { mgr = Object.assign({}, mgr, patch); write(K_MGR, mgr); } },
    signOut() {
      const s = mgr; mgr = null; write(K_MGR, null); changed();
      if (s) call('rise_logout', { p_token: s.token }).catch(() => {});
    },
    setKiosk(s) { kiosk = s; write(K_KIOSK, s); changed(); },
    onChange: f => subs.push(f),
  };
})();
