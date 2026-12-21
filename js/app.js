/* «Информатика» оқыту платформасы – негізгі қосымша. Әзірлеуші: Худабай Бейбітжан */
(function () {
  const C = window.CONFIG, COURSE = window.COURSE, META = window.SECTION_META;
  const SECTIONS = COURSE.sections;
  const TOPICS = {};
  SECTIONS.forEach((s, si) => s.topics.forEach((t, ti) => { TOPICS[t.id] = { t, s, si, ti }; }));
  const app = document.getElementById('app');

  /* ================= Көмекші функциялар ================= */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fmtDate = d => { if (!d) return '—'; const x = new Date(d); return isNaN(x) ? '—' : x.toLocaleDateString('kk-KZ') + ' ' + x.toLocaleTimeString('kk-KZ', { hour: '2-digit', minute: '2-digit' }); };
  function toast(msg, ms) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t); setTimeout(() => t.remove(), ms || 2600);
  }
  function modal(html) {
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = '<div class="modal"><button class="icon-btn x" aria-label="Жабу">✕</button>' + html + '</div>';
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.addEventListener('click', e => { if (e.target === bg) close(); });
    $('.x', bg).onclick = close;
    return { el: $('.modal', bg), close };
  }
  const grade = p => p >= 90 ? 5 : p >= 70 ? 4 : p >= 50 ? 3 : 2;
  const LEVELS = [
    [0, 'Бастамаған'], [1, 'Бастапқы деңгей'], [3, 'Орта деңгей'], [5, 'Жоғары деңгей'], [7, 'Курсты толық меңгерді']
  ];
  const levelName = n => { let r = LEVELS[0][1]; LEVELS.forEach(([k, v]) => { if (n >= k) r = v; }); return r; };

  /* ================= Сессия және прогресс ================= */
  const S = {
    user: null,  // {login, passHash, surname, name, group}
    progress: null,
    teacher: null // {login, pass}
  };
  function emptyProgress() { return { viewed: {}, video: {}, trainers: {}, tests: {}, slides: {} }; }
  function normProgress(p) { const e = emptyProgress(); p = p || {}; Object.keys(e).forEach(k => { if (!p[k] || typeof p[k] !== 'object') p[k] = {}; }); return p; }
  function loadSession() {
    try { const u = JSON.parse(localStorage.getItem('ip_user')); if (u && u.login) S.user = u; } catch (e) {}
    try { S.progress = normProgress(JSON.parse(localStorage.getItem('ip_progress_' + (S.user ? S.user.login : '')))); } catch (e) { S.progress = emptyProgress(); }
    try { const t = JSON.parse(sessionStorage.getItem('ip_teacher')); if (t) S.teacher = t; } catch (e) {}
  }
  function storeLocal() {
    if (!S.user) return;
    localStorage.setItem('ip_user', JSON.stringify(S.user));
    localStorage.setItem('ip_progress_' + S.user.login, JSON.stringify(S.progress));
  }
  function mergeProgress(a, b) { // екі прогресті біріктіру (ең жақсы нәтиже сақталады)
    a = normProgress(JSON.parse(JSON.stringify(a || {}))); b = normProgress(b);
    ['viewed', 'trainers', 'slides'].forEach(k => Object.keys(b[k]).forEach(id => { if (!a[k][id]) a[k][id] = b[k][id]; }));
    Object.keys(b.video).forEach(id => { a.video[id] = Math.max(a.video[id] || 0, b.video[id] || 0); });
    Object.keys(b.tests).forEach(id => {
      const x = a.tests[id], y = b.tests[id];
      if (!x) { a.tests[id] = y; return; }
      a.tests[id] = { best: Math.max(x.best || 0, y.best || 0), attempts: Math.max(x.attempts || 0, y.attempts || 0),
        passed: !!(x.passed || y.passed), last: (x.last || '') > (y.last || '') ? x.last : y.last };
    });
    return a;
  }
  let saveTimer = null, saving = false;
  function saveProgress(immediate) {
    storeLocal();
    if (!S.user) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      if (saving) return saveProgress();
      saving = true;
      try { const r = await API.save(S.user.login, S.user.passHash, S.progress); if (!r.ok) console.warn(r.error); }
      catch (e) { console.warn('Сақтау қатесі', e); }
      saving = false;
    }, immediate ? 50 : 2500);
  }
  function setUser(profile, passHash) {
    S.user = { login: profile.login, passHash, surname: profile.surname, name: profile.name, group: profile.group };
    let localP = null;
    try { localP = JSON.parse(localStorage.getItem('ip_progress_' + profile.login)); } catch (e) {}
    S.progress = mergeProgress(profile.progress || {}, localP || {});
    storeLocal();
  }
  function logout() {
    localStorage.removeItem('ip_user'); S.user = null; S.progress = emptyProgress();
    location.hash = '#/'; renderTop();
  }

  /* ================= Қолжетімділік ================= */
  const P = () => S.progress;
  const isTeacher = () => !!S.teacher;
  function sectionUnlocked(si) {
    if (isTeacher()) return true;
    if (si === 0) return true;
    const prev = SECTIONS[si - 1];
    return !!(P().tests[prev.id] && P().tests[prev.id].passed);
  }
  const sectionPassed = s => !!(P().tests[s.id] && P().tests[s.id].passed);
  function sectionPercent(s) {
    const tot = s.topics.length + 3;
    let d = s.topics.filter(t => P().viewed[t.id]).length;
    if ((P().video[s.id] || 0) >= 80) d++;
    if (P().trainers[s.id]) d++;
    if (sectionPassed(s)) d++;
    return Math.round(d / tot * 100);
  }
  const passedCount = () => SECTIONS.filter(sectionPassed).length;

  /* ================= Жоғарғы панель ================= */
  function renderTop() {
    const box = $('#topActions');
    const demo = !API.remote ? '<span class="mode-badge" title="config.js ішінде API_URL берілмеген – деректер тек осы браузерде сақталады">Демо режим</span>' : '';
    if (S.user) {
      const ini = ((S.user.name || '')[0] || '') + ((S.user.surname || '')[0] || '');
      box.innerHTML = demo + `<button class="user-chip" id="uchip"><span class="avatar">${esc(ini.toUpperCase())}</span><span class="nm">${esc(S.user.name)} · ${esc(S.user.group)}</span></button>`;
      $('#uchip').onclick = () => {
        const m = modal(`<h2 style="margin-top:0">${esc(S.user.surname)} ${esc(S.user.name)}</h2>
          <p class="muted">Тобы: <b>${esc(S.user.group)}</b> · Логин: <b>${esc(S.user.login)}</b></p>
          <p>Өткен бөлімдер: <b>${passedCount()} / ${SECTIONS.length}</b> — <span class="lvl">${levelName(passedCount())}</span></p>
          <div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn primary" href="#/profile">Менің нәтижем</a><button class="btn danger" id="lo">Шығу</button></div>`);
        $('#lo', m.el).onclick = () => { m.close(); logout(); };
        $('a', m.el).onclick = () => m.close();
      };
    } else {
      box.innerHTML = demo + '<a class="btn ghost" href="#/register">Тіркелу</a><a class="btn primary" href="#/login">Кіру</a>';
    }
  }
  $('#themeBtn').onclick = () => {
    const l = document.documentElement.classList.toggle('light');
    localStorage.setItem('ip_theme', l ? 'light' : 'dark');
    $('#themeBtn').textContent = l ? '☾' : '☀';
  };
  $('#themeBtn').textContent = document.documentElement.classList.contains('light') ? '☾' : '☀';
  $('#burger').onclick = () => $('#nav').classList.toggle('open');
  $('#collegeName').textContent = C.COLLEGE;

  /* ================= Мазмұн блоктарын көрсету ================= */
  function renderBlocks(blocks) {
    let h = '', ul = false;
    const closeUl = () => { if (ul) { h += '</ul>'; ul = false; } };
    blocks.forEach(b => {
      if (b.t === 'li') { if (!ul) { h += '<ul>'; ul = true; } h += '<li>' + esc(b.x) + '</li>'; return; }
      closeUl();
      if (b.t === 'h') h += '<h3>' + esc(b.x) + '</h3>';
      else if (b.t === 'p') h += '<p>' + esc(b.x) + '</p>';
      else if (b.t === 'code') h += '<pre class="code">' + esc(b.x) + '</pre>';
      else if (b.t === 'ex' || b.t === 'warn') {
        const l = b.lines.slice();
        let title = '';
        if (l.length > 1 && l[0].length < 40) title = l.shift();
        h += `<div class="box ${b.t}">${title ? '<div class="t">' + esc(title) + '</div>' : ''}${l.map(x => '<div>' + esc(x) + '</div>').join('')}</div>`;
      } else if (b.t === 'table') {
        const [head, ...rows] = b.rows;
        h += '<div class="tbl-wrap"><table class="data"><thead><tr>' + head.map(c => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' +
          rows.map(r => '<tr>' + r.map(c => '<td>' + esc(c).replace(/\n/g, '<br>') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
      }
    });
    closeUl();
    return h;
  }
  function ytId(u) { const m = String(u).match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{11})/); return m ? m[1] : null; }

  /* ================= Бүйір панелі ================= */
  function sidebar(sec, activeId) {
    const si = SECTIONS.indexOf(sec);
    const unlocked = sectionUnlocked(si);
    const items = [];
    items.push({ id: 'sec', num: '▶', title: 'Бөлімнің бейнесабағы', href: '#/section/' + sec.id, sub: (P().video[sec.id] || 0) >= 80 ? ['ok', 'Көрілді'] : ['acc', 'Бейне · ' + (META[sec.id] ? Math.round((P().video[sec.id] || 0)) + '%' : '')] });
    sec.topics.forEach((t, i) => items.push({ id: t.id, num: t.id.split('.').slice(1).join('.'), title: shortTitle(t.title), href: '#/topic/' + t.id,
      sub: P().viewed[t.id] ? ['ok', 'Оқылды ✓'] : ['', 'Оқу'] }));
    items.push({ id: 'trainer', num: '🎮', title: 'Интерактивті тренажер', href: '#/trainer/' + sec.id, sub: P().trainers[sec.id] ? ['ok', 'Орындалды ✓'] : ['', META[sec.id].trainer] });
    const tr = P().tests[sec.id];
    items.push({ id: 'test', num: '📝', title: 'Бөлім тесті', href: '#/test/' + sec.id,
      sub: tr ? (tr.passed ? ['ok', 'Өтті · ' + tr.best + '%'] : ['acc', 'Үздік нәтиже ' + tr.best + '% · ' + C.PASS_PERCENT + '% керек']) : ['acc', 'Келесі бөлімді ашады'] });
    const dots = sec.topics.map(t => `<span class="dot ${t.id === activeId ? 'cur' : P().viewed[t.id] ? 'seen' : ''}"></span>`).join('') +
      `<span class="dot ${sectionPassed(sec) ? 'done' : ''}" title="Тест"></span>`;
    return `<aside class="side">
      <div class="side-head"><h3>${esc(META[sec.id].icon)} ${esc(shortSec(sec.title))}</h3>
        <div class="muted" style="font-size:14px">ОН ${esc(sec.id)} · ${sec.topics.length} тақырып · ${sectionPercent(sec)}% орындалды</div>
        <div class="dots">${dots}</div></div>
      <div class="side-list">${items.map(it => {
        const locked = !unlocked;
        return `<a class="side-item ${it.id === activeId ? 'active' : ''} ${locked ? 'locked' : ''}" href="${locked ? '#/section/' + sec.id : it.href}">
          <span class="num">${esc(it.num)}</span><span>${esc(it.title)}<span class="sub ${it.sub[0]}">${locked ? '🔒 Жабық' : esc(it.sub[1])}</span></span></a>`;
      }).join('')}</div>
      <div class="side-sections"><div class="lbl">Курстың барлық бөлімдері</div>
        ${SECTIONS.map((s, i) => `<button class="sec-btn ${s === sec ? 'cur' : ''}" data-go="#/section/${s.id}">
          <span>${i + 1}. ${esc(shortSec(s.title))}</span><span class="n">${sectionPassed(s) ? '✅' : sectionUnlocked(i) ? s.topics.length + ' тақ.' : '🔒'}</span></button>`).join('')}
      </div></aside>`;
  }
  function bindSide() { $$('.sec-btn').forEach(b => b.onclick = () => { location.hash = b.dataset.go; }); }
  const shortTitle = t => t.length > 90 ? t.slice(0, 88).replace(/[\s,.]+\S*$/, '') + '…' : t;
  const shortSec = t => t;

  function needLogin() {
    if (S.user || isTeacher()) return false;
    app.innerHTML = `<div class="wrap"><div class="card auth-box" style="text-align:center">
      <div class="lock"><div class="hexicon" style="margin:0 auto 10px">🔒</div></div>
      <h2 style="margin-top:0">Сабақтарды көру үшін жүйеге кіріңіз</h2>
      <p class="muted">Тіркелу оқытушыға сіздің деңгейіңізді көруге мүмкіндік береді. Прогресс кез келген құрылғыдан сақталады.</p>
      <div style="display:flex;gap:10px;justify-content:center"><a class="btn primary" href="#/register">Тіркелу</a><a class="btn" href="#/login">Кіру</a></div></div></div>`;
    return true;
  }
  function lockedScreen(sec) {
    const si = SECTIONS.indexOf(sec);
    const prev = SECTIONS[si - 1];
    return `<div class="player hex-bg"><div class="lock"><div class="hexicon">🔒</div>
      <div style="font-size:18px;max-width:520px">Бұл бөлім алдыңғы бөлімнің тестін <b>${C.PASS_PERCENT}%</b> және одан жоғары нәтижемен тапсырғаннан кейін ашылады.</div>
      <a class="btn primary" href="#/test/${prev.id}">«${esc(shortSec(prev.title))}» тестін тапсыру</a></div></div>`;
  }

  /* ================= БЕТТЕР ================= */
  const routes = {};

  routes.home = () => {
    const pc = passedCount();
    app.innerHTML = `<div class="wrap">
      <section class="hero hex-bg"><div class="glow"></div>
        <div class="crumbs" style="color:#c9d2ee">ЖБП 6 · 06120100 «Есептеу техникасы және ақпараттық желілер»</div>
        <h1>«${esc(C.COURSE_TITLE)}» пәні бойынша онлайн оқыту платформасы</h1>
        <p>7 бөлім, 48 тақырып: анимациялық бейнесабақтар, интерактивті презентациялар, тренажерлар және бөлім тесттері. Әр бөлім алдыңғы бөлімнің тестін тапсырғаннан кейін ашылады.</p>
        <div class="cta">${S.user ? `<a class="btn primary" href="#/course">Оқуды жалғастыру →</a><a class="btn" href="#/profile">Менің нәтижем</a>`
          : `<a class="btn primary" href="#/register">Тіркеліп, оқуды бастау</a><a class="btn" href="#/login">Менде аккаунт бар</a>`}</div>
      </section>
      ${S.user ? `<div class="card" style="margin-top:20px;display:flex;gap:20px;align-items:center;flex-wrap:wrap">
        <div style="flex:1;min-width:220px"><div class="muted" style="font-size:14px">Сәлем, ${esc(S.user.name)}! Сіздің деңгейіңіз</div>
        <div style="font-size:22px;font-weight:800">${levelName(pc)} · ${pc}/${SECTIONS.length} бөлім</div></div>
        <div style="flex:2;min-width:220px"><div class="progress"><i style="width:${Math.round(pc / SECTIONS.length * 100)}%"></i></div></div></div>` : ''}
      <h2>Курс бөлімдері</h2>
      ${courseGrid()}
      <div class="features">
        <div class="feature"><div class="big">🎬</div><b>Бейнесабақтар</b><div class="muted">Әр бөлімге қазақ тіліндегі анимациялық бейне</div></div>
        <div class="feature"><div class="big">🖥️</div><b>Презентациялар</b><div class="muted">Әр тақырыптың интерактивті слайдтары және PPTX</div></div>
        <div class="feature"><div class="big">🎮</div><b>Тренажерлар</b><div class="muted">SQL, HTML/CSS, логикалық вентильдер, шифрлау және т.б.</div></div>
        <div class="feature"><div class="big">📊</div><b>Статистика</b><div class="muted">Оқытушы әр студенттің деңгейін көріп отырады</div></div>
      </div></div>`;
  };
  function courseGrid() {
    return `<div class="grid-sec">${SECTIONS.map((s, i) => {
      const m = META[s.id], un = sectionUnlocked(i), pass = sectionPassed(s), pct = S.user ? sectionPercent(s) : 0;
      return `<a class="sec-card ${un ? '' : 'locked'}" href="#/section/${s.id}">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="ic" style="background:${m.color}22;color:${m.color}">${m.icon}</span>
          ${pass ? '<span class="badge ok">✓ Тест тапсырылды</span>' : un ? '<span class="badge go">Ашық</span>' : '<span class="badge lock">🔒 Жабық</span>'}</div>
        <div class="muted" style="font-size:13px;font-weight:700">БӨЛІМ ${i + 1} · ОН ${s.id}</div>
        <h3>${esc(s.title)}</h3>
        <div class="foot"><span>${s.topics.length} тақырып · бейне · тренажер · тест</span><span>${pct}%</span></div>
        <div class="progress"><i style="width:${pct}%"></i></div></a>`;
    }).join('')}</div>`;
  }

  routes.course = () => {
    app.innerHTML = `<div class="wrap"><div class="crumbs"><a href="#/">Басты бет</a> / Курс</div>
      <h1>Курс бағдарламасы</h1><p class="muted">Бөлімдер ретімен ашылады: бөлім соңындағы тесттен ${C.PASS_PERCENT}% жинасаңыз, келесі бөлім ашылады.</p>
      ${courseGrid()}</div>`;
  };

  /* ---------- Тіркелу / Кіру ---------- */
  routes.register = () => {
    app.innerHTML = `<div class="wrap"><div class="card auth-box">
      <h2 style="margin-top:0">Студентті тіркеу</h2>
      <p class="muted" style="margin-top:-6px">Аты-жөніңізді толық және дұрыс жазыңыз – оқытушы сіздің нәтижеңізді осы атпен көреді.</p>
      <form id="rf" autocomplete="on">
        <div class="field"><label>Тегі</label><input name="surname" required maxlength="40" placeholder="Мысалы: Серікұлы"></div>
        <div class="field"><label>Аты</label><input name="name" required maxlength="40" placeholder="Мысалы: Айбек"></div>
        <div class="field"><label>Тобы</label><input name="group" required maxlength="30" placeholder="Мысалы: ЕТ-9-26-2"><span class="hint">Тобыңызды өзіңіз жазыңыз</span></div>
        <div class="field"><label>Логин</label><input name="login" required maxlength="40" pattern="[A-Za-z0-9_.\\-]{3,40}" placeholder="латынша, мысалы: aibek_s" autocomplete="username"><span class="hint">Латын әріптері, сандар, _ . - (3–40 таңба)</span></div>
        <div class="field"><label>Құпиясөз</label><input name="password" type="password" required minlength="4" autocomplete="new-password"></div>
        <div class="field"><label>Құпиясөзді қайталаңыз</label><input name="password2" type="password" required minlength="4" autocomplete="new-password"></div>
        <div class="err" id="rerr"></div>
        <button class="btn primary" style="width:100%" type="submit">Тіркелу</button>
      </form>
      <div class="switch-auth">Аккаунтыңыз бар ма? <a href="#/login">Кіру</a></div></div></div>`;
    $('#rf').onsubmit = async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target).entries());
      Object.keys(f).forEach(k => { if (k.indexOf('password') < 0) f[k] = f[k].trim(); });
      const err = $('#rerr');
      if (f.password !== f.password2) { err.textContent = 'Құпиясөздер сәйкес емес'; return; }
      if (!/^[A-Za-z0-9_.\-]{3,40}$/.test(f.login)) { err.textContent = 'Логин тек латын әріптері мен сандардан тұруы керек'; return; }
      f.login = f.login.toLowerCase();
      const btn = $('button[type=submit]', e.target); btn.disabled = true; btn.textContent = 'Тіркелуде…';
      try {
        const r = await API.register(f);
        if (!r.ok) { err.textContent = r.error; btn.disabled = false; btn.textContent = 'Тіркелу'; return; }
        setUser(r.profile, r.passHash); saveProgress(true); renderTop();
        toast('Тіркелу сәтті өтті! Оқуды бастаңыз.');
        location.hash = '#/section/' + SECTIONS[0].id;
      } catch (ex) { err.textContent = 'Байланыс қатесі: ' + ex.message; btn.disabled = false; btn.textContent = 'Тіркелу'; }
    };
  };
  routes.login = () => {
    app.innerHTML = `<div class="wrap"><div class="card auth-box">
      <h2 style="margin-top:0">Студенттің кіруі</h2>
      <form id="lf"><div class="field"><label>Логин</label><input name="login" required autocomplete="username"></div>
        <div class="field"><label>Құпиясөз</label><input name="password" type="password" required autocomplete="current-password"></div>
        <div class="err" id="lerr"></div>
        <button class="btn primary" style="width:100%" type="submit">Кіру</button></form>
      <div class="switch-auth">Тіркелмегенсіз бе? <a href="#/register">Тіркелу</a><br>Құпиясөзді ұмытсаңыз, оқытушыға хабарласыңыз.<br><a href="#/teacher">Оқытушы ретінде кіру</a></div></div></div>`;
    $('#lf').onsubmit = async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target).entries());
      const btn = $('button[type=submit]', e.target); btn.disabled = true; btn.textContent = 'Тексерілуде…';
      try {
        const login = f.login.trim().toLowerCase();
        const r = await API.login(login, f.password);
        if (!r.ok) { $('#lerr').textContent = r.error; btn.disabled = false; btn.textContent = 'Кіру'; return; }
        setUser(r.profile, r.passHash); saveProgress(true); renderTop();
        toast('Қош келдіңіз, ' + r.profile.name + '!');
        location.hash = '#/course';
      } catch (ex) { $('#lerr').textContent = 'Байланыс қатесі: ' + ex.message; btn.disabled = false; btn.textContent = 'Кіру'; }
    };
  };

  /* ---------- Бөлім беті (бейне) ---------- */
  routes.section = id => {
    const sec = SECTIONS.find(s => s.id === id); if (!sec) return routes.home();
    if (needLogin()) return;
    const si = SECTIONS.indexOf(sec), m = META[sec.id], un = sectionUnlocked(si);
    let player;
    if (!un) player = lockedScreen(sec);
    else if (m.youtube) player = `<div class="player"><iframe src="https://www.youtube.com/embed/${esc(m.youtube)}?rel=0" allowfullscreen allow="accelerometer; autoplay; encrypted-media; picture-in-picture"></iframe></div>`;
    else player = `<div class="player"><video id="vid" controls preload="metadata" poster="${esc(m.poster)}" src="${esc(m.video)}"></video></div>`;
    const nextT = sec.topics[0];
    app.innerHTML = `<div class="wrap"><div class="layout"><div>
      <div class="crumbs"><a href="#/course">Курс</a> / Бөлім ${si + 1}. ${esc(sec.title)}</div>
      ${player}
      <div class="player-meta"><div><h1>${esc(m.videoTitle)}</h1>
        <div class="stats"><span>Бөлім ${si + 1} / ${SECTIONS.length}</span><span>ОН ${esc(sec.id)}</span><span>Көрілді: <b id="vpct">${Math.round(P().video[sec.id] || 0)}%</b></span></div></div>
        <div class="pager"><div class="row">${si > 0 ? `<a class="btn" href="#/section/${SECTIONS[si - 1].id}">Алдыңғы бөлім</a>` : ''}
          ${un ? `<a class="btn primary" href="#/topic/${nextT.id}">Бірінші тақырыпқа →</a>` : ''}</div></div></div>
      ${un ? `<div class="action-grid">
        <a class="action" href="#/topic/${nextT.id}"><div class="big">📖</div><b>Теория</b><span class="muted">${sec.topics.length} тақырып</span></a>
        <a class="action" href="#/topic/${nextT.id}?tab=slides"><div class="big">🖥️</div><b>Презентациялар</b><span class="muted">Әр тақырыпқа слайдтар</span></a>
        <a class="action" href="${esc(m.pptx)}" download><div class="big">⬇️</div><b>PPTX жүктеу</b><span class="muted">ОН ${sec.id} презентациясы</span></a>
        <a class="action" href="#/trainer/${sec.id}"><div class="big">🎮</div><b>Тренажер</b><span class="muted">${esc(m.trainer)}</span></a>
        <a class="action" href="#/test/${sec.id}"><div class="big">📝</div><b>Бөлім тесті</b><span class="muted">${C.TEST_QUESTIONS} сұрақ · ${C.PASS_PERCENT}% кем емес</span></a>
      </div>
      <h2>Бөлім тақырыптары</h2>
      <div class="topic-list">${sec.topics.map(t => `<a class="topic-row" href="#/topic/${t.id}"><span class="n">${t.id}</span><span>${esc(t.title)}</span>
        <span class="st">${P().viewed[t.id] ? '<span class="badge ok">✓</span>' : ''}</span></a>`).join('')}</div>` : ''}
      </div>${sidebar(sec, 'sec')}</div></div>`;
    bindSide();
    const v = $('#vid');
    if (v) {
      let last = 0;
      v.addEventListener('timeupdate', () => {
        if (!v.duration) return;
        const pct = Math.min(100, v.currentTime / v.duration * 100);
        if (pct > (P().video[sec.id] || 0) + 2 || (pct > 97 && (P().video[sec.id] || 0) < 100)) {
          P().video[sec.id] = Math.round(pct > 97 ? 100 : pct);
          $('#vpct').textContent = P().video[sec.id] + '%';
          if (Date.now() - last > 15000) { last = Date.now(); saveProgress(); } else storeLocal();
        }
      });
      v.addEventListener('pause', () => saveProgress());
      v.addEventListener('ended', () => { P().video[sec.id] = 100; saveProgress(true); toast('Бейнесабақ аяқталды ✓'); });
    }
  };

  /* ---------- Тақырып беті ---------- */
  routes.topic = (id, q) => {
    const T = TOPICS[id]; if (!T) return routes.home();
    if (needLogin()) return;
    const { t, s: sec, si, ti } = T;
    if (!sectionUnlocked(si)) { location.hash = '#/section/' + sec.id; return; }
    if (!P().viewed[t.id]) { P().viewed[t.id] = new Date().toISOString(); saveProgress(); }
    const tab = (q && q.tab) || 'theory';
    const prev = ti > 0 ? '#/topic/' + sec.topics[ti - 1].id : '#/section/' + sec.id;
    const next = ti < sec.topics.length - 1 ? '#/topic/' + sec.topics[ti + 1].id : '#/trainer/' + sec.id;
    const videos = t.links.filter(l => l.k === 'video'), res = t.links.filter(l => l.k === 'res');
    const tabs = [['theory', '📖 Теория'], ['slides', '🖥️ Презентация'], ['prac', '🛠️ Практикум'], ['self', '❓ Өзін-өзі тексеру'], ['media', '▶ Бейне және ресурстар']];
    app.innerHTML = `<div class="wrap"><div class="layout"><div>
      <div class="crumbs"><a href="#/course">Курс</a> / <a href="#/section/${sec.id}">Бөлім ${si + 1}. ${esc(sec.title)}</a></div>
      <div class="muted" style="font-weight:700;font-size:14px">ТАҚЫРЫП ${esc(t.id)} · ${ti + 1} / ${sec.topics.length}</div>
      <h1>${esc(t.title)}</h1>
      <div class="player-meta" style="margin-top:6px"><div class="stats"><span>${esc(t.type)}</span></div>
        <div class="pager"><div class="row"><a class="btn" href="${prev}">Алдыңғы</a><a class="btn primary" href="${next}">${ti < sec.topics.length - 1 ? 'Келесі тақырып' : 'Тренажерге өту'} →</a></div></div></div>
      <div class="tabs">${tabs.map(([k, n]) => `<button class="tab ${k === tab ? 'active' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>
      <div id="tabBody"></div>
      <div class="player-meta" style="border-top:1px solid var(--line);padding-top:18px;margin-top:30px"><span class="muted">Тақырып ${ti + 1} / ${sec.topics.length}</span>
        <div class="row" style="display:flex;gap:10px"><a class="btn" href="${prev}">← Алдыңғы</a><a class="btn primary" href="${next}">Келесі →</a></div></div>
      </div>${sidebar(sec, t.id)}</div></div>`;
    bindSide();
    const body = $('#tabBody');
    function show(k) {
      $$('.tab').forEach(b => b.classList.toggle('active', b.dataset.tab === k));
      if (k === 'theory') {
        body.innerHTML = `<div class="lesson"><div class="meta-box"><div><b>Бағалау критерийі:</b> ${esc(t.crit)}</div>
          <div><b>Жоспар:</b><ol class="plan-list">${t.plan.map(p => '<li>' + esc(p) + '</li>').join('')}</ol></div></div>
          ${renderBlocks(t.blocks)}</div>`;
      } else if (k === 'slides') {
        body.innerHTML = '<div id="slidesHost"></div><p class="muted" style="margin-top:10px">Пернетақта: ← → слайдтарды ауыстыру, F – толық экран. Бөлімнің толық презентациясы: <a href="' + esc(META[sec.id].pptx) + '" download>PPTX жүктеу</a></p>';
        Slides.mount($('#slidesHost'), t, sec, si, () => { if (!P().slides[t.id]) { P().slides[t.id] = new Date().toISOString(); saveProgress(); } });
      } else if (k === 'prac') {
        body.innerHTML = t.prac ? `<div class="lesson"><h2 style="margin-top:0">${esc(t.prac.name)}</h2>${renderBlocks(t.prac.blocks)}
          <div class="box warn"><div class="t">Деңгейлер</div><div>А – базалық (60 баллға дейін), В – орта (+25 балл), С – жоғары (+15 балл). Орындалған жұмысты «Тегі_Тақырып_№» атауымен оқытушыға тапсырыңыз.</div></div></div>` : '<p class="muted">Практикум жоқ.</p>';
      } else if (k === 'self') {
        body.innerHTML = `<div class="lesson"><p class="muted">Төмендегі сұрақтарға ауызша немесе дәптерге жауап беріңіз. Жауап бере алмасаңыз, теорияны қайта қараңыз.</p>
          <ol class="selfq">${t.self.map(x => '<li>' + esc(x) + '</li>').join('')}</ol>
          <a class="btn primary" href="#/test/${sec.id}">Бөлім тестіне өту</a></div>`;
      } else if (k === 'media') {
        body.innerHTML = `<div class="lesson">
          <h3 style="margin-top:0">Бөлімнің анимациялық бейнесабағы</h3>
          <a class="link-item" href="#/section/${sec.id}"><span class="ic">🎬</span><span>${esc(META[sec.id].videoTitle)} <span class="muted">(платформадағы бейне)</span></span></a>
          ${videos.length ? '<h3>Қосымша бейнесабақтар</h3>' : ''}
          <div class="links">${videos.map((v, i) => {
            const y = ytId(v.u);
            return `<div>${y ? `<div class="yt-wrap hex-bg" data-yt="${y}" style="cursor:pointer;display:grid;place-items:center"><button class="btn primary">▶ ${esc(v.t)}</button></div>` : ''}
              <a class="link-item" href="${esc(v.u)}" target="_blank" rel="noopener"><span class="ic">▶</span><span>${esc(v.t)}</span></a></div>`;
          }).join('')}</div>
          ${res.length ? '<h3>Онлайн-ресурстар</h3>' : ''}
          <div class="links">${res.map(r => `<a class="link-item" href="${esc(r.u)}" target="_blank" rel="noopener"><span class="ic">🔗</span><span>${esc(r.t)}</span></a>`).join('')}</div></div>`;
        $$('[data-yt]', body).forEach(w => w.onclick = () => {
          w.innerHTML = `<iframe src="https://www.youtube.com/embed/${w.dataset.yt}?autoplay=1&rel=0" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
          w.onclick = null; w.style.cursor = 'default';
        });
      }
    }
    $$('.tab').forEach(b => b.onclick = () => show(b.dataset.tab));
    show(tab);
  };

  /* ---------- Тренажер ---------- */
  routes.trainer = id => {
    const sec = SECTIONS.find(s => s.id === id); if (!sec) return routes.home();
    if (needLogin()) return;
    const si = SECTIONS.indexOf(sec);
    if (!sectionUnlocked(si)) { location.hash = '#/section/' + sec.id; return; }
    app.innerHTML = `<div class="wrap"><div class="layout"><div>
      <div class="crumbs"><a href="#/course">Курс</a> / <a href="#/section/${sec.id}">Бөлім ${si + 1}. ${esc(sec.title)}</a> / Тренажер</div>
      <h1>🎮 ${esc(META[sec.id].trainer)}</h1>
      <p class="muted">Тапсырмаларды орындап, біліміңізді бекітіңіз. ${P().trainers[sec.id] ? '<span class="badge ok">✓ Тренажер орындалды</span>' : 'Барлық бөліктерді орындасаңыз, тренажер «орындалды» деп белгіленеді.'}</p>
      <div id="trHost" class="trainer"></div>
      <div class="player-meta" style="border-top:1px solid var(--line);padding-top:18px;margin-top:24px"><a class="btn" href="#/topic/${sec.topics[sec.topics.length - 1].id}">← Соңғы тақырып</a>
        <a class="btn primary" href="#/test/${sec.id}">Бөлім тестіне өту →</a></div>
      </div>${sidebar(sec, 'trainer')}</div></div>`;
    bindSide();
    Trainers.mount(sec.id, $('#trHost'), () => {
      if (!P().trainers[sec.id]) { P().trainers[sec.id] = new Date().toISOString(); saveProgress(true); toast('Тренажер орындалды ✓'); }
    });
  };

  /* ---------- Тест ---------- */
  routes.test = id => {
    const sec = SECTIONS.find(s => s.id === id); if (!sec) return routes.home();
    if (needLogin()) return;
    const si = SECTIONS.indexOf(sec);
    if (!sectionUnlocked(si)) { location.hash = '#/section/' + sec.id; return; }
    const pool = (COURSE.tests[sec.id] || []).filter(q => typeof q.a === 'number').concat(window.EXTRA_TESTS[sec.id] || []);
    const N = Math.min(C.TEST_QUESTIONS, pool.length);
    const prevRes = P().tests[sec.id];
    app.innerHTML = `<div class="wrap"><div class="layout"><div>
      <div class="crumbs"><a href="#/course">Курс</a> / <a href="#/section/${sec.id}">Бөлім ${si + 1}. ${esc(sec.title)}</a> / Тест</div>
      <h1>📝 Бөлім тесті: ОН ${esc(sec.id)}</h1>
      <div id="testHost"><div class="card">
        <p><b>${N}</b> сұрақ, әрқайсысында бір дұрыс жауап. Сұрақтар мен жауап нұсқалары әр әрекетте араласады.</p>
        <p>Келесі бөлім ашылуы үшін кемінде <b>${C.PASS_PERCENT}%</b> жинау қажет. Әрекет саны шектелмеген, ең жақсы нәтиже сақталады.</p>
        ${prevRes ? `<p>Сіздің үздік нәтижеңіз: <b>${prevRes.best}%</b> (${prevRes.attempts} әрекет) ${prevRes.passed ? '<span class="badge ok">✓ Өтті</span>' : ''}</p>` : ''}
        ${isTeacher() && !S.user ? '<p class="muted">Оқытушы режимі: нәтиже сақталмайды.</p>' : ''}
        <button class="btn primary" id="startT">Тестті бастау</button></div></div>
      </div>${sidebar(sec, 'test')}</div></div>`;
    bindSide();
    $('#startT').onclick = () => runTest(sec, si, pool, N);
  };
  function runTest(sec, si, pool, N) {
    const qs = shuffle(pool).slice(0, N).map(q => {
      const idx = shuffle(q.o.map((_, i) => i));
      return { q: q.q, o: idx.map(i => q.o[i]), a: idx.indexOf(q.a) };
    });
    const ans = new Array(qs.length).fill(-1);
    const host = $('#testHost');
    host.innerHTML = `<div class="test-bar"><span id="cnt">0 / ${qs.length}</span><div class="progress"><i id="tbar" style="width:0"></i></div></div>
      ${qs.map((q, i) => `<div class="q-card" data-i="${i}"><div class="qn">СҰРАҚ ${i + 1}</div><div class="qt">${esc(q.q)}</div>
        ${q.o.map((o, j) => `<div class="opt" data-j="${j}"><span class="l">${'ABCD'[j]}</span><span>${esc(o)}</span></div>`).join('')}</div>`).join('')}
      <div style="display:flex;gap:10px;align-items:center"><button class="btn primary" id="finish" disabled>Тестті аяқтау</button><span class="muted" id="left">Барлық сұраққа жауап беріңіз</span></div>`;
    $$('.q-card', host).forEach(card => {
      const i = +card.dataset.i;
      $$('.opt', card).forEach(o => o.onclick = () => {
        ans[i] = +o.dataset.j;
        $$('.opt', card).forEach(x => x.classList.toggle('sel', x === o));
        const done = ans.filter(a => a >= 0).length;
        $('#cnt').textContent = done + ' / ' + qs.length;
        $('#tbar').style.width = (done / qs.length * 100) + '%';
        $('#finish').disabled = done < qs.length;
        $('#left').textContent = done < qs.length ? 'Қалды: ' + (qs.length - done) : 'Дайын!';
      });
    });
    $('#finish').onclick = async () => {
      const correct = qs.reduce((n, q, i) => n + (ans[i] === q.a ? 1 : 0), 0);
      const pct = Math.round(correct / qs.length * 100);
      const passed = pct >= C.PASS_PERCENT;
      const wasUnlocked = si + 1 < SECTIONS.length && sectionUnlocked(si + 1);
      if (S.user) {
        const old = P().tests[sec.id] || { best: 0, attempts: 0, passed: false };
        P().tests[sec.id] = { best: Math.max(old.best || 0, pct), attempts: (old.attempts || 0) + 1, passed: old.passed || passed, last: new Date().toISOString() };
        storeLocal();
        API.attempt(S.user.login, S.user.passHash, P(), { section: sec.id, correct, total: qs.length, percent: pct, passed })
          .then(r => { if (!r.ok) toast('Нәтижені серверге сақтау қатесі: ' + r.error, 4000); })
          .catch(() => toast('Интернет байланысы жоқ – нәтиже кейін сақталады', 4000));
      }
      // жауаптарды көрсету
      $$('.q-card', host).forEach((card, i) => {
        $$('.opt', card).forEach(o => {
          const j = +o.dataset.j; o.onclick = null; o.style.cursor = 'default';
          if (j === qs[i].a && (passed || ans[i] === j)) o.classList.add('right');
          if (ans[i] === j && j !== qs[i].a) o.classList.add('wrong');
        });
      });
      $('#finish').remove(); $('#left').remove(); $('.test-bar', host).remove();
      const nextSec = SECTIONS[si + 1];
      const res = document.createElement('div');
      res.className = 'card result ' + (passed ? 'pass' : 'fail');
      res.innerHTML = `<div class="score">${pct}%</div><h2>${passed ? 'Құттықтаймыз! Тест сәтті тапсырылды 🎉' : 'Әзірге жеткіліксіз'}</h2>
        <p>Дұрыс жауап: <b>${correct}</b> / ${qs.length} · Баға: <b>«${grade(pct)}»</b></p>
        <p class="muted">${passed ? (nextSec ? (wasUnlocked ? 'Келесі бөлім бұрыннан ашық.' : `«${esc(nextSec.title)}» бөлімі ашылды!`) : 'Сіз курстың барлық бөлімін аяқтадыңыз!')
          : `Келесі бөлім ашылуы үшін ${C.PASS_PERCENT}% қажет. Қате жауаптар қызылмен белгіленді – теорияны қайталап, қайта тапсырыңыз.`}</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
          ${passed && nextSec ? `<a class="btn primary" href="#/section/${nextSec.id}">Келесі бөлімге →</a>` : ''}
          <button class="btn ${passed ? '' : 'primary'}" id="again">Қайта тапсыру</button>
          <a class="btn" href="#/section/${sec.id}">Бөлімге оралу</a></div>`;
      host.prepend(res);
      $('#again', res).onclick = () => runTest(sec, si, pool, N);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      // бүйір панелін жаңарту
      const side = $('.side'); if (side) { side.outerHTML = sidebar(sec, 'test'); bindSide(); }
    };
  }

  /* ---------- Глоссарий ---------- */
  routes.glossary = () => {
    app.innerHTML = `<div class="wrap"><div class="crumbs"><a href="#/">Басты бет</a> / Глоссарий</div><h1>Глоссарий</h1>
      <input class="inp" id="gq" placeholder="Терминді іздеу…" style="max-width:420px;margin-bottom:16px">
      <div class="tbl-wrap"><table class="data"><thead><tr><th style="width:30%">Термин</th><th>Анықтамасы</th></tr></thead><tbody id="gb"></tbody></table></div></div>`;
    const draw = q => {
      q = (q || '').toLowerCase();
      $('#gb').innerHTML = COURSE.glossary.filter(g => !q || (g.term + ' ' + g.def).toLowerCase().includes(q))
        .map(g => `<tr><td><b>${esc(g.term)}</b></td><td>${esc(g.def)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">Табылмады</td></tr>';
    };
    $('#gq').oninput = e => draw(e.target.value); draw('');
  };

  /* ---------- Студент профилі ---------- */
  routes.profile = () => {
    if (needLogin()) return;
    if (!S.user) { location.hash = '#/teacher'; return; }
    const pc = passedCount();
    app.innerHTML = `<div class="wrap"><div class="crumbs"><a href="#/">Басты бет</a> / Менің нәтижем</div>
      <h1>${esc(S.user.surname)} ${esc(S.user.name)}</h1><p class="muted">Тобы: <b>${esc(S.user.group)}</b> · Логин: ${esc(S.user.login)}</p>
      <div class="kpis"><div class="kpi"><div class="v">${pc}/${SECTIONS.length}</div><div class="l">Өткен бөлімдер</div></div>
        <div class="kpi"><div class="v" style="font-size:20px">${levelName(pc)}</div><div class="l">Деңгей</div></div>
        <div class="kpi"><div class="v">${Object.keys(P().viewed).length}/48</div><div class="l">Оқылған тақырыптар</div></div>
        <div class="kpi"><div class="v">${Object.keys(P().trainers).length}/7</div><div class="l">Орындалған тренажерлар</div></div></div>
      <div class="tbl-wrap"><table class="stat"><thead><tr><th class="l">Бөлім</th><th>Тақырыптар</th><th>Бейне</th><th>Тренажер</th><th>Тест (үздік)</th><th>Әрекет</th><th>Күйі</th></tr></thead><tbody>
      ${SECTIONS.map((s, i) => { const t = P().tests[s.id];
        return `<tr><td class="l">${i + 1}. ${esc(s.title)}</td><td>${s.topics.filter(x => P().viewed[x.id]).length}/${s.topics.length}</td>
          <td>${Math.round(P().video[s.id] || 0)}%</td><td>${P().trainers[s.id] ? '✅' : '—'}</td>
          <td>${t ? `<span class="cell g${grade(t.best)}">${t.best}%</span>` : '<span class="cell na">—</span>'}</td><td>${t ? t.attempts : 0}</td>
          <td>${sectionPassed(s) ? '<span class="badge ok">Өтті</span>' : sectionUnlocked(i) ? '<span class="badge go">Ашық</span>' : '<span class="badge lock">🔒</span>'}</td></tr>`; }).join('')}
      </tbody></table></div></div>`;
  };

  /* ---------- Оқытушы ---------- */
  routes.teacher = () => {
    if (!S.teacher) {
      app.innerHTML = `<div class="wrap"><div class="card auth-box"><h2 style="margin-top:0">👩‍🏫 Оқытушының кіруі</h2>
        <p class="muted" style="margin-top:-6px">Студенттердің статистикасын көру үшін оқытушы логині мен құпиясөзін енгізіңіз.</p>
        <form id="tf"><div class="field"><label>Логин</label><input name="l" required autocomplete="username"></div>
        <div class="field"><label>Құпиясөз</label><input name="p" type="password" required autocomplete="current-password"></div>
        <div class="err" id="terr"></div><button class="btn primary" style="width:100%">Кіру</button></form></div></div>`;
      $('#tf').onsubmit = async e => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.target).entries());
        const btn = $('button', e.target); btn.disabled = true; btn.textContent = 'Тексерілуде…';
        try {
          const r = await API.teacher(f.l.trim(), f.p);
          if (!r.ok) { $('#terr').textContent = r.error; btn.disabled = false; btn.textContent = 'Кіру'; return; }
          S.teacher = { login: f.l.trim(), pass: f.p }; sessionStorage.setItem('ip_teacher', JSON.stringify(S.teacher));
          renderTeacher(r);
        } catch (ex) { $('#terr').textContent = 'Байланыс қатесі: ' + ex.message; btn.disabled = false; btn.textContent = 'Кіру'; }
      };
      return;
    }
    app.innerHTML = '<div class="wrap"><p class="muted">Деректер жүктелуде…</p></div>';
    API.teacher(S.teacher.login, S.teacher.pass).then(r => {
      if (!r.ok) { S.teacher = null; sessionStorage.removeItem('ip_teacher'); return routes.teacher(); }
      renderTeacher(r);
    }).catch(ex => { app.innerHTML = '<div class="wrap"><p class="err">Байланыс қатесі: ' + esc(ex.message) + '</p></div>'; });
  };

  function studentStats(st) {
    const p = normProgress(st.progress);
    const row = { st, p, passed: 0, avg: 0, viewed: Object.keys(p.viewed).length, trainers: Object.keys(p.trainers).length, sec: {} };
    let sum = 0, n = 0;
    SECTIONS.forEach(s => {
      const t = p.tests[s.id];
      row.sec[s.id] = t || null;
      if (t && t.passed) row.passed++;
      if (t) { sum += t.best || 0; n++; }
    });
    row.avg = n ? Math.round(sum / n) : 0;
    row.overall = Math.round((row.passed / SECTIONS.length) * 100);
    return row;
  }

  function renderTeacher(data) {
    const rows = (data.students || []).map(studentStats);
    const attempts = data.attempts || [];
    const groups = Array.from(new Set(rows.map(r => r.st.group))).sort();
    let sortKey = 'name', sortDir = 1, gFilter = '', q = '';
    app.innerHTML = `<div class="wrap">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div><div class="crumbs">Оқытушы панелі</div><h1 style="margin:0">📊 Студенттер статистикасы</h1></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="tRef">↻ Жаңарту</button><button class="btn" id="tCsv">⬇ Excel (CSV)</button>
        <a class="btn" href="#/course">Курсты қарау</a><button class="btn danger" id="tOut">Шығу</button></div></div>
      ${!API.remote ? '<div class="box warn" style="margin-top:16px"><div class="t">Демо режим</div><div>Сервер (API_URL) қосылмаған: мұнда тек осы браузерде тіркелген студенттер көрінеді. Барлық студенттің деректерін бір жерде жинау үшін НҰСҚАУЛЫҚ.md бойынша Google Sheets серверін қосыңыз.</div></div>' : ''}
      <div class="kpis" id="kpis"></div>
      <div class="two-col" style="margin-bottom:10px">
        <div class="card"><h3 style="margin-top:0">Бөлімдер бойынша тест тапсырғандар</h3><div id="chSec"></div></div>
        <div class="card"><h3 style="margin-top:0">Топтар бойынша орташа үлгерім</h3><div id="chGrp"></div></div></div>
      <h2>Студенттер тізімі</h2>
      <div class="filters"><select class="inp" id="fg"><option value="">Барлық топтар</option>${groups.map(g => `<option>${esc(g)}</option>`).join('')}</select>
        <input class="inp" id="fq" placeholder="Аты-жөні бойынша іздеу…"><button class="btn small" id="gRen">✏️ Топ атауын өзгерту</button><span class="muted" id="fcount"></span></div>
      <div class="tbl-wrap"><table class="stat"><thead><tr>
        <th class="l" data-k="name">Аты-жөні ⇅</th><th data-k="group">Тобы ⇅</th><th data-k="passed">Деңгей ⇅</th>
        ${SECTIONS.map(s => `<th data-k="s${s.id}" title="${esc(s.title)}">ОН ${s.id}</th>`).join('')}
        <th data-k="avg">Орташа ⇅</th><th data-k="viewed">Тақырып ⇅</th><th data-k="last">Соңғы кіру ⇅</th></tr></thead><tbody id="tb"></tbody></table></div>
      <h2>Соңғы тест әрекеттері</h2>
      <div class="tbl-wrap" style="max-height:420px;overflow:auto"><table class="stat"><thead><tr><th class="l">Уақыты</th><th class="l">Студент</th><th>Тобы</th><th>Бөлім</th><th>Нәтиже</th><th>Өтті</th></tr></thead>
        <tbody id="ab"></tbody></table></div></div>`;

    const filtered = () => rows.filter(r => (!gFilter || r.st.group === gFilter) &&
      (!q || (r.st.surname + ' ' + r.st.name + ' ' + r.st.login).toLowerCase().includes(q)));
    function draw() {
      const list = filtered();
      // KPI
      const n = list.length || 1;
      const active7 = list.filter(r => r.st.lastActive && (Date.now() - new Date(r.st.lastActive)) < 7 * 864e5).length;
      $('#kpis').innerHTML = `
        <div class="kpi"><div class="v">${list.length}</div><div class="l">Студенттер${gFilter ? ' (' + esc(gFilter) + ')' : ''}</div></div>
        <div class="kpi"><div class="v">${(list.reduce((a, r) => a + r.passed, 0) / n).toFixed(1)}</div><div class="l">Орташа өткен бөлім (7-ден)</div></div>
        <div class="kpi"><div class="v">${Math.round(list.reduce((a, r) => a + r.avg, 0) / n)}%</div><div class="l">Тесттің орташа нәтижесі</div></div>
        <div class="kpi"><div class="v">${list.filter(r => r.passed === SECTIONS.length).length}</div><div class="l">Курсты толық аяқтағандар</div></div>
        <div class="kpi"><div class="v">${active7}</div><div class="l">Соңғы 7 күнде белсенді</div></div>`;
      $('#chSec').innerHTML = SECTIONS.map(s => {
        const c = list.filter(r => r.sec[s.id] && r.sec[s.id].passed).length;
        const pct = list.length ? Math.round(c / list.length * 100) : 0;
        return `<div class="chart-row"><span>ОН ${s.id} ${META[s.id].icon}</span><div class="bar"><i style="width:${pct}%"></i></div><b>${c}</b></div>`;
      }).join('');
      $('#chGrp').innerHTML = groups.map(g => {
        const gr = rows.filter(r => r.st.group === g);
        const pct = gr.length ? Math.round(gr.reduce((a, r) => a + r.overall, 0) / gr.length) : 0;
        return `<div class="chart-row"><span title="${esc(g)}">${esc(g)}</span><div class="bar"><i style="width:${pct}%"></i></div><b>${pct}%</b></div>`;
      }).join('') || '<p class="muted">Әзірге деректер жоқ</p>';
      // кесте
      const key = r => {
        if (sortKey === 'name') return (r.st.surname + ' ' + r.st.name).toLowerCase();
        if (sortKey === 'group') return r.st.group;
        if (sortKey === 'last') return r.st.lastActive ? new Date(r.st.lastActive).getTime() : 0;
        if (sortKey[0] === 's') { const t = r.sec[sortKey.slice(1)]; return t ? t.best : -1; }
        return r[sortKey];
      };
      list.sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * sortDir; });
      $('#fcount').textContent = list.length + ' студент';
      $('#tb').innerHTML = list.map((r, i) => `<tr data-login="${esc(r.st.login)}" style="cursor:pointer">
        <td class="l"><b>${esc(r.st.surname)} ${esc(r.st.name)}</b></td><td>${esc(r.st.group)}</td>
        <td><span class="lvl">${r.passed}/${SECTIONS.length}</span><div class="muted" style="font-size:11px">${levelName(r.passed)}</div></td>
        ${SECTIONS.map(s => { const t = r.sec[s.id];
          return `<td>${t ? `<span class="cell g${grade(t.best)}" title="${t.attempts} әрекет">${t.passed ? '✓ ' : ''}${t.best}%</span>` : '<span class="cell na">—</span>'}</td>`; }).join('')}
        <td><b>${r.avg ? r.avg + '%' : '—'}</b></td><td>${r.viewed}/48</td><td class="muted">${fmtDate(r.st.lastActive)}</td></tr>`).join('')
        || `<tr><td colspan="${SECTIONS.length + 6}" class="muted" style="padding:24px">Әзірге тіркелген студенттер жоқ</td></tr>`;
      $$('#tb tr[data-login]').forEach(tr => tr.onclick = () => details(rows.find(r => r.st.login === tr.dataset.login)));
      const al = attempts.filter(a => (!gFilter || a.group === gFilter) && (!q || String(a.fio).toLowerCase().includes(q)));
      $('#ab').innerHTML = al.slice().reverse().slice(0, 300).map(a => `<tr><td class="l muted">${fmtDate(a.time)}</td><td class="l">${esc(a.fio)}</td><td>${esc(a.group)}</td>
        <td>ОН ${esc(a.section)}</td><td><span class="cell g${grade(a.percent)}">${a.correct}/${a.total} · ${a.percent}%</span></td><td>${a.passed ? '✅' : '❌'}</td></tr>`).join('')
        || '<tr><td colspan="6" class="muted">Әрекеттер жоқ</td></tr>';
    }
    function details(r) {
      const st = r.st, p = r.p;
      const myAtt = attempts.filter(a => a.login === st.login).slice().reverse();
      const m = modal(`<h2 style="margin-top:0">${esc(st.surname)} ${esc(st.name)}</h2>
        <p class="muted">Тобы: <b>${esc(st.group)}</b> · Логин: <b>${esc(st.login)}</b> · Тіркелген: ${fmtDate(st.registered)} · Соңғы кіру: ${fmtDate(st.lastActive)}</p>
        <p>Деңгей: <b>${r.passed}/${SECTIONS.length} бөлім – ${levelName(r.passed)}</b> · Тесттің орташа нәтижесі: <b>${r.avg}%</b></p>
        <div class="tbl-wrap"><table class="stat"><thead><tr><th class="l">Бөлім</th><th>Тақырып</th><th>Бейне</th><th>Тренажер</th><th>Тест</th><th>Әрекет</th></tr></thead><tbody>
        ${SECTIONS.map(s => { const t = p.tests[s.id]; return `<tr><td class="l">ОН ${s.id}</td><td>${s.topics.filter(x => p.viewed[x.id]).length}/${s.topics.length}</td>
          <td>${Math.round(p.video[s.id] || 0)}%</td><td>${p.trainers[s.id] ? '✅' : '—'}</td>
          <td>${t ? `<span class="cell g${grade(t.best)}">${t.passed ? '✓ ' : ''}${t.best}%</span>` : '—'}</td><td>${t ? t.attempts : 0}</td></tr>`; }).join('')}
        </tbody></table></div>
        <h3>Тест әрекеттері</h3>
        <div style="max-height:200px;overflow:auto">${myAtt.map(a => `<div class="muted" style="font-size:14px">${fmtDate(a.time)} — ОН ${esc(a.section)}: <b style="color:var(--text)">${a.percent}%</b> ${a.passed ? '✅' : '❌'}</div>`).join('') || '<span class="muted">Жоқ</span>'}</div>
        <h3>Деректерін өзгерту</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <input class="inp" id="eS" value="${esc(st.surname)}" placeholder="Тегі" style="max-width:170px">
          <input class="inp" id="eN" value="${esc(st.name)}" placeholder="Аты" style="max-width:170px">
          <input class="inp" id="eG" value="${esc(st.group)}" placeholder="Тобы" list="grpList" style="max-width:170px">
          <datalist id="grpList">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist>
          <button class="btn primary" id="eSave">Сақтау</button></div>
        <h3>Басқару</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><input class="inp" id="np" placeholder="Жаңа құпиясөз" style="max-width:220px">
          <button class="btn" id="rp">Құпиясөзді өзгерту</button><button class="btn danger" id="del">Студентті өшіру</button></div><div class="err" id="merr"></div>`);
      $('#eSave', m.el).onclick = async () => {
        const d = { surname: $('#eS', m.el).value.trim(), name: $('#eN', m.el).value.trim(), group: $('#eG', m.el).value.trim().toUpperCase() };
        if (!d.surname || !d.name || !d.group) { $('#merr', m.el).textContent = 'Барлық өрісті толтырыңыз'; return; }
        const b = $('#eSave', m.el); b.disabled = true; b.textContent = 'Сақталуда…';
        try {
          const res = await API.updateStudent(S.teacher.login, S.teacher.pass, st.login, d);
          if (res.ok) { m.close(); toast('Студенттің деректері өзгертілді'); routes.teacher(); }
          else { $('#merr', m.el).textContent = res.error; b.disabled = false; b.textContent = 'Сақтау'; }
        } catch (ex) { $('#merr', m.el).textContent = 'Байланыс қатесі: ' + ex.message; b.disabled = false; b.textContent = 'Сақтау'; }
      };
      $('#rp', m.el).onclick = async () => {
        const np = $('#np', m.el).value.trim(); if (np.length < 4) { $('#merr', m.el).textContent = 'Кемінде 4 таңба'; return; }
        const res = await API.resetPass(S.teacher.login, S.teacher.pass, st.login, np);
        $('#merr', m.el).textContent = res.ok ? '' : res.error; if (res.ok) toast('Құпиясөз өзгертілді: студентке жаңа құпиясөзді айтыңыз');
      };
      $('#del', m.el).onclick = async () => {
        if (!confirm(st.surname + ' ' + st.name + ' – студентті және оның барлық прогресін өшіресіз бе? Бұл әрекетті қайтару мүмкін емес.')) return;
        const res = await API.deleteStudent(S.teacher.login, S.teacher.pass, st.login);
        if (res.ok) { m.close(); toast('Өшірілді'); routes.teacher(); } else $('#merr', m.el).textContent = res.error;
      };
    }
    $('#gRen').onclick = () => {
      if (!groups.length) { toast('Әзірге топтар жоқ'); return; }
      const m = modal(`<h2 style="margin-top:0">✏️ Топ атауын өзгерту</h2>
        <p class="muted">Таңдалған топтағы барлық студенттің тобы және тест журналындағы жазбалар жаңа атауға ауыстырылады. Екі топты біріктіру үшін жаңа атау ретінде бар топтың атауын жазыңыз.</p>
        <div class="field"><label>Қазіргі топ</label><select class="inp" id="rgFrom">${groups.map(g => `<option ${g === gFilter ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></div>
        <div class="field"><label>Жаңа атауы</label><input class="inp" id="rgTo" maxlength="30" placeholder="Мысалы: ЕТ-9-26-2"></div>
        <div class="err" id="rgErr"></div><button class="btn primary" id="rgOk">Өзгерту</button>`);
      const cnt = () => rows.filter(r => r.st.group === $('#rgFrom', m.el).value).length;
      $('#rgTo', m.el).value = $('#rgFrom', m.el).value;
      $('#rgFrom', m.el).onchange = () => { $('#rgTo', m.el).value = $('#rgFrom', m.el).value; };
      $('#rgOk', m.el).onclick = async () => {
        const from = $('#rgFrom', m.el).value, to = $('#rgTo', m.el).value.trim().toUpperCase();
        if (!to) { $('#rgErr', m.el).textContent = 'Жаңа атауды жазыңыз'; return; }
        if (to === from) { $('#rgErr', m.el).textContent = 'Атау өзгермеді'; return; }
        if (!confirm(`«${from}» тобындағы ${cnt()} студенттің тобы «${to}» болып өзгертіледі. Жалғастырасыз ба?`)) return;
        const b = $('#rgOk', m.el); b.disabled = true; b.textContent = 'Өзгертілуде…';
        try {
          const res = await API.renameGroup(S.teacher.login, S.teacher.pass, from, to);
          if (res.ok) { m.close(); toast(`Топ атауы өзгертілді (${res.count} студент)`); routes.teacher(); }
          else { $('#rgErr', m.el).textContent = res.error; b.disabled = false; b.textContent = 'Өзгерту'; }
        } catch (ex) { $('#rgErr', m.el).textContent = 'Байланыс қатесі: ' + ex.message; b.disabled = false; b.textContent = 'Өзгерту'; }
      };
    };
    $('#fg').onchange = e => { gFilter = e.target.value; draw(); };
    $('#fq').oninput = e => { q = e.target.value.trim().toLowerCase(); draw(); };
    $$('th[data-k]').forEach(th => th.onclick = () => { const k = th.dataset.k; if (sortKey === k) sortDir *= -1; else { sortKey = k; sortDir = k === 'name' || k === 'group' ? 1 : -1; } draw(); });
    $('#tRef').onclick = () => routes.teacher();
    $('#tOut').onclick = () => { S.teacher = null; sessionStorage.removeItem('ip_teacher'); location.hash = '#/'; renderTop(); };
    $('#tCsv').onclick = () => {
      const head = ['Тегі', 'Аты', 'Тобы', 'Логин', 'Өткен бөлімдер', 'Деңгей'].concat(SECTIONS.map(s => 'ОН ' + s.id + ' (%)'), ['Орташа %', 'Оқылған тақырыптар', 'Тренажерлар', 'Соңғы кіру']);
      const lines = [head].concat(filtered().map(r => [r.st.surname, r.st.name, r.st.group, r.st.login, r.passed, levelName(r.passed)]
        .concat(SECTIONS.map(s => r.sec[s.id] ? r.sec[s.id].best : ''), [r.avg, r.viewed, r.trainers, fmtDate(r.st.lastActive)])));
      const csv = '\ufeff' + lines.map(l => l.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(';')).join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      a.download = 'Informatika_statistika_' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
    };
    draw();
  }

  /* ================= Маршрутизатор ================= */
  function router() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    const q = Object.fromEntries(new URLSearchParams(qs || ''));
    const [r, id] = path.split('/');
    $('#nav').classList.remove('open');
    $$('#nav a').forEach(a => a.classList.toggle('active', a.dataset.r === (r || 'home')));
    (routes[r] || routes.home)(id ? decodeURIComponent(id) : undefined, q);
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', router);
  window.addEventListener('beforeunload', () => storeLocal());
  loadSession();
  renderTop();
  router();
  // сервердегі прогресті жаңарту (басқа құрылғыда оқыған болса)
  if (S.user) {
    API.loginHash(S.user.login, S.user.passHash).then(r => {
      if (!r.ok) { toast('Сессия ескірді, қайта кіріңіз'); logout(); return; }
      // оқытушы аты-жөнін не тобын өзгертсе, жаңа мәндерді алу
      ['surname', 'name', 'group'].forEach(k => { if (r.profile[k]) S.user[k] = r.profile[k]; });
      renderTop();
      const before = JSON.stringify(S.progress);
      S.progress = mergeProgress(S.progress, r.profile.progress || {});
      if (JSON.stringify(S.progress) !== before) { storeLocal(); router(); }
      saveProgress();
    }).catch(() => {});
  }
})();
