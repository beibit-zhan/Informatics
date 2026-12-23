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
  function emptyProgress() { return { viewed: {}, video: {}, vb: {}, trainers: {}, tests: {}, slides: {}, unlocked: {}, proctor: {} }; }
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
    ['viewed', 'trainers', 'slides', 'proctor'].forEach(k => Object.keys(b[k]).forEach(id => { if (!a[k][id]) a[k][id] = b[k][id]; }));
    Object.keys(b.video).forEach(id => { a.video[id] = Math.max(a.video[id] || 0, b.video[id] || 0); });
    Object.keys(b.vb).forEach(id => { // бейненің көрілген бөліктері (5 секундтық бөліктер, '1' – көрілген)
      const x = String(a.vb[id] || ''), y = String(b.vb[id] || ''), n = Math.max(x.length, y.length);
      let r = ''; for (let i = 0; i < n; i++) r += (x[i] === '1' || y[i] === '1') ? '1' : '0';
      a.vb[id] = r;
    });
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
    return naturalUnlocked(si, P()) || !!P().unlocked[SECTIONS[si].id];
  }
  // тест арқылы ашылу (оқытушы ашқанын есептемегенде)
  function naturalUnlocked(si, p) {
    if (si === 0) return true;
    const prev = SECTIONS[si - 1];
    return !!(p.tests[prev.id] && p.tests[prev.id].passed);
  }
  const sectionPassed = s => !!(P().tests[s.id] && P().tests[s.id].passed);
  const VIDEO_REQ = C.VIDEO_PERCENT || 90;
  /* Бөлім тестіне рұқсат шарттары: барлық теория оқылған, бейне көрілген, тренажер орындалған */
  function reqStatus(s, p) {
    p = p || P();
    const theory = s.topics.filter(t => p.viewed[t.id]).length;
    const slides = s.topics.filter(t => p.slides[t.id]).length;
    const video = Math.round(p.video[s.id] || 0);
    const trainer = !!p.trainers[s.id];
    const r = { theory, slides, total: s.topics.length, video, trainer,
      unread: s.topics.filter(t => !p.viewed[t.id]), noSlides: s.topics.filter(t => !p.slides[t.id]) };
    r.theoryOk = theory === r.total; r.videoOk = video >= VIDEO_REQ;
    r.ok = r.theoryOk && r.videoOk && trainer;
    return r;
  }
  function sectionPercent(s) {
    const r = reqStatus(s);
    const tot = s.topics.length * 2 + 3;
    let d = r.theory + r.slides;
    if (r.videoOk) d++;
    if (r.trainer) d++;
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

  /* Тестке рұқсат шарттарының тізімі */
  function reqChecklist(sec) {
    const r = reqStatus(sec);
    const row = (ok, text, href, extra) => `<a class="req-row ${ok ? 'ok' : ''}" href="${href}"><span class="ri">${ok ? '✅' : '⬜'}</span><span>${text}${extra ? '<span class="muted" style="display:block;font-size:13px">' + extra + '</span>' : ''}</span></a>`;
    return `<div class="card req-card"><h3 style="margin-top:0">Бөлім тестіне рұқсат алу шарттары</h3>
      ${row(r.theoryOk, `Барлық тақырыптың теориясын оқу: <b>${r.theory} / ${r.total}</b>`, r.unread[0] ? '#/topic/' + r.unread[0].id : '#/topic/' + sec.topics[0].id,
        r.unread.length ? 'Оқылмаған: ' + r.unread.map(t => esc(t.id)).join(', ') : '')}
      ${row(r.videoOk, `Бөлімнің бейнесабағын көру: <b>${r.video}%</b> (кемінде ${VIDEO_REQ}%)`, '#/section/' + sec.id, r.videoOk ? '' : 'Бейнені алға айналдырып өткізген бөліктер есептелмейді')}
      ${row(r.trainer, 'Интерактивті тренажерді орындау', '#/trainer/' + sec.id)}
      <div class="muted" style="font-size:13px;margin-top:8px">Презентациялар: ${r.slides} / ${r.total} қаралды (міндетті емес, оқытушы көреді)</div></div>`;
  }

  /* ================= Бүйір панелі ================= */
  function sidebar(sec, activeId) {
    const si = SECTIONS.indexOf(sec);
    const unlocked = sectionUnlocked(si);
    const items = [];
    items.push({ id: 'sec', num: '▶', title: 'Бөлімнің бейнесабағы', href: '#/section/' + sec.id, sub: (P().video[sec.id] || 0) >= VIDEO_REQ ? ['ok', 'Көрілді ✓ · ' + Math.round(P().video[sec.id]) + '%'] : ['acc', 'Көрілді: ' + Math.round(P().video[sec.id] || 0) + '% · ' + VIDEO_REQ + '% керек'] });
    sec.topics.forEach((t, i) => items.push({ id: t.id, num: t.id.split('.').slice(1).join('.'), title: shortTitle(t.title), href: '#/topic/' + t.id,
      sub: P().viewed[t.id] ? ['ok', 'Оқылды ✓' + (P().slides[t.id] ? ' · Презентация ✓' : '')] : ['', 'Оқылмаған'] }));
    items.push({ id: 'trainer', num: '🎮', title: 'Интерактивті тренажер', href: '#/trainer/' + sec.id, sub: P().trainers[sec.id] ? ['ok', 'Орындалды ✓'] : ['', META[sec.id].trainer] });
    const tr = P().tests[sec.id];
    items.push({ id: 'test', num: '📝', title: 'Бөлім тесті', href: '#/test/' + sec.id,
      sub: tr ? (tr.passed ? ['ok', 'Өтті · ' + tr.best + '%'] : ['acc', 'Үздік нәтиже ' + tr.best + '% · ' + C.PASS_PERCENT + '% керек'])
        : (reqStatus(sec).ok || isTeacher() ? ['acc', 'Келесі бөлімді ашады'] : ['', '🔒 Теория, бейне, тренажерден кейін']) });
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
        <div class="crumbs" style="color:#cdd4d8">ЖБП 6 · 06120100 «Есептеу техникасы және ақпараттық желілер»</div>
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
      ${reqChecklist(sec)}
      <h2>Бөлім тақырыптары</h2>
      <div class="topic-list">${sec.topics.map(t => `<a class="topic-row" href="#/topic/${t.id}"><span class="n">${t.id}</span><span>${esc(t.title)}</span>
        <span class="st">${P().viewed[t.id] ? '<span class="badge ok">📖 ✓</span>' : '<span class="badge lock">Оқылмаған</span>'} ${P().slides[t.id] ? '<span class="badge ok">🖥 ✓</span>' : ''}</span></a>`).join('')}</div>` : ''}
      </div>${sidebar(sec, 'sec')}</div></div>`;
    bindSide();
    const v = $('#vid');
    if (v) {
      // Бейне 5 секундтық бөліктерге бөлінеді; тек шынымен ойнатылған бөліктер есептеледі (алға айналдыру есептелмейді)
      const B = 5;
      let last = 0, prevT = null;
      const mark = (from, to) => {
        const n = Math.ceil(v.duration / B);
        let bits = String(P().vb[sec.id] || '').padEnd(n, '0').slice(0, n).split('');
        for (let i = Math.floor(from / B); i <= Math.min(n - 1, Math.floor(to / B)); i++) bits[i] = '1';
        P().vb[sec.id] = bits.join('');
        const pct = Math.round(bits.filter(x => x === '1').length / n * 100);
        if (pct > (P().video[sec.id] || 0)) {
          const was = (P().video[sec.id] || 0) >= VIDEO_REQ;
          P().video[sec.id] = pct;
          $('#vpct').textContent = pct + '%';
          if (!was && pct >= VIDEO_REQ) { toast('Бейнесабақ көрілді ✓'); saveProgress(true); }
          else if (Date.now() - last > 15000) { last = Date.now(); saveProgress(); } else storeLocal();
        }
      };
      v.addEventListener('timeupdate', () => {
        if (!v.duration || v.seeking) return;
        const t = v.currentTime;
        if (prevT !== null && t > prevT && t - prevT < 1.5) mark(prevT, t);
        prevT = t;
      });
      v.addEventListener('seeking', () => { prevT = null; });
      v.addEventListener('seeked', () => { prevT = v.currentTime; });
      v.addEventListener('pause', () => saveProgress());
      v.addEventListener('ended', () => { saveProgress(true); if ((P().video[sec.id] || 0) < VIDEO_REQ) toast('Бейненің ' + (P().video[sec.id] || 0) + '% көрілді. Өткізіп жіберілген бөліктерді көріңіз.', 4000); });
    }
  };

  /* ---------- Тақырып беті ---------- */
  routes.topic = (id, q) => {
    const T = TOPICS[id]; if (!T) return routes.home();
    if (needLogin()) return;
    const { t, s: sec, si, ti } = T;
    if (!sectionUnlocked(si)) { location.hash = '#/section/' + sec.id; return; }
    const textLen = t.blocks.reduce((n, b) => n + (b.x || '').length + (b.lines || []).join('').length + (b.rows || []).flat().join('').length, 0);
    const needSec = Math.max(30, Math.min(120, Math.round(textLen / 40))); // оқуға кететін ең аз уақыт
    let readSec = 0, reachedEnd = false;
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
          ${renderBlocks(t.blocks)}</div><div class="read-end" id="readEnd"></div>`;
        const box = $('#readEnd');
        const upd = () => {
          box.className = 'read-end ' + (P().viewed[t.id] ? 'ok' : '');
          box.innerHTML = P().viewed[t.id] ? '✅ <b>Тақырыптың теориясы оқылды.</b> Енді презентацияны қарап, келесі тақырыпқа өтіңіз.'
            : `📖 Тақырып «оқылды» деп белгілену үшін теорияны соңына дейін мұқият оқыңыз. ${readSec < needSec ? `Қалған уақыт: <b>${needSec - readSec} сек</b>` : 'Беттің соңына жетіңіз.'}`;
        };
        upd();
        if (!P().viewed[t.id] && 'IntersectionObserver' in window) {
          const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) reachedEnd = true; });
          io.observe(box);
        } else reachedEnd = true;
        const timer = setInterval(() => {
          if (!document.body.contains(box)) return clearInterval(timer);
          if (P().viewed[t.id]) return clearInterval(timer);
          if (document.visibilityState === 'visible') readSec++;
          if (readSec >= needSec && reachedEnd) {
            P().viewed[t.id] = new Date().toISOString(); saveProgress(true); toast('Тақырып оқылды ✓');
            const side = $('.side'); if (side) { side.outerHTML = sidebar(sec, t.id); bindSide(); }
          }
          upd();
        }, 1000);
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
    if (!isTeacher() && !reqStatus(sec).ok) {
      app.innerHTML = `<div class="wrap"><div class="layout"><div>
        <div class="crumbs"><a href="#/course">Курс</a> / <a href="#/section/${sec.id}">Бөлім ${si + 1}. ${esc(sec.title)}</a> / Тест</div>
        <h1>🔒 Бөлім тесті әлі жабық</h1>
        <p class="muted">Тестті тапсыру (және келесі бөлімді ашу) үшін алдымен төмендегі шарттардың барлығын орындаңыз.</p>
        ${reqChecklist(sec)}</div>${sidebar(sec, 'test')}</div></div>`;
      bindSide();
      return;
    }
    app.innerHTML = `<div class="wrap"><div class="layout"><div>
      <div class="crumbs"><a href="#/course">Курс</a> / <a href="#/section/${sec.id}">Бөлім ${si + 1}. ${esc(sec.title)}</a> / Тест</div>
      <h1>📝 Бөлім тесті: ОН ${esc(sec.id)}</h1>
      <div id="testHost"><div class="card">
        <p><b>${N}</b> сұрақ, әрқайсысында бір дұрыс жауап. Сұрақтар мен жауап нұсқалары әр әрекетте араласады.</p>
        <p>Келесі бөлім ашылуы үшін кемінде <b>${C.PASS_PERCENT}%</b> жинау қажет. Әрекет саны шектелмеген, ең жақсы нәтиже сақталады.</p>
        ${prevRes ? `<p>Сіздің үздік нәтижеңіз: <b>${prevRes.best}%</b> (${prevRes.attempts} әрекет) ${prevRes.passed ? '<span class="badge ok">✓ Өтті</span>' : ''}</p>` : ''}
        ${PR_ON ? `<div class="box warn"><div class="t">🛡 Тест бақылаумен өтеді (камерасыз)</div><div>
          <p style="margin:0 0 6px">Басқа қойындыға, терезеге немесе қолданбаға өту – беттен шығу болып есептеледі.</p>
          <ul style="margin:0;padding-left:20px"><li>${PR_MAX > 2 ? `${PR_MAX - 1} ретке дейін` : '1-рет'} – ескерту.</li><li><b>${PR_MAX}-рет – тест тоқтатылады, нәтижесі 0%.</b></li>
          <li>Тест кезінде бетті жапсаңыз немесе жаңартсаңыз, тест бірден тоқтатылады.</li><li>Мәтінді көшіруге болмайды. Барлық шығу оқытушыға көрінеді.</li></ul>
          <p style="margin:6px 0 0">Бастамас бұрын басқа терезелерді жауып, телефонда хабарламалар мен қоңырауларды өшіріңіз.</p></div></div>` : ''}
        ${isTeacher() && !S.user ? '<p class="muted">Оқытушы режимі: нәтиже сақталмайды.</p>' : ''}
        <button class="btn primary" id="startT">Тестті бастау</button></div></div>
      </div>${sidebar(sec, 'test')}</div></div>`;
    bindSide();
    $('#startT').onclick = () => runTest(sec, si, pool, N);
  };
  /* ---------- Прокторинг (камерасыз) ----------
     Тест кезінде беттен шығу бақыланады: басқа қойынды, басқа терезе, бетті жабу/жаңарту.
     1-шығу – ескерту, C.PROCTOR_MAX_EXITS-ші шығу – тест тоқтатылады (0%).
     Бұзушылықтар P().proctor ішінде сақталып, прогреспен бірге серверге жіберіледі. */
  const PR_ON = C.PROCTORING !== false, PR_MAX = C.PROCTOR_MAX_EXITS || 2, PR_KEY = 'ip_proctor_active';
  const PR_KIND = { tab: 'басқа қойындыға өтті немесе бетті жасырды', win: 'басқа терезеге өтті', nav: 'тест бетінен кетті', close: 'бетті жапты немесе жаңартты' };
  let PR = null;
  function recordAttempt(sid, correct, total, pct, passed) {
    if (!S.user) return;
    const old = P().tests[sid] || { best: 0, attempts: 0, passed: false };
    P().tests[sid] = { best: Math.max(old.best || 0, pct), attempts: (old.attempts || 0) + 1, passed: old.passed || passed, last: new Date().toISOString() };
    storeLocal();
    API.attempt(S.user.login, S.user.passHash, P(), { section: sid, correct, total, percent: pct, passed })
      .then(r => { if (!r.ok) toast('Нәтижені серверге сақтау қатесі: ' + r.error, 4000); })
      .catch(() => toast('Интернет байланысы жоқ – нәтиже кейін сақталады', 4000));
  }
  function proctorLog(x, end) { // x: {id, sec, e: [[уақыты, түрі, секунд]], c}
    if (!S.user || (!end && !x.e.length && !x.c)) return;
    const log = P().proctor;
    log[x.id] = { s: x.sec, e: x.e, c: x.c || 0, end: end ? 1 : 0 };
    Object.keys(log).sort().slice(0, -40).forEach(k => delete log[k]); // соңғы 40 жазба
  }
  function proctorStart(sec, total, onEnd) {
    const x = { id: new Date().toISOString(), sec: sec.id, e: [], c: 0, total, login: S.user ? S.user.login : '' };
    let away = false, awayAt = 0, blurT = null, holdUntil = 0, box = null;
    const mark = () => { if (!x.login) return; try { localStorage.setItem(PR_KEY, JSON.stringify(Object.assign({ ts: Date.now() }, x))); sessionStorage.setItem(PR_KEY, x.id); } catch (e) {} };
    const leave = kind => {
      if (away || PR !== api) return;
      away = true; awayAt = Date.now(); x.e.push([new Date().toISOString(), kind, 0]); mark();
      if (x.e.length >= PR_MAX) { api.end(); return; }
      warn();
    };
    const back = () => {
      clearTimeout(blurT); document.body.classList.remove('pr-away');
      if (!away) return;
      away = false; x.e[x.e.length - 1][2] = Math.round((Date.now() - awayAt) / 1000); mark();
    };
    const warn = () => {
      if (box) box.remove();
      box = document.createElement('div'); box.className = 'modal-bg pr-box';
      box.innerHTML = `<div class="modal" role="alertdialog" aria-modal="true"><h2 style="margin-top:0">⚠️ Сіз тест бетінен шықтыңыз</h2>
        <p>Беттен шығу: <b>${x.e.length} / ${PR_MAX}</b>. Бұл жазылып, оқытушыға көрінеді.</p>
        <p><b>Тағы ${PR_MAX - x.e.length} рет шықсаңыз, тест тоқтатылып, нәтижесі 0% болады.</b></p>
        <button class="btn primary">Түсіндім, тестті жалғастыру</button></div>`;
      document.body.appendChild(box);
      const b = $('button', box); b.onclick = () => { box.remove(); box = null; }; b.focus();
      const c = $('#prCnt'); if (c) { c.textContent = `🛡 Беттен шығу: ${x.e.length} / ${PR_MAX}`; c.classList.add('bad'); }
    };
    const onVis = () => document.hidden ? leave('tab') : back();
    const onBlur = () => {
      document.body.classList.add('pr-away'); clearTimeout(blurT);
      // 1 секундтан қысқа жоғалту (хабарлама, жүйелік терезе) есептелмейді
      blurT = setTimeout(() => { if (!document.hasFocus() && Date.now() > holdUntil) leave('win'); }, 1000);
    };
    const onUnload = e => { holdUntil = Date.now() + 8000; e.preventDefault(); e.returnValue = ''; };
    const block = e => { e.preventDefault(); if (e.type === 'copy' || e.type === 'cut') { x.c++; mark(); toast('Тест кезінде көшіруге болмайды'); } };
    const onKey = e => { if ((e.ctrlKey || e.metaKey) && ['KeyP', 'KeyS', 'KeyU'].includes(e.code)) e.preventDefault(); };
    const L = [[document, 'visibilitychange', onVis], [window, 'blur', onBlur], [window, 'focus', back], [window, 'beforeunload', onUnload],
      [document, 'copy', block], [document, 'cut', block], [document, 'contextmenu', block], [document, 'dragstart', block], [document, 'keydown', onKey]];
    L.forEach(([t, n, h]) => t.addEventListener(n, h));
    document.body.classList.add('pr-on');
    const beat = setInterval(mark, 5000);
    const api = {
      stop() { // тыңдаушыларды өшіру
        if (PR !== api) return;
        PR = null; clearInterval(beat); clearTimeout(blurT); if (box) box.remove();
        L.forEach(([t, n, h]) => t.removeEventListener(n, h));
        document.body.classList.remove('pr-on', 'pr-away');
        localStorage.removeItem(PR_KEY); sessionStorage.removeItem(PR_KEY);
      },
      finish() { api.stop(); proctorLog(x, false); return x; },
      end(kind) { // тестті тоқтату
        if (PR !== api) return;
        if (kind) x.e.push([new Date().toISOString(), kind, 0]);
        api.stop(); proctorLog(x, true); recordAttempt(x.sec, 0, total, 0, false); onEnd(x, kind);
      }
    };
    PR = api; mark();
    return api;
  }
  // Тест кезінде бет жабылып немесе жаңартылып кетсе – келесі ашылғанда әрекет тоқтатылған болып жазылады
  function proctorDetect() { // бет ашылғанда: аяқталмаған тест болса, «күтудегі» жазбаға көшіру
    if (!S.user) return;
    let x = null; try { x = JSON.parse(localStorage.getItem(PR_KEY)); } catch (e) {}
    if (!x || x.login !== S.user.login) return;
    if (sessionStorage.getItem(PR_KEY) !== x.id && Date.now() - x.ts < 90000) return; // тест басқа қойындыда жүріп жатыр
    localStorage.setItem(PR_KEY + '_closed', JSON.stringify(x));
    localStorage.removeItem(PR_KEY); sessionStorage.removeItem(PR_KEY);
    toast(`ОН ${x.sec} тесті тоқтатылды: тест кезінде бет жабылды немесе жаңартылды`, 6000);
  }
  function proctorRecover() { // сервердегі прогрес біріктірілгеннен кейін шақырылады
    let x = null; try { x = JSON.parse(localStorage.getItem(PR_KEY + '_closed')); } catch (e) {}
    if (!x || !S.user || x.login !== S.user.login) return;
    localStorage.removeItem(PR_KEY + '_closed');
    if (P().proctor[x.id]) return;
    x.e.push([new Date(x.ts).toISOString(), 'close', 0]);
    proctorLog(x, true); recordAttempt(x.sec, 0, x.total, 0, false);
  }
  const prList = p => Object.keys(p.proctor || {}).sort().reverse().map(id => Object.assign({ id }, p.proctor[id])).filter(x => Array.isArray(x.e));
  const prText = x => x.e.map(e => `${fmtDate(e[0])} – ${PR_KIND[e[1]] || ''}${e[2] ? ` (${e[2]} сек)` : ''}`).concat(x.c ? [`көшіруге әрекет: ${x.c}`] : []).map(esc).join('<br>');

  function runTest(sec, si, pool, N) {
    const qs = shuffle(pool).slice(0, N).map(q => {
      const idx = shuffle(q.o.map((_, i) => i));
      return { q: q.q, o: idx.map(i => q.o[i]), a: idx.indexOf(q.a) };
    });
    const ans = new Array(qs.length).fill(-1);
    const host = $('#testHost');
    host.innerHTML = `<div class="test-bar">${PR_ON ? `<span class="pr-cnt" id="prCnt">🛡 Беттен шығу: 0 / ${PR_MAX}</span>` : ''}<span id="cnt">0 / ${qs.length}</span><div class="progress"><i id="tbar" style="width:0"></i></div></div>
      ${qs.map((q, i) => `<div class="q-card" data-i="${i}"><div class="qn">СҰРАҚ ${i + 1}</div><div class="qt">${esc(q.q)}</div>
        ${q.o.map((o, j) => `<div class="opt" data-j="${j}"><span class="l">${'ABCD'[j]}</span><span>${esc(o)}</span></div>`).join('')}</div>`).join('')}
      <div style="display:flex;gap:10px;align-items:center"><button class="btn primary" id="finish" disabled>Тестті аяқтау</button><span class="muted" id="left">Барлық сұраққа жауап беріңіз</span></div>`;
    if (PR_ON) proctorStart(sec, qs.length, (x, kind) => {
      if (kind === 'nav') { toast('Тест тоқтатылды: тест бетінен кеттіңіз. Нәтиже 0%', 6000); return; }
      host.innerHTML = `<div class="card result fail"><div class="score">🛡 0%</div><h2>Тест тоқтатылды</h2>
        <p>Сіз тест кезінде беттен <b>${x.e.length} рет</b> шықтыңыз. Бұл әрекеттің нәтижесі 0% болып жазылды және оқытушыға көрінеді.</p>
        <p class="muted">Бұрынғы үздік нәтижеңіз сақталады. Басқа қойындылар мен хабарламаларды жауып, қайта тапсырыңыз.</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><button class="btn primary" id="again">Қайта тапсыру</button>
          <a class="btn" href="#/section/${sec.id}">Бөлімге оралу</a></div></div>`;
      $('#again', host).onclick = () => runTest(sec, si, pool, N);
      window.scrollTo(0, 0);
    });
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
      if (PR) PR.finish();
      recordAttempt(sec.id, correct, qs.length, pct, passed);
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
        <div class="kpi"><div class="v">${Object.keys(P().slides).length}/48</div><div class="l">Қаралған презентациялар</div></div>
        <div class="kpi"><div class="v">${Object.keys(P().trainers).length}/7</div><div class="l">Орындалған тренажерлар</div></div></div>
      <div class="tbl-wrap"><table class="stat"><thead><tr><th class="l">Бөлім</th><th>Теория</th><th>Презентация</th><th>Бейне</th><th>Тренажер</th><th>Тест (үздік)</th><th>Әрекет</th><th>Күйі</th></tr></thead><tbody>
      ${SECTIONS.map((s, i) => { const t = P().tests[s.id], q = reqStatus(s);
        return `<tr><td class="l">${i + 1}. ${esc(s.title)}</td><td>${q.theory}/${q.total}</td><td>${q.slides}/${q.total}</td>
          <td>${q.video}% ${q.videoOk ? '✅' : ''}</td><td>${q.trainer ? '✅' : '—'}</td>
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
    const row = { st, p, passed: 0, avg: 0, viewed: 0, slides: 0, videos: 0, trainers: 0, sec: {}, req: {} };
    let sum = 0, n = 0;
    SECTIONS.forEach(s => {
      const t = p.tests[s.id], rq = reqStatus(s, p);
      row.req[s.id] = rq;
      row.viewed += rq.theory; row.slides += rq.slides; if (rq.videoOk) row.videos++; if (rq.trainer) row.trainers++;
      row.sec[s.id] = t || null;
      if (t && t.passed) row.passed++;
      if (t) { sum += t.best || 0; n++; }
    });
    row.avg = n ? Math.round(sum / n) : 0;
    row.pr = prList(p); row.prExits = row.pr.reduce((a, x) => a + x.e.length, 0); row.prEnds = row.pr.filter(x => x.end).length;
    row.overall = Math.round((row.passed / SECTIONS.length) * 100);
    return row;
  }

  // Кестеде «6.4» санға не күнге айналып кетсе де, бөлім нөмірін қалпына келтіру
  function secId(v) {
    const t = String(v == null ? '' : v).replace(',', '.');
    if (/^\d+\.\d+$/.test(t)) return t;
    const d = new Date(new Date(t).getTime() + 432e5);
    return isNaN(d) ? t : d.getDate() + '.' + (d.getMonth() + 1);
  }
  const TF = { group: '', sec: '', q: '', view: 'test' }; // оқытушы сүзгілері (бет жаңарғанда сақталады)

  function renderTeacher(data) {
    const rows = (data.students || []).map(studentStats);
    const attempts = (data.attempts || []).map(a => Object.assign({}, a, { section: secId(a.section) }));
    const groups = Array.from(new Set(rows.map(r => r.st.group))).sort();
    if (!groups.includes(TF.group)) TF.group = '';
    let sortKey = 'name', sortDir = 1, gFilter = TF.group, sFilter = TF.sec, q = TF.q.toLowerCase(), view = TF.view;
    const curSec = () => SECTIONS.find(s => s.id === sFilter) || null;
    const secOpen = (r, s) => naturalUnlocked(SECTIONS.indexOf(s), r.p) || !!r.p.unlocked[s.id];
    const secPr = (r, s) => r.pr.filter(x => !s || x.s === s.id);
    const exits = l => l.reduce((a, x) => a + x.e.length, 0);
    const VIEWS = [['test', '📝 Тест'], ['theory', '📖 Теория'], ['slides', '🖥 Презентация'], ['video', '🎬 Бейне'], ['trainer', '🎮 Тренажер'], ['all', 'Барлығы']];
    const TOT = SECTIONS.reduce((n, s) => n + s.topics.length, 0);
    const frac = (a, b) => `<span class="cell ${a >= b ? 'g5' : a === 0 ? 'g2' : 'g3'}">${a}/${b}</span>`;
    function secCell(r, s) {
      const t = r.sec[s.id], q = r.req[s.id];
      const testC = t ? `<span class="cell g${grade(t.best)}" title="${t.attempts} әрекет">${t.passed ? '✓ ' : ''}${t.best}%</span>` : '<span class="cell na">—</span>';
      const vidC = `<span class="cell ${q.videoOk ? 'g5' : q.video ? 'g3' : 'g2'}">${q.video}%</span>`;
      const trC = q.trainer ? '<span class="cell g5">✓</span>' : '<span class="cell g2">✗</span>';
      if (view === 'theory') return frac(q.theory, q.total);
      if (view === 'slides') return frac(q.slides, q.total);
      if (view === 'video') return vidC;
      if (view === 'trainer') return trC;
      if (view === 'all') return `<div style="display:grid;gap:2px;font-size:11px" title="Теория · Бейне · Тренажер · Тест">📖${frac(q.theory, q.total)} 🎬${vidC} 🎮${trC} 📝${testC}</div>`;
      return testC;
    }
    app.innerHTML = `<div class="wrap">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div><div class="crumbs">Оқытушы панелі</div><h1 style="margin:0">📊 Студенттер статистикасы</h1></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" id="tRef">↻ Жаңарту</button><button class="btn" id="tCsv">⬇ Excel (CSV)</button>
        <a class="btn" href="#/course">Курсты қарау</a><button class="btn danger" id="tOut">Шығу</button></div></div>
      ${!API.remote ? '<div class="box warn" style="margin-top:16px"><div class="t">Демо режим</div><div>Сервер (API_URL) қосылмаған: мұнда тек осы браузерде тіркелген студенттер көрінеді. Барлық студенттің деректерін бір жерде жинау үшін НҰСҚАУЛЫҚ.md бойынша Google Sheets серверін қосыңыз.</div></div>' : ''}
      <div class="card tfilter"><div class="filters">
        <label>Топ<select class="inp" id="fg"><option value="">Барлық топтар</option>${groups.map(g => `<option ${g === gFilter ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></label>
        <label>Бөлім<select class="inp" id="fs"><option value="">Барлық бөлімдер</option>${SECTIONS.map((s, i) => `<option value="${s.id}" ${s.id === sFilter ? 'selected' : ''}>${i + 1}. ОН ${s.id} – ${esc(s.title)}</option>`).join('')}</select></label>
        <label>Студент<input class="inp" id="fq" value="${esc(TF.q)}" placeholder="Аты-жөні бойынша іздеу…"></label>
        <button class="btn small" id="fClr">✕ Сүзгіні тазалау</button><span class="muted" id="fcount"></span></div>
        <div id="gOpen"></div></div>
      <div class="kpis" id="kpis"></div>
      <div class="two-col" style="margin-bottom:10px">
        <div class="card"><h3 style="margin-top:0" id="chSecT">Бөлімдер бойынша тест тапсырғандар</h3><div id="chSec"></div></div>
        <div class="card"><h3 style="margin-top:0" id="chGrpT">Топтар бойынша орташа үлгерім</h3><div id="chGrp"></div></div></div>
      <h2>Студенттер тізімі</h2>
      <div class="filters"><button class="btn small" id="gRen">✏️ Топ атауын өзгерту</button><button class="btn small" id="gUnl">🔓 Бөлім ашу / жабу</button></div>
      <div class="filters" id="vwrap"><span class="muted">Бөлім бағандарында көрсету:</span><div class="view-sel" id="vsel">
        ${VIEWS.map(([k, n]) => `<button data-v="${k}" class="${k === view ? 'on' : ''}">${n}</button>`).join('')}</div></div>
      <div class="tbl-wrap"><table class="stat"><thead id="th"></thead><tbody id="tb"></tbody></table></div>
      <h2>Соңғы тест әрекеттері</h2>
      <div class="tbl-wrap" style="max-height:420px;overflow:auto"><table class="stat"><thead><tr><th class="l">Уақыты</th><th class="l">Студент</th><th>Тобы</th><th>Бөлім</th><th>Нәтиже</th><th>Өтті</th></tr></thead>
        <tbody id="ab"></tbody></table></div>
      <h2>🛡 Прокторинг: беттен шығулар</h2>
      <p class="muted">Тест кезінде студент басқа қойындыға не терезеге өтсе, осында жазылады. ⛔ – тест тоқтатылған (${PR_MAX} рет шыққан немесе бетті жапқан).</p>
      <div class="tbl-wrap" style="max-height:420px;overflow:auto"><table class="stat"><thead><tr><th class="l">Уақыты</th><th class="l">Студент</th><th>Тобы</th><th>Бөлім</th><th>Шығу</th><th>Нәтижесі</th><th class="l">Толығырақ</th></tr></thead>
        <tbody id="pb"></tbody></table></div></div>`;

    const filtered = () => rows.filter(r => (!gFilter || r.st.group === gFilter) &&
      (!q || (r.st.surname + ' ' + r.st.name + ' ' + r.st.login).toLowerCase().includes(q)));
    function draw() {
      const list = filtered();
      const cs = curSec();
      const n = list.length || 1;
      const active7 = list.filter(r => r.st.lastActive && (Date.now() - new Date(r.st.lastActive)) < 7 * 864e5).length;
      const share = f => Math.round(list.filter(f).length / n * 100) + '%';
      const mean = f => Math.round(list.reduce((a, r) => a + f(r), 0) / n * 100) + '%';
      const kpi = (v, l) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`;
      const stud = kpi(list.length, 'Студенттер' + (gFilter ? ' (' + esc(gFilter) + ')' : ''));
      if (cs) {
        const taken = list.filter(r => r.sec[cs.id]);
        $('#kpis').innerHTML = [stud,
          kpi(list.filter(r => secOpen(r, cs)).length, '🔓 Бөлім ашық студенттер'),
          kpi(list.filter(r => r.sec[cs.id] && r.sec[cs.id].passed).length, '✓ Тесттен өткендер'),
          kpi(taken.length ? Math.round(taken.reduce((a, r) => a + (r.sec[cs.id].best || 0), 0) / taken.length) + '%' : '—', '📝 Тесттің орташа нәтижесі'),
          kpi(mean(r => r.req[cs.id].theory / cs.topics.length), '📖 Теорияның орташа оқылуы'),
          kpi(mean(r => r.req[cs.id].slides / cs.topics.length), '🖥 Презентациялардың қаралуы'),
          kpi(share(r => r.req[cs.id].videoOk), '🎬 Бейнені толық көргендер'),
          kpi(share(r => r.req[cs.id].trainer), '🎮 Тренажерді орындағандар'),
          kpi(list.reduce((a, r) => a + exits(secPr(r, cs)), 0), '🛡 Тесттен шығу саны')].join('');
      } else {
        $('#kpis').innerHTML = [stud,
          kpi((list.reduce((a, r) => a + r.passed, 0) / n).toFixed(1), `Орташа өткен бөлім (${SECTIONS.length}-ден)`),
          kpi(Math.round(list.reduce((a, r) => a + r.avg, 0) / n) + '%', 'Тесттің орташа нәтижесі'),
          kpi(list.filter(r => r.passed === SECTIONS.length).length, 'Курсты толық аяқтағандар'),
          kpi(active7, 'Соңғы 7 күнде белсенді'),
          kpi(mean(r => r.viewed / TOT), '📖 Теорияның орташа оқылуы'),
          kpi(mean(r => r.slides / TOT), '🖥 Презентациялардың қаралуы'),
          kpi(mean(r => r.videos / SECTIONS.length), '🎬 Бейнелердің толық көрілуі'),
          kpi(mean(r => r.trainers / SECTIONS.length), '🎮 Тренажерлардың орындалуы')].join('');
      }
      const bar = (label, c, of, txt, title) => { const pct = of ? Math.round(c / of * 100) : 0;
        return `<div class="chart-row"><span title="${esc(title || label)}">${esc(label)}</span><div class="bar"><i style="width:${pct}%"></i></div><b>${txt == null ? pct + '%' : txt}</b></div>`; };
      const done = (r, s, v) => { const x = r.req[s.id];
        return v === 'theory' ? x.theoryOk : v === 'slides' ? x.slides === x.total : v === 'video' ? x.videoOk : v === 'trainer' ? x.trainer
          : v === 'all' ? x.ok : !!(r.sec[s.id] && r.sec[s.id].passed); };
      if (cs) {
        $('#chSecT').textContent = `ОН ${cs.id}: толық орындағандар`;
        $('#chSec').innerHTML = [['theory', '📖 Теория'], ['slides', '🖥 Презент.'], ['video', '🎬 Бейне'], ['trainer', '🎮 Тренажер'], ['test', '📝 Тест']]
          .map(([v, l]) => { const c = list.filter(r => done(r, cs, v)).length; return bar(l, c, list.length, c); }).join('');
      } else {
        $('#chSecT').textContent = { test: 'Бөлімдер бойынша тест тапсырғандар', theory: 'Бөлімнің теориясын толық оқығандар', slides: 'Бөлімнің презентацияларын толық қарағандар',
          video: 'Бөлімнің бейнесін көргендер (≥' + VIDEO_REQ + '%)', trainer: 'Тренажерді орындағандар', all: 'Тестке рұқсат шарттарын орындағандар' }[view];
        $('#chSec').innerHTML = SECTIONS.map(s => { const c = list.filter(r => done(r, s, view)).length; return bar(`ОН ${s.id} ${META[s.id].icon}`, c, list.length, c, s.title); }).join('');
      }
      $('#chGrpT').textContent = cs ? `ОН ${cs.id} тестінен өткендер, топ бойынша` : 'Топтар бойынша орташа үлгерім';
      $('#chGrp').innerHTML = groups.filter(g => !gFilter || g === gFilter).map(g => {
        const gr = rows.filter(r => r.st.group === g);
        return cs ? bar(g, gr.filter(r => done(r, cs, 'test')).length, gr.length) : bar(g, gr.reduce((a, r) => a + r.overall, 0), gr.length * 100);
      }).join('') || '<p class="muted">Әзірге деректер жоқ</p>';
      drawOpen();
      $('#vwrap').style.display = cs ? 'none' : '';
      $('#th').innerHTML = cs ? `<tr><th class="l" data-k="name">Аты-жөні ⇅</th><th data-k="group">Тобы ⇅</th><th data-k="c_open">ОН ${cs.id} ⇅</th>
        <th data-k="c_theory">📖 Теория ⇅</th><th data-k="c_slides">🖥 Презент. ⇅</th><th data-k="c_video">🎬 Бейне ⇅</th><th data-k="c_trainer">🎮 Тренажер ⇅</th>
        <th data-k="c_test">📝 Тест ⇅</th><th data-k="c_att">Әрекет ⇅</th><th data-k="c_exits" title="Тест кезінде беттен шығу саны">🛡 Шығу ⇅</th><th data-k="last">Соңғы кіру ⇅</th></tr>` : `<tr>
        <th class="l" data-k="name">Аты-жөні ⇅</th><th data-k="group">Тобы ⇅</th><th data-k="passed">Деңгей ⇅</th>
        ${SECTIONS.map(s => `<th data-k="s${s.id}" title="${esc(s.title)}">ОН ${s.id}</th>`).join('')}
        <th data-k="avg">Тест орт. ⇅</th><th data-k="viewed" title="Оқылған теория">📖 Теория ⇅</th><th data-k="slides" title="Қаралған презентациялар">🖥 Презент. ⇅</th>
        <th data-k="videos" title="Толық көрілген бейнелер">🎬 Бейне ⇅</th><th data-k="trainers" title="Орындалған тренажерлар">🎮 Тренажер ⇅</th><th data-k="prExits" title="Тест кезінде беттен шығу саны">🛡 Шығу ⇅</th><th data-k="last">Соңғы кіру ⇅</th></tr>`;
      $$('#th th').forEach(th => th.onclick = () => { const k = th.dataset.k; if (sortKey === k) sortDir *= -1; else { sortKey = k; sortDir = k === 'name' || k === 'group' ? 1 : -1; } draw(); });
      // кесте
      const key = r => {
        if (sortKey === 'name') return (r.st.surname + ' ' + r.st.name).toLowerCase();
        if (sortKey === 'group') return r.st.group;
        if (sortKey === 'last') return r.st.lastActive ? new Date(r.st.lastActive).getTime() : 0;
        if (sortKey.startsWith('c_') && cs) {
          const x = r.req[cs.id], t = r.sec[cs.id];
          return { c_open: secOpen(r, cs) ? 1 : 0, c_theory: x.theory, c_slides: x.slides, c_video: x.video, c_trainer: x.trainer ? 1 : 0,
            c_test: t ? t.best : -1, c_att: t ? t.attempts : 0, c_exits: exits(secPr(r, cs)) }[sortKey];
        }
        if (sortKey[0] === 's' && sortKey !== 'slides') {
          const id = sortKey.slice(1), t = r.sec[id], q = r.req[id];
          if (view === 'theory') return q.theory; if (view === 'slides') return q.slides;
          if (view === 'video') return q.video; if (view === 'trainer') return q.trainer ? 1 : 0;
          return t ? t.best : -1;
        }
        return r[sortKey];
      };
      list.sort((a, b) => { const x = key(a), y = key(b); return (x > y ? 1 : x < y ? -1 : 0) * sortDir; });
      $('#fcount').textContent = list.length + ' студент';
      const exC = l => { const e = exits(l), k = l.filter(x => x.end).length;
        return e ? `<span class="cell ${k ? 'g2' : 'g3'}" title="Тоқтатылған тест: ${k}">${e}${k ? ' · ⛔' + k : ''}</span>` : '<span class="cell na">0</span>'; };
      if (cs) $('#tb').innerHTML = list.map(r => { const x = r.req[cs.id], t = r.sec[cs.id]; return `<tr data-login="${esc(r.st.login)}" style="cursor:pointer">
        <td class="l"><b>${esc(r.st.surname)} ${esc(r.st.name)}</b></td><td>${esc(r.st.group)}</td><td>${secOpen(r, cs) ? '<span class="badge ok">Ашық</span>' : '<span class="badge lock">🔒 Жабық</span>'}</td>
        <td>${frac(x.theory, x.total)}</td><td>${frac(x.slides, x.total)}</td><td><span class="cell ${x.videoOk ? 'g5' : x.video ? 'g3' : 'g2'}">${x.video}%</span></td><td>${x.trainer ? '✅' : '❌'}</td>
        <td>${t ? `<span class="cell g${grade(t.best)}">${t.passed ? '✓ ' : ''}${t.best}%</span>` : '<span class="cell na">—</span>'}</td><td>${t ? t.attempts : 0}</td><td>${exC(secPr(r, cs))}</td><td class="muted">${fmtDate(r.st.lastActive)}</td></tr>`; }).join('')
        || '<tr><td colspan="11" class="muted" style="padding:24px">Бұл сүзгі бойынша студент табылмады</td></tr>';
      else $('#tb').innerHTML = list.map((r, i) => `<tr data-login="${esc(r.st.login)}" style="cursor:pointer">
        <td class="l"><b>${esc(r.st.surname)} ${esc(r.st.name)}</b></td><td>${esc(r.st.group)}</td>
        <td><span class="lvl">${r.passed}/${SECTIONS.length}</span><div class="muted" style="font-size:11px">${levelName(r.passed)}</div></td>
        ${SECTIONS.map(s => `<td>${secCell(r, s)}</td>`).join('')}
        <td><b>${r.avg ? r.avg + '%' : '—'}</b></td><td>${frac(r.viewed, TOT)}</td><td>${frac(r.slides, TOT)}</td>
        <td>${frac(r.videos, SECTIONS.length)}</td><td>${frac(r.trainers, SECTIONS.length)}</td>
        <td>${exC(r.pr)}</td><td class="muted">${fmtDate(r.st.lastActive)}</td></tr>`).join('')
        || `<tr><td colspan="${SECTIONS.length + 10}" class="muted" style="padding:24px">Әзірге тіркелген студенттер жоқ</td></tr>`;
      $$('#tb tr[data-login]').forEach(tr => tr.onclick = () => details(rows.find(r => r.st.login === tr.dataset.login)));
      const al = attempts.filter(a => (!gFilter || a.group === gFilter) && (!q || String(a.fio).toLowerCase().includes(q)) && (!cs || a.section === cs.id));
      $('#ab').innerHTML = al.slice().reverse().slice(0, 300).map(a => `<tr><td class="l muted">${fmtDate(a.time)}</td><td class="l">${esc(a.fio)}</td><td>${esc(a.group)}</td>
        <td>ОН ${esc(a.section)}</td><td><span class="cell g${grade(a.percent)}">${a.correct}/${a.total} · ${a.percent}%</span></td><td>${a.passed ? '✅' : '❌'}</td></tr>`).join('')
        || '<tr><td colspan="6" class="muted">Әрекеттер жоқ</td></tr>';
      $('#pb').innerHTML = [].concat(...list.map(r => secPr(r, cs).map(x => ({ r, x })))).sort((a, b) => a.x.id < b.x.id ? 1 : -1).slice(0, 300)
        .map(({ r, x }) => `<tr><td class="l muted">${fmtDate(x.id)}</td><td class="l">${esc(r.st.surname)} ${esc(r.st.name)}</td><td>${esc(r.st.group)}</td><td>ОН ${esc(x.s)}</td>
        <td><span class="cell ${x.end ? 'g2' : 'g3'}">${x.e.length}</span></td><td>${x.end ? '⛔ тоқтатылды' : 'аяқтады'}</td><td class="l muted" style="font-size:13px">${prText(x)}</td></tr>`).join('')
        || '<tr><td colspan="7" class="muted">Беттен шығу тіркелмеген</td></tr>';
    }
    function details(r) {
      const st = r.st, p = r.p;
      const myAtt = attempts.filter(a => a.login === st.login).slice().reverse();
      const m = modal(`<h2 style="margin-top:0">${esc(st.surname)} ${esc(st.name)}</h2>
        <p class="muted">Тобы: <b>${esc(st.group)}</b> · Логин: <b>${esc(st.login)}</b> · Тіркелген: ${fmtDate(st.registered)} · Соңғы кіру: ${fmtDate(st.lastActive)}</p>
        <p>Деңгей: <b>${r.passed}/${SECTIONS.length} бөлім – ${levelName(r.passed)}</b> · Тесттің орташа нәтижесі: <b>${r.avg}%</b></p>
        <div class="tbl-wrap"><table class="stat"><thead><tr><th class="l">Бөлім</th><th>📖 Теория</th><th>🖥 Презент.</th><th>🎬 Бейне</th><th>🎮 Тренажер</th><th>Тестке рұқсат</th><th>📝 Тест</th><th>Әрекет</th><th>Бөлімге қолжетімділік</th></tr></thead><tbody>
        ${SECTIONS.map((s, si) => { const t = p.tests[s.id], q = r.req[s.id]; return `<tr><td class="l">ОН ${s.id}</td><td>${frac(q.theory, q.total)}</td><td>${frac(q.slides, q.total)}</td>
          <td><span class="cell ${q.videoOk ? 'g5' : q.video ? 'g3' : 'g2'}">${q.video}%</span></td><td>${q.trainer ? '✅' : '❌'}</td><td>${q.ok ? '✅' : '🔒'}</td>
          <td>${t ? `<span class="cell g${grade(t.best)}">${t.passed ? '✓ ' : ''}${t.best}%</span>` : '—'}</td><td>${t ? t.attempts : 0}</td>
          <td>${naturalUnlocked(si, p) ? '<span class="badge ok">Ашық</span>'
            : p.unlocked[s.id] ? `<span class="badge go">🔓 Оқытушы ашқан</span> <button class="btn small" data-lock="${s.id}">Жабу</button>`
            : `<span class="badge lock">🔒</span> <button class="btn small primary" data-unlock="${s.id}">Ашу</button>`}</td></tr>`; }).join('')}
        </tbody></table></div>
        <p class="muted" style="font-size:13px">«Ашу» – алдыңғы бөлімдердің тестін тапсырмаса да, студентке осы бөлімді ашады. Студент бетті жаңартқанда (немесе қайта кіргенде) бөлім ашылады.</p>
        <h3>Орындалмағандар</h3>
        <div style="max-height:260px;overflow:auto">${SECTIONS.map(s => { const q = r.req[s.id];
          const items = [];
          if (q.unread.length) items.push(`<div class="miss"><b>Оқылмаған теория (${q.unread.length}):</b> ${q.unread.map(t => esc(t.id + ' ' + shortTitle(t.title))).join('; ')}</div>`);
          if (q.noSlides.length) items.push(`<div class="miss"><b>Қаралмаған презентация (${q.noSlides.length}):</b> ${q.noSlides.map(t => esc(t.id)).join(', ')}</div>`);
          if (!q.videoOk) items.push(`<div class="miss"><b>Бейне:</b> ${q.video}% көрілген (${VIDEO_REQ}% керек)</div>`);
          if (!q.trainer) items.push('<div class="miss"><b>Тренажер:</b> орындалмаған</div>');
          return items.length ? `<div style="margin-bottom:8px"><b>ОН ${s.id}. ${esc(s.title)}</b>${items.join('')}</div>` : '';
        }).join('') || '<p style="color:var(--ok)">Барлық материал меңгерілген ✓</p>'}</div>
        <h3>Тест әрекеттері</h3>
        <div style="max-height:200px;overflow:auto">${myAtt.map(a => `<div class="muted" style="font-size:14px">${fmtDate(a.time)} — ОН ${esc(a.section)}: <b style="color:var(--text)">${a.percent}%</b> ${a.passed ? '✅' : '❌'}</div>`).join('') || '<span class="muted">Жоқ</span>'}</div>
        <h3>🛡 Прокторинг</h3>
        <div style="max-height:200px;overflow:auto">${r.pr.map(x => `<div class="muted" style="font-size:14px;margin-bottom:8px"><b style="color:var(--text)">ОН ${esc(x.s)} – ${x.end ? '⛔ тест тоқтатылды' : 'тест аяқталды'}, шығу: ${x.e.length}</b><br>${prText(x)}</div>`).join('') || '<span class="muted">Беттен шығу тіркелмеген</span>'}</div>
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
      $$('[data-unlock],[data-lock]', m.el).forEach(b => b.onclick = async () => {
        const sid = b.dataset.unlock || b.dataset.lock, open = !!b.dataset.unlock;
        b.disabled = true; b.textContent = '…';
        try {
          const res = await API.setUnlock(S.teacher.login, S.teacher.pass, [st.login], sid, open);
          if (res.ok) { m.close(); toast(open ? `ОН ${sid} бөлімі ${st.name} үшін ашылды` : `ОН ${sid} бөлімі қайта жабылды`); routes.teacher(); }
          else { $('#merr', m.el).textContent = res.error; b.disabled = false; }
        } catch (ex) { $('#merr', m.el).textContent = 'Байланыс қатесі: ' + ex.message; b.disabled = false; }
      });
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
    // Таңдалған топқа бөлімді бір басумен ашу
    function drawOpen() {
      const el = $('#gOpen'), gr = rows.filter(r => r.st.group === gFilter);
      $('#gUnl').style.display = gFilter ? 'none' : '';
      if (!gFilter) { el.innerHTML = '<p class="muted" style="margin:0;font-size:14px">🔓 Топқа бөлім ашу үшін жоғарыдан топты таңдаңыз.</p>'; return; }
      el.innerHTML = `<div class="go-t"><b>🔓 «${esc(gFilter)}» тобына бөлім ашу</b> <span class="muted">Батырманы бассаңыз, бөлім топтағы ${gr.length} студентке бірден ашылады</span></div>
        <div class="go-list">${SECTIONS.map((s, i) => {
          const c = gr.filter(r => secOpen(r, s)).length, mine = gr.some(r => !naturalUnlocked(i, r.p) && r.p.unlocked[s.id]), all = c === gr.length;
          return `<div class="go-item ${all ? 'ok' : ''}" title="${esc(s.title)}"><div><b>${i + 1}. ОН ${s.id}</b><div class="muted">${c}/${gr.length} ашық</div></div>
            ${all ? '' : `<button class="btn small primary" data-go="${s.id}">Ашу</button>`}${mine ? `<button class="btn small" data-gc="${s.id}">Жабу</button>` : ''}${all && !mine ? '<span class="badge ok">✓</span>' : ''}</div>`; }).join('')}</div>
        <div class="err" id="goErr"></div>`;
      $$('[data-go],[data-gc]', el).forEach(b => b.onclick = async () => {
        const open = !!b.dataset.go, sid = b.dataset.go || b.dataset.gc, g = gFilter;
        if (!open && !confirm(`«${g}» тобына сіз ашқан ОН ${sid} бөлімі қайта жабылады. Тест арқылы ашқан студенттерде ашық қалады. Жалғастырасыз ба?`)) return;
        $$('button', el).forEach(x => x.disabled = true); b.textContent = '…';
        const fail = t => { drawOpen(); const e = $('#goErr'); if (e) e.textContent = t; };
        try {
          const res = await API.setUnlock(S.teacher.login, S.teacher.pass, gr.map(r => r.st.login), sid, open);
          if (!res.ok) return fail(res.error);
          gr.forEach(r => { if (open) r.p.unlocked[sid] = new Date().toISOString(); else delete r.p.unlocked[sid]; });
          toast(`«${g}»: ОН ${sid} ${res.count} студентке ${open ? 'ашылды' : 'жабылды'}`, 4000);
          if ($('#gOpen') === el) draw();
        } catch (ex) { fail('Байланыс қатесі: ' + ex.message); }
      });
    }
    $('#gUnl').onclick = () => {
      if (!rows.length) { toast('Әзірге студенттер жоқ'); return; }
      const m = modal(`<h2 style="margin-top:0">🔓 Бөлімді ашу / жабу</h2>
        <p class="muted">Таңдалған топтың (немесе барлық студенттің) алдыңғы бөлімдердің тестін тапсырмаса да, қажетті бөлімді ашып береді. Тест арқылы ашылған бөлімдерге әсер етпейді.</p>
        <div class="field"><label>Топ</label><select class="inp" id="uG"><option value="">Барлық студенттер</option>${groups.map(g => `<option ${g === gFilter ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></div>
        <div class="field"><label>Бөлім</label><select class="inp" id="uS">${SECTIONS.map((s, i) => `<option value="${s.id}">${i + 1}. ОН ${s.id} – ${esc(s.title)}</option>`).join('')}</select></div>
        <div class="err" id="uErr"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" id="uOpen">🔓 Ашу</button><button class="btn" id="uClose">🔒 Оқытушы ашқанын жабу</button></div>`);
      const go = async open => {
        const g = $('#uG', m.el).value, sid = $('#uS', m.el).value;
        const logins = rows.filter(r => !g || r.st.group === g).map(r => r.st.login);
        if (!confirm(`${g || 'Барлық студент'} (${logins.length} студент): ОН ${sid} бөлімі ${open ? 'ашылады' : 'жабылады'}. Жалғастырасыз ба?`)) return;
        $$('button', m.el).forEach(b => b.disabled = true);
        try {
          const res = await API.setUnlock(S.teacher.login, S.teacher.pass, logins, sid, open);
          if (res.ok) { m.close(); toast(`ОН ${sid}: ${res.count} студент үшін ${open ? 'ашылды' : 'жабылды'}`); routes.teacher(); }
          else { $('#uErr', m.el).textContent = res.error; $$('button', m.el).forEach(b => b.disabled = false); }
        } catch (ex) { $('#uErr', m.el).textContent = 'Байланыс қатесі: ' + ex.message; $$('button', m.el).forEach(b => b.disabled = false); }
      };
      $('#uOpen', m.el).onclick = () => go(true);
      $('#uClose', m.el).onclick = () => go(false);
    };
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
    $$('#vsel button').forEach(b => b.onclick = () => { view = TF.view = b.dataset.v; $$('#vsel button').forEach(x => x.classList.toggle('on', x === b)); draw(); });
    $('#fg').onchange = e => { gFilter = TF.group = e.target.value; draw(); };
    $('#fs').onchange = e => { sFilter = TF.sec = e.target.value; sortKey = 'name'; sortDir = 1; draw(); };
    $('#fq').oninput = e => { TF.q = e.target.value.trim(); q = TF.q.toLowerCase(); draw(); };
    $('#fClr').onclick = () => { gFilter = sFilter = q = TF.group = TF.sec = TF.q = ''; $('#fg').value = $('#fs').value = $('#fq').value = ''; sortKey = 'name'; sortDir = 1; draw(); };
    $('#tRef').onclick = () => routes.teacher();
    $('#tOut').onclick = () => { S.teacher = null; sessionStorage.removeItem('ip_teacher'); location.hash = '#/'; renderTop(); };
    $('#tCsv').onclick = () => {
      const cs = curSec(), secs = cs ? [cs] : SECTIONS; // Excel де сүзгіге бағынады
      const head = ['Тегі', 'Аты', 'Тобы', 'Логин', 'Өткен бөлімдер', 'Деңгей']
        .concat(...secs.map(s => ['ОН ' + s.id + ' тест %', 'ОН ' + s.id + ' теория', 'ОН ' + s.id + ' презентация', 'ОН ' + s.id + ' бейне %', 'ОН ' + s.id + ' тренажер']),
          ['Тест орташа %', 'Оқылған теория', 'Қаралған презентация', 'Көрілген бейне', 'Тренажерлар', 'Беттен шығу', 'Тоқтатылған тест', 'Соңғы кіру']);
      const lines = [head].concat(filtered().map(r => [r.st.surname, r.st.name, r.st.group, r.st.login, r.passed, levelName(r.passed)]
        .concat(...secs.map(s => { const q = r.req[s.id]; return [r.sec[s.id] ? r.sec[s.id].best : '', q.theory + '/' + q.total, q.slides + '/' + q.total, q.video, q.trainer ? 'Иә' : 'Жоқ']; }),
          [r.avg, r.viewed + '/' + TOT, r.slides + '/' + TOT, r.videos + '/' + SECTIONS.length, r.trainers + '/' + SECTIONS.length, r.prExits, r.prEnds, fmtDate(r.st.lastActive)])));
      const csv = '\ufeff' + lines.map(l => l.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(';')).join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      a.download = 'Informatika_statistika_' + (gFilter ? gFilter.replace(/[^\wА-Яа-яӘәҒғҚқҢңӨөҰұҮүҺһІіЁё-]+/g, '_') + '_' : '') + (cs ? 'ON' + cs.id + '_' : '') + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
    };
    draw();
  }

  /* ================= Маршрутизатор ================= */
  function router() {
    if (PR) PR.end('nav'); // тест кезінде басқа бетке өту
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
  proctorDetect();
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
      S.progress.unlocked = (r.profile.progress || {}).unlocked || {}; // оқытушы ашқан бөлімдер – серверден
      proctorRecover();
      if (JSON.stringify(S.progress) !== before) { storeLocal(); if (!PR) router(); }
      saveProgress();
    }).catch(() => proctorRecover());
  }
})();
