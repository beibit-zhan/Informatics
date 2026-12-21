/* Деректермен жұмыс: Google Apps Script сервері немесе демо режим (localStorage). */
(function () {
  const C = window.CONFIG;
  const REMOTE = !!(C.API_URL && /^https:\/\//.test(C.API_URL));

  /* ---- SHA-256 (crypto.subtle болмаған жағдайға арналған шағын іске асыру) ---- */
  function sha256Fallback(ascii) {
    function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
    const bytes = new TextEncoder().encode(ascii);
    const K = [], H = [];
    let p = 0;
    for (let c = 2; p < 64; c++) {
      let prime = true;
      for (let d = 2; d * d <= c; d++) if (c % d === 0) { prime = false; break; }
      if (prime) {
        if (p < 8) H[p] = (Math.pow(c, 1 / 2) * 4294967296) | 0;
        K[p++] = (Math.pow(c, 1 / 3) * 4294967296) | 0;
      }
    }
    const l = bytes.length, bitLen = l * 8;
    const total = ((l + 9 + 63) >> 6) << 6;
    const m = new Uint8Array(total);
    m.set(bytes); m[l] = 0x80;
    const dv = new DataView(m.buffer);
    dv.setUint32(total - 4, bitLen >>> 0); dv.setUint32(total - 8, Math.floor(bitLen / 4294967296));
    const w = new Array(64);
    for (let j = 0; j < total; j += 64) {
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        if (i < 16) w[i] = dv.getUint32(j + i * 4);
        else {
          const w15 = w[i - 15], w2 = w[i - 2];
          w[i] = (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0;
        }
        const t1 = (h + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        const t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  async function sha256(text) {
    if (window.crypto && crypto.subtle) {
      try {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
      } catch (e) { /* төмендегі әдіске өтеміз */ }
    }
    return sha256Fallback(text);
  }
  const passHash = (login, pass) => sha256('informatika:' + login.toLowerCase() + ':' + pass);

  /* ---- Сервермен байланыс ---- */
  async function remote(body) {
    const res = await fetch(C.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // CORS preflight болмауы үшін
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error('Сервер жауап бермеді (' + res.status + ')');
    return res.json();
  }

  /* ---- Демо режим: localStorage ---- */
  const LS_USERS = 'ip_demo_users', LS_ATT = 'ip_demo_attempts';
  const lsGet = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const lsSet = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  async function local(body) {
    const users = lsGet(LS_USERS, {});
    const login = String(body.login || '').toLowerCase();
    const authOk = () => users[login] && users[login].passHash === body.passHash;
    switch (body.action) {
      case 'register':
        if (users[login]) return { ok: false, error: 'Бұл логин бос емес. Басқа логин таңдаңыз.' };
        users[login] = { login, passHash: body.passHash, surname: body.surname, name: body.name,
                         group: String(body.group).toUpperCase(), registered: new Date().toISOString(),
                         lastActive: new Date().toISOString(), progress: {} };
        lsSet(LS_USERS, users);
        return { ok: true, profile: users[login] };
      case 'login':
        if (!authOk()) return { ok: false, error: 'Логин немесе құпиясөз қате' };
        users[login].lastActive = new Date().toISOString(); lsSet(LS_USERS, users);
        return { ok: true, profile: users[login] };
      case 'attempt': {
        if (!authOk()) return { ok: false, error: 'Авторизация қатесі' };
        const att = lsGet(LS_ATT, []);
        const u = users[login];
        att.push(Object.assign({ time: new Date().toISOString(), login, fio: u.surname + ' ' + u.name, group: u.group }, body.attempt));
        lsSet(LS_ATT, att);
      } // жалғасы – save
      // falls through
      case 'save':
        if (!authOk()) return { ok: false, error: 'Авторизация қатесі' };
        body.progress.unlocked = (users[login].progress || {}).unlocked || {};
        users[login].progress = body.progress; users[login].lastActive = new Date().toISOString();
        lsSet(LS_USERS, users);
        return { ok: true };
      case 'teacher':
        if (body.tlogin !== C.DEMO_TEACHER_LOGIN || body.tpass !== C.DEMO_TEACHER_PASS)
          return { ok: false, error: 'Оқытушы логині немесе құпиясөзі қате' };
        return { ok: true, students: Object.values(users), attempts: lsGet(LS_ATT, []) };
      case 'resetPass':
        if (body.tlogin !== C.DEMO_TEACHER_LOGIN || body.tpass !== C.DEMO_TEACHER_PASS) return { ok: false, error: 'Рұқсат жоқ' };
        if (!users[login]) return { ok: false, error: 'Студент табылмады' };
        users[login].passHash = body.passHash; lsSet(LS_USERS, users); return { ok: true };
      case 'deleteStudent':
        if (body.tlogin !== C.DEMO_TEACHER_LOGIN || body.tpass !== C.DEMO_TEACHER_PASS) return { ok: false, error: 'Рұқсат жоқ' };
        delete users[login]; lsSet(LS_USERS, users); return { ok: true };
      case 'updateStudent': {
        if (body.tlogin !== C.DEMO_TEACHER_LOGIN || body.tpass !== C.DEMO_TEACHER_PASS) return { ok: false, error: 'Рұқсат жоқ' };
        const u = users[login]; if (!u) return { ok: false, error: 'Студент табылмады' };
        u.surname = String(body.surname).trim(); u.name = String(body.name).trim(); u.group = String(body.group).trim().toUpperCase();
        lsSet(LS_USERS, users);
        const att = lsGet(LS_ATT, []);
        att.forEach(a => { if (a.login === login) { a.fio = u.surname + ' ' + u.name; a.group = u.group; } });
        lsSet(LS_ATT, att);
        return { ok: true };
      }
      case 'setUnlock': {
        if (body.tlogin !== C.DEMO_TEACHER_LOGIN || body.tpass !== C.DEMO_TEACHER_PASS) return { ok: false, error: 'Рұқсат жоқ' };
        let count = 0;
        (body.logins || []).forEach(l => {
          const u = users[String(l).toLowerCase()]; if (!u) return;
          u.progress = u.progress || {}; u.progress.unlocked = u.progress.unlocked || {};
          if (body.open) u.progress.unlocked[body.section] = new Date().toISOString(); else delete u.progress.unlocked[body.section];
          count++;
        });
        lsSet(LS_USERS, users);
        return { ok: true, count };
      }
      case 'renameGroup': {
        if (body.tlogin !== C.DEMO_TEACHER_LOGIN || body.tpass !== C.DEMO_TEACHER_PASS) return { ok: false, error: 'Рұқсат жоқ' };
        const from = String(body.from).trim().toUpperCase(), to = String(body.to).trim().toUpperCase();
        let count = 0;
        Object.values(users).forEach(u => { if (String(u.group).toUpperCase() === from) { u.group = to; count++; } });
        lsSet(LS_USERS, users);
        const att = lsGet(LS_ATT, []);
        att.forEach(a => { if (String(a.group).toUpperCase() === from) a.group = to; });
        lsSet(LS_ATT, att);
        return { ok: true, count };
      }
    }
    return { ok: false, error: 'Белгісіз әрекет' };
  }

  const call = body => (REMOTE ? remote(body) : local(body));

  window.API = {
    remote: REMOTE,
    passHash,
    sha256,
    async register(d) {
      const ph = await passHash(d.login, d.password);
      const r = await call({ action: 'register', login: d.login, passHash: ph, surname: d.surname, name: d.name, group: d.group });
      if (r.ok) r.passHash = ph;
      return r;
    },
    async login(login, password) {
      const ph = await passHash(login, password);
      const r = await call({ action: 'login', login, passHash: ph });
      if (r.ok) r.passHash = ph;
      return r;
    },
    loginHash: (login, ph) => call({ action: 'login', login, passHash: ph }),
    save: (login, ph, progress) => call({ action: 'save', login, passHash: ph, progress }),
    attempt: (login, ph, progress, attempt) => call({ action: 'attempt', login, passHash: ph, progress, attempt }),
    teacher: (tlogin, tpass) => call({ action: 'teacher', tlogin, tpass }),
    async resetPass(tlogin, tpass, login, newPass) {
      return call({ action: 'resetPass', tlogin, tpass, login, passHash: await passHash(login, newPass) });
    },
    deleteStudent: (tlogin, tpass, login) => call({ action: 'deleteStudent', tlogin, tpass, login }),
    updateStudent: (tlogin, tpass, login, d) => call({ action: 'updateStudent', tlogin, tpass, login, surname: d.surname, name: d.name, group: d.group }),
    renameGroup: (tlogin, tpass, from, to) => call({ action: 'renameGroup', tlogin, tpass, from, to }),
    setUnlock: (tlogin, tpass, logins, section, open) => call({ action: 'setUnlock', tlogin, tpass, logins, section, open })
  };
})();
