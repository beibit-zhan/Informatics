/**
 * «Информатика» оқыту платформасының серверлік бөлігі (Google Apps Script).
 * Деректер осы скрипт байланған Google Sheets кестесінде сақталады:
 *   Students – студенттер және олардың прогресі
 *   Attempts – әр тест әрекетінің журналы
 * Орнату: НҰСҚАУЛЫҚ.md файлын қараңыз.
 * Әзірлеуші: Худабай Бейбітжан
 */

// ===== ОҚЫТУШЫНЫҢ ЛОГИНІ МЕН ҚҰПИЯСӨЗІ (міндетті түрде өзгертіңіз!) =====
const TEACHER_LOGIN = 'teacher';
const TEACHER_PASS  = 'Informatika2026';
// ========================================================================

const STUDENT_HEADERS = ['login', 'passHash', 'Тегі', 'Аты', 'Тобы', 'Тіркелген', 'Соңғы белсенділік',
                         'Өткен бөлімдер', 'Орташа тест %', 'progress'];
const ATTEMPT_HEADERS = ['Уақыты', 'login', 'Аты-жөні', 'Тобы', 'Бөлім', 'Дұрыс', 'Барлығы', 'Пайыз', 'Өтті'];

function doGet() {
  return out_({ ok: true, msg: 'Информатика платформасының API жұмыс істеп тұр' });
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'Сұраныс қате' }); }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    switch (req.action) {
      case 'register':  return out_(register_(req));
      case 'login':     return out_(login_(req));
      case 'save':      return out_(save_(req));
      case 'attempt':   return out_(attempt_(req));
      case 'teacher':   return out_(teacher_(req));
      case 'resetPass': return out_(resetPass_(req));
      case 'deleteStudent': return out_(deleteStudent_(req));
      case 'updateStudent': return out_(updateStudent_(req));
      case 'renameGroup':   return out_(renameGroup_(req));
      case 'setUnlock':     return out_(setUnlock_(req));
      default:          return out_({ ok: false, error: 'Белгісіз әрекет' });
    }
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function sheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#d9e2f3');
    if (name === 'Students') sh.getRange('A:E').setNumberFormat('@'); // мәтін ретінде сақтау
  }
  return sh;
}

function clean_(s, max) { return String(s == null ? '' : s).replace(/[<>]/g, '').trim().slice(0, max || 80); }

function findRow_(sh, login) {
  const vals = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  for (let i = 1; i < vals.length; i++) if (String(vals[i][0]).toLowerCase() === login) return i + 1;
  return -1;
}

function profile_(row) {
  let progress = {};
  try { progress = JSON.parse(row[9] || '{}'); } catch (e) {}
  return { login: row[0], surname: row[2], name: row[3], group: row[4], registered: row[5], progress: progress };
}

function auth_(req) {
  const sh = sheet_('Students', STUDENT_HEADERS);
  const login = clean_(req.login, 40).toLowerCase();
  const r = findRow_(sh, login);
  if (r < 0) return null;
  const row = sh.getRange(r, 1, 1, STUDENT_HEADERS.length).getValues()[0];
  if (row[1] !== req.passHash) return null;
  return { sh: sh, r: r, row: row };
}

function register_(req) {
  const sh = sheet_('Students', STUDENT_HEADERS);
  const login = clean_(req.login, 40).toLowerCase();
  if (!/^[a-z0-9_.\-]{3,40}$/.test(login)) return { ok: false, error: 'Логин қате (латын әріптері, сандар, 3–40 таңба)' };
  if (!req.passHash || String(req.passHash).length !== 64) return { ok: false, error: 'Құпиясөз қате' };
  if (findRow_(sh, login) > 0) return { ok: false, error: 'Бұл логин бос емес. Басқа логин таңдаңыз.' };
  const now = new Date();
  const row = [login, req.passHash, clean_(req.surname), clean_(req.name), clean_(req.group, 30).toUpperCase(),
               now, now, 0, 0, '{}'];
  sh.appendRow(row);
  return { ok: true, profile: profile_(row) };
}

function login_(req) {
  const a = auth_(req);
  if (!a) return { ok: false, error: 'Логин немесе құпиясөз қате' };
  a.sh.getRange(a.r, 7).setValue(new Date());
  return { ok: true, profile: profile_(a.row) };
}

function summary_(p) {
  const tests = (p && p.tests) || {};
  let passed = 0, sum = 0, n = 0;
  Object.keys(tests).forEach(function (k) {
    if (tests[k].passed) passed++;
    if (typeof tests[k].best === 'number') { sum += tests[k].best; n++; }
  });
  return { passed: passed, avg: n ? Math.round(sum / n) : 0 };
}

function save_(req) {
  const a = auth_(req);
  if (!a) return { ok: false, error: 'Авторизация қатесі' };
  const progress = req.progress || {};
  // оқытушы ашқан бөлімдер тек серверде басқарылады – студенттің сақтауы оларды өзгертпейді
  let old = {};
  try { old = JSON.parse(a.row[9] || '{}'); } catch (e) {}
  progress.unlocked = old.unlocked || {};
  const json = JSON.stringify(progress);
  if (json.length > 45000) return { ok: false, error: 'Прогресс тым үлкен' };
  const s = summary_(progress);
  a.sh.getRange(a.r, 7, 1, 4).setValues([[new Date(), s.passed, s.avg, json]]);
  return { ok: true };
}

function attempt_(req) {
  const a = auth_(req);
  if (!a) return { ok: false, error: 'Авторизация қатесі' };
  const sh = sheet_('Attempts', ATTEMPT_HEADERS);
  const t = req.attempt || {};
  sh.appendRow([new Date(), a.row[0], a.row[2] + ' ' + a.row[3], a.row[4], clean_(t.section, 10),
                Number(t.correct) || 0, Number(t.total) || 0, Number(t.percent) || 0, t.passed ? 'Иә' : 'Жоқ']);
  return save_(req);
}

function teacherOk_(req) { return req.tlogin === TEACHER_LOGIN && req.tpass === TEACHER_PASS; }

function teacher_(req) {
  if (!teacherOk_(req)) return { ok: false, error: 'Оқытушы логині немесе құпиясөзі қате' };
  const sh = sheet_('Students', STUDENT_HEADERS);
  const last = sh.getLastRow();
  const rows = last > 1 ? sh.getRange(2, 1, last - 1, STUDENT_HEADERS.length).getValues() : [];
  const students = rows.filter(function (r) { return r[0]; }).map(function (r) {
    const p = profile_(r);
    p.lastActive = r[6];
    return p;
  });
  const ash = sheet_('Attempts', ATTEMPT_HEADERS);
  const al = ash.getLastRow();
  const from = Math.max(2, al - 1999);
  const attempts = al > 1 ? ash.getRange(from, 1, al - from + 1, ATTEMPT_HEADERS.length).getValues().map(function (r) {
    return { time: r[0], login: r[1], fio: r[2], group: r[3], section: r[4], correct: r[5], total: r[6], percent: r[7], passed: r[8] === 'Иә' };
  }) : [];
  return { ok: true, students: students, attempts: attempts };
}

function resetPass_(req) {
  if (!teacherOk_(req)) return { ok: false, error: 'Рұқсат жоқ' };
  const sh = sheet_('Students', STUDENT_HEADERS);
  const r = findRow_(sh, clean_(req.login, 40).toLowerCase());
  if (r < 0) return { ok: false, error: 'Студент табылмады' };
  sh.getRange(r, 2).setValue(req.passHash);
  return { ok: true };
}

// Оқытушы студенттің тегін, атын, тобын өзгертеді
function updateStudent_(req) {
  if (!teacherOk_(req)) return { ok: false, error: 'Рұқсат жоқ' };
  const sh = sheet_('Students', STUDENT_HEADERS);
  const login = clean_(req.login, 40).toLowerCase();
  const r = findRow_(sh, login);
  if (r < 0) return { ok: false, error: 'Студент табылмады' };
  const surname = clean_(req.surname), name = clean_(req.name), group = clean_(req.group, 30).toUpperCase();
  if (!surname || !name || !group) return { ok: false, error: 'Барлық өрісті толтырыңыз' };
  const old = sh.getRange(r, 3, 1, 3).getValues()[0];
  sh.getRange(r, 3, 1, 3).setValues([[surname, name, group]]);
  // тест журналындағы аты-жөні мен тобын да жаңарту
  const ash = sheet_('Attempts', ATTEMPT_HEADERS);
  const al = ash.getLastRow();
  if (al > 1) {
    const rng = ash.getRange(2, 2, al - 1, 3), vals = rng.getValues();
    let changed = false;
    vals.forEach(function (v) { if (String(v[0]).toLowerCase() === login) { v[1] = surname + ' ' + name; v[2] = group; changed = true; } });
    if (changed) rng.setValues(vals);
  }
  return { ok: true, old: old };
}

// Оқытушы бүкіл топтың атауын өзгертеді (барлық студентте және тест журналында)
function renameGroup_(req) {
  if (!teacherOk_(req)) return { ok: false, error: 'Рұқсат жоқ' };
  const from = clean_(req.from, 30).toUpperCase(), to = clean_(req.to, 30).toUpperCase();
  if (!from || !to) return { ok: false, error: 'Топ атауын жазыңыз' };
  let count = 0;
  const sh = sheet_('Students', STUDENT_HEADERS);
  const last = sh.getLastRow();
  if (last > 1) {
    const rng = sh.getRange(2, 5, last - 1, 1), vals = rng.getValues();
    vals.forEach(function (v) { if (String(v[0]).toUpperCase() === from) { v[0] = to; count++; } });
    rng.setValues(vals);
  }
  const ash = sheet_('Attempts', ATTEMPT_HEADERS);
  const al = ash.getLastRow();
  if (al > 1) {
    const rng = ash.getRange(2, 4, al - 1, 1), vals = rng.getValues();
    vals.forEach(function (v) { if (String(v[0]).toUpperCase() === from) v[0] = to; });
    rng.setValues(vals);
  }
  return { ok: true, count: count };
}

// Оқытушы студенттерге бөлімді ашады (open=true) немесе қайта жабады (open=false)
function setUnlock_(req) {
  if (!teacherOk_(req)) return { ok: false, error: 'Рұқсат жоқ' };
  const section = clean_(req.section, 10);
  if (!/^\d+\.\d+$/.test(section)) return { ok: false, error: 'Бөлім қате' };
  const logins = (req.logins || []).map(function (l) { return clean_(l, 40).toLowerCase(); });
  const sh = sheet_('Students', STUDENT_HEADERS);
  const last = sh.getLastRow();
  if (last < 2) return { ok: true, count: 0 };
  const rng = sh.getRange(2, 1, last - 1, STUDENT_HEADERS.length), vals = rng.getValues();
  let count = 0;
  vals.forEach(function (row, i) {
    if (logins.indexOf(String(row[0]).toLowerCase()) < 0) return;
    let p = {};
    try { p = JSON.parse(row[9] || '{}'); } catch (e) {}
    p.unlocked = p.unlocked || {};
    if (req.open) p.unlocked[section] = new Date().toISOString(); else delete p.unlocked[section];
    sh.getRange(i + 2, 10).setValue(JSON.stringify(p));
    count++;
  });
  return { ok: true, count: count };
}

function deleteStudent_(req) {
  if (!teacherOk_(req)) return { ok: false, error: 'Рұқсат жоқ' };
  const sh = sheet_('Students', STUDENT_HEADERS);
  const r = findRow_(sh, clean_(req.login, 40).toLowerCase());
  if (r < 0) return { ok: false, error: 'Студент табылмады' };
  sh.deleteRow(r);
  return { ok: true };
}
