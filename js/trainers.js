/* Әр бөлімге арналған интерактивті тренажерлар. mount(sectionId, host, onDone) */
window.Trainers = (function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const $ = (s, r) => r.querySelector(s), $$ = (s, r) => Array.from(r.querySelectorAll(s));

  /* Бірнеше бөліктен тұратын тренажер: барлық бөлік орындалғанда onDone шақырылады */
  function parts(host, n, onDone) {
    const done = new Set();
    const st = document.createElement('div');
    st.className = 'card'; st.style.padding = '14px 18px';
    host.prepend(st);
    const upd = () => {
      st.innerHTML = `<div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><span>Орындалған бөліктер: <b>${done.size} / ${n}</b></span>
        ${done.size === n ? '<span class="badge ok">✓ Тренажер толық орындалды</span>' : '<span class="muted">Әр бөлікті орындаңыз</span>'}</div>
        <div class="progress" style="margin-top:8px"><i style="width:${done.size / n * 100}%"></i></div>`;
    };
    upd();
    return k => { if (done.has(k)) return; done.add(k); upd(); if (done.size === n) onDone(); };
  }
  function block(host, title, desc) {
    const b = document.createElement('div'); b.className = 'tr-block';
    b.innerHTML = `<h3>${title}</h3>${desc ? '<p class="muted" style="margin-top:-4px">' + desc + '</p>' : ''}<div class="tb"></div>`;
    host.appendChild(b); return $('.tb', b);
  }

  /* --- Ортақ: «Дұрыс/Қате» жіктеу ойыны --- */
  function trueFalse(el, items, labels, need, onOk) {
    let list = shuffle(items);
    function draw() {
      el.innerHTML = list.map((it, i) => `<div class="statement" data-i="${i}"><span>${esc(it.s)}</span><span class="btns">
        <button class="btn small" data-v="1">${labels[0]}</button><button class="btn small" data-v="0">${labels[1]}</button></span></div>`).join('') +
        '<div style="display:flex;gap:10px;align-items:center;margin-top:8px"><span class="score-line" id="tfs"></span><button class="btn small" id="tfr">Қайтадан</button></div>';
      let answered = 0, right = 0;
      $$('.statement', el).forEach(row => {
        $$('button', row).forEach(b => b.onclick = () => {
          const it = list[+row.dataset.i], ok = (+b.dataset.v === 1) === it.v;
          row.classList.add(ok ? 'ok' : 'bad');
          $('.btns', row).innerHTML = (ok ? '✅ ' : '❌ ') + `<span class="muted" style="font-size:13px">${esc(it.why || (it.v ? labels[0] : labels[1]))}</span>`;
          answered++; if (ok) right++;
          $('#tfs', el).textContent = `Дұрыс: ${right} / ${answered}` + (answered === list.length ? (right >= need ? ' — Тамаша! ✓' : ` — кемінде ${need} керек, қайталаңыз`) : '');
          if (answered === list.length && right >= need) onOk();
        });
      });
      $('#tfr', el).onclick = () => { list = shuffle(items); draw(); };
    }
    draw();
  }

  /* --- Ортақ: сәйкестендіру --- */
  function matcher(el, pairs, onOk) {
    const L = shuffle(pairs.map((p, i) => ({ t: p[0], i }))), R = shuffle(pairs.map((p, i) => ({ t: p[1], i })));
    el.innerHTML = `<div class="match-cols"><div class="col" id="mL">${L.map(x => `<button class="chip" data-i="${x.i}">${esc(x.t)}</button>`).join('')}</div>
      <div class="col" id="mR">${R.map(x => `<button class="chip" data-i="${x.i}">${esc(x.t)}</button>`).join('')}</div></div><p class="score-line" id="mS"></p>`;
    let sel = null, ok = 0, err = 0;
    $$('#mL .chip', el).forEach(b => b.onclick = () => { if (b.classList.contains('ok')) return; $$('#mL .chip', el).forEach(x => x.classList.remove('sel')); b.classList.add('sel'); sel = b; });
    $$('#mR .chip', el).forEach(b => b.onclick = () => {
      if (!sel || b.classList.contains('ok')) return;
      if (sel.dataset.i === b.dataset.i) {
        sel.classList.remove('sel'); sel.classList.add('ok'); b.classList.add('ok'); sel = null; ok++;
        if (ok === pairs.length) { $('#mS', el).textContent = `Барлығы сәйкестендірілді! Қателер: ${err} ✓`; onOk(); }
      } else { err++; b.classList.add('bad'); setTimeout(() => b.classList.remove('bad'), 400); $('#mS', el).textContent = 'Қателер: ' + err; }
    });
  }

  /* --- Ортақ: ретке келтіру --- */
  function orderer(el, steps, onOk) {
    let cur = shuffle(steps.map((s, i) => ({ s, i })));
    if (cur.every((x, k) => x.i === k)) cur.reverse();
    function draw(checked) {
      el.innerHTML = `<div class="order-list">${cur.map((x, k) => `<div class="order-item" style="${checked ? (x.i === k ? 'border-color:var(--ok)' : 'border-color:var(--bad)') : ''}">
        <b style="color:var(--accent)">${k + 1}</b><span>${esc(x.s)}</span><span class="mv"><button class="btn small" data-u="${k}">▲</button><button class="btn small" data-d="${k}">▼</button></span></div>`).join('')}</div>
        <div style="margin-top:10px;display:flex;gap:10px;align-items:center"><button class="btn primary small" id="oc">Тексеру</button><span class="score-line" id="os"></span></div>`;
      $$('[data-u]', el).forEach(b => b.onclick = () => { const k = +b.dataset.u; if (k > 0) { [cur[k - 1], cur[k]] = [cur[k], cur[k - 1]]; draw(); } });
      $$('[data-d]', el).forEach(b => b.onclick = () => { const k = +b.dataset.d; if (k < cur.length - 1) { [cur[k + 1], cur[k]] = [cur[k], cur[k + 1]]; draw(); } });
      $('#oc', el).onclick = () => {
        const good = cur.every((x, k) => x.i === k);
        draw(true);
        $('#os', el).textContent = good ? 'Дұрыс реттілік! ✓' : 'Қате орындар қызылмен белгіленді – түзетіңіз';
        if (good) onOk();
      };
    }
    draw();
  }

  /* --- Ортақ: есептер генераторы --- */
  function quizGen(el, gen, need, onOk, hintFn) {
    let score = 0, cur;
    function next() {
      cur = gen();
      el.innerHTML = `<div style="font-size:18px;margin-bottom:10px">${cur.q}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><input class="inp" id="qa" style="max-width:260px" placeholder="Жауабыңыз" autocomplete="off">
        <button class="btn primary" id="qc">Тексеру</button>${hintFn ? '<button class="btn" id="qh">Көмек</button>' : ''}</div>
        <div id="qm" style="margin-top:10px;min-height:24px"></div><div class="score-line">Дұрыс жауаптар: ${score} / ${need}</div>`;
      const inp = $('#qa', el); inp.focus();
      const check = () => {
        const v = inp.value.trim().toUpperCase().replace(/\s+/g, '').replace(',', '.');
        if (!v) return;
        if (cur.check ? cur.check(v) : v === String(cur.a).toUpperCase()) {
          score++;
          $('#qm', el).innerHTML = '<span style="color:var(--ok)">✅ Дұрыс!</span>';
          if (score === need) { onOk(); }
          setTimeout(next, 900);
        } else $('#qm', el).innerHTML = `<span style="color:var(--bad)">❌ Қате. Дұрыс жауап: <b>${esc(cur.a)}</b></span> <button class="btn small" id="qn">Келесі</button>`;
        const qn = $('#qn', el); if (qn) qn.onclick = next;
      };
      $('#qc', el).onclick = check;
      inp.onkeydown = e => { if (e.key === 'Enter') check(); };
      if (hintFn) $('#qh', el).onclick = () => { $('#qm', el).innerHTML = '<pre class="code" style="margin:0">' + esc(hintFn(cur)) + '</pre>'; };
    }
    next();
  }

  const T = {};

  /* ========== ОН 6.1 ========== */
  T['6.1'] = (host, done) => {
    const mark = parts(host, 2, done);
    trueFalse(block(host, '1. Қауіпсіздік ережелері: дұрыс па, қате ме?', 'Әр әрекетке баға беріңіз. Кемінде 10 дұрыс жауап қажет.'), [
      { s: 'Компьютер жанында тамақ ішуге және су ішуге болады.', v: false, why: 'Тыйым салынады – сұйықтық қысқа тұйықталу тудырады' },
      { s: 'Жанып жатқан электр құрылғысын сумен сөндіру керек.', v: false, why: 'Сумен болмайды – ток соғады; ұнтақты/көмірқышқыл өрт сөндіргіш' },
      { s: 'Монитор көзден 50–70 см қашықтықта болуы керек.', v: true },
      { s: 'Зақымдалған сымды байқасаң, оқытушыға дереу хабарлау керек.', v: true },
      { s: 'Жұмыс істеп тұрған компьютердің корпусын ашуға болады.', v: false, why: 'Тек ток өшірілгенде және маманның рұқсатымен' },
      { s: 'Әр 20 минут сайын 20 секунд 6 метр қашықтыққа қарау көзді қорғайды.', v: true, why: '«20-20-20» ережесі' },
      { s: 'Компьютерлік сыныпта ылғалдылықтың оңтайлы мәні 40–60 %.', v: true },
      { s: 'Ылғал қолмен розеткаға ашаны қосуға болады.', v: false, why: 'Ток соғу қаупі' },
      { s: 'Қайталама нұсқаулық кемінде 6 айда бір рет өткізіледі.', v: true },
      { s: 'Ұйықтар алдында ұзақ уақыт смартфонға қарау ұйқыны жақсартады.', v: false, why: 'Көк жарық мелатонинді тежейді' },
      { s: 'egov.kz – Электрондық үкіметтің ресми порталы.', v: true },
      { s: 'ЭЦҚ құпиясөзін досыңызға айтуға болады.', v: false, why: 'ЭЦҚ – сіздің электрондық қолыңыз, оны ешкімге бермеңіз' }
    ], ['Дұрыс', 'Қате'], 10, () => mark('tf'));

    const el = block(host, '2. Эргономика: жұмыс орнын баптаңыз', 'Барлық параметрді санитариялық нормаға (суық кезең) келтіріңіз.');
    const P = [
      { k: 'dist', n: 'Монитор қашықтығы', u: 'см', min: 20, max: 120, v: 30, ok: [50, 70] },
      { k: 'temp', n: 'Ауа температурасы', u: '°C', min: 14, max: 32, v: 28, ok: [22, 24] },
      { k: 'hum', n: 'Салыстырмалы ылғалдылық', u: '%', min: 10, max: 90, v: 20, ok: [40, 60] },
      { k: 'lux', n: 'Жұмыс бетінің жарықтануы', u: 'люкс', min: 100, max: 900, v: 150, ok: [300, 500], step: 10 },
      { k: 'brk', n: 'Үзіліс аралығы', u: 'мин', min: 15, max: 180, v: 150, ok: [45, 60], step: 5 }
    ];
    el.innerHTML = P.map(p => `<div style="margin-bottom:14px"><div style="display:flex;justify-content:space-between"><span>${p.n}</span><b id="v_${p.k}"></b></div>
      <input type="range" min="${p.min}" max="${p.max}" step="${p.step || 1}" value="${p.v}" id="r_${p.k}" style="width:100%"></div>`).join('') +
      '<div id="ergo" class="score-line"></div><div class="muted" style="font-size:13px">Кеңес: үзіліс әр 45–60 минут сайын 10–15 минут.</div>';
    const upd = () => {
      let good = 0;
      P.forEach(p => {
        const v = +$('#r_' + p.k, el).value, ok = v >= p.ok[0] && v <= p.ok[1];
        if (ok) good++;
        $('#v_' + p.k, el).innerHTML = `${v} ${p.u} ${ok ? '✅' : '⚠️'}`;
      });
      $('#ergo', el).textContent = good === P.length ? 'Жұмыс орны нормаға сай! ✓' : `Нормаға сай: ${good} / ${P.length}`;
      if (good === P.length) mark('ergo');
    };
    $$('input', el).forEach(i => i.oninput = upd); upd();
  };

  /* ========== ОН 6.2 ========== */
  T['6.2'] = (host, done) => {
    const mark = parts(host, 3, done);
    matcher(block(host, '1. Құрылғы мен функциясын сәйкестендіріңіз', 'Сол жақтан құрылғыны, оң жақтан оның қызметін таңдаңыз.'), [
      ['АЛҚ (ALU)', 'Арифметикалық және логикалық амалдар'], ['Басқару құрылғысы', 'Командаларды декодтап, басқа блоктарды басқарады'],
      ['Кэш жады', 'Жиі қолданылатын деректерді процессорға жақын сақтайды'], ['ЖЖҚ (RAM)', 'Жұмыс кезіндегі уақытша жад, ток өшсе тазарады'],
      ['SSD', 'Деректерді ұзақ уақыт сақтайтын жылдам диск'], ['NPU', 'Нейрондық желі есептеулерін жеделдетеді'],
      ['GPU', 'Графиканы және параллель есептеулерді өңдейді'], ['Аналық плата', 'Барлық компоненттерді байланыстырады']
    ], () => mark('m'));
    orderer(block(host, '2. Команданы орындау циклының кезеңдерін ретке келтіріңіз', '▲▼ батырмаларымен жылжытыңыз.'), [
      'Fetch – команданы жадтан алу', 'Decode – команданы декодтау (не істеу керегін анықтау)',
      'Execute – АЛҚ-да команданы орындау', 'Write back – нәтижені регистрге/жадқа жазу'
    ], () => mark('o'));
    quizGen(block(host, '3. Есептер: процессор және батарея', '3 есепті дұрыс шығарыңыз (жауапты сан түрінде жазыңыз).'), () => {
      const t = rnd(0, 2);
      if (t === 0) { const g = rnd(2, 5), ipc = rnd(2, 4), c = [2, 4, 6, 8][rnd(0, 3)];
        return { q: `Процессор жиілігі <b>${g} ГГц</b>, IPC = <b>${ipc}</b>, ядро саны <b>${c}</b>. Процессор секундына неше миллиард команда орындайды?`, a: g * ipc * c }; }
      if (t === 1) { const cap = [3000, 4000, 4500, 5000, 6000][rnd(0, 4)], cur = [200, 250, 300, 400, 500][rnd(0, 4)];
        return { q: `Батарея сыйымдылығы <b>${cap} мА·сағ</b>, телефон орташа <b>${cur} мА</b> тұтынады. Батарея неше сағатқа жетеді? (бүтін санға дейін дөңгелектеңіз)`, a: Math.round(cap / cur) }; }
      const g = rnd(1, 5);
      return { q: `<b>${g} ГГц</b> жиілік секундына неше миллион такт береді?`, a: g * 1000 };
    }, 3, () => mark('q'), c => 'Формулалар:\nӨнімділік = жиілік (ГГц) × IPC × ядро саны (млрд команда/с)\nЖұмыс уақыты = сыйымдылық (мА·сағ) ÷ ток (мА)\n1 ГГц = 1000 МГц = 1 000 000 000 такт/с');
  };

  /* ========== ОН 6.3 ========== */
  T['6.3'] = (host, done) => {
    const mark = parts(host, 3, done);
    const sub = { 2: '₂', 8: '₈', 10: '₁₀', 16: '₁₆' };
    quizGen(block(host, '1. Санау жүйесі тренажері', '5 санды дұрыс аударыңыз. «Көмек» батырмасы шешу жолын көрсетеді.'), () => {
      const dirs = [[10, 2], [2, 10], [10, 16], [16, 10], [2, 8], [10, 8], [2, 16]];
      const [f, t] = dirs[rnd(0, dirs.length - 1)], n = rnd(10, 255);
      return { q: `<b>${n.toString(f).toUpperCase()}${sub[f]}</b> санын <b>${t}-лік</b> жүйеге аударыңыз`, a: n.toString(t).toUpperCase(), n, f, t };
    }, 5, () => mark('conv'), c => {
      if (c.f === 10) {
        let n = c.n, s = '';
        while (n > 0) { s += `${n} : ${c.t} = ${Math.floor(n / c.t)} (қалдық ${(n % c.t).toString(16).toUpperCase()})\n`; n = Math.floor(n / c.t); }
        return s + 'Қалдықтарды төменнен жоғары оқыңыз.';
      }
      if (c.t === 10) { const d = c.n.toString(c.f).toUpperCase().split('');
        return d.map((x, i) => `${x}·${c.f}^${d.length - 1 - i}`).join(' + ') + ' = ...'; }
      return c.t === 8 ? 'Екілік санды оңнан солға қарай 3 цифрдан топтаңыз, әр топты сегіздік цифрға айналдырыңыз.'
        : 'Екілік санды оңнан солға қарай 4 цифрдан топтаңыз, әр топты он алтылық цифрға айналдырыңыз (1010=A … 1111=F).';
    });

    const g = block(host, '2. Логикалық вентильдер симуляторы', 'A және B кірістерін басып өзгертіңіз, вентильдердің шығысын бақылаңыз.');
    let A = 0, B = 0;
    const gates = [['AND (ЖӘНЕ)', 'A ∧ B', (a, b) => a & b], ['OR (НЕМЕСЕ)', 'A ∨ B', (a, b) => a | b], ['XOR', 'A ⊕ B', (a, b) => a ^ b],
      ['NOT A (ЕМЕС)', '¬A', a => 1 - a], ['NAND', '¬(A ∧ B)', (a, b) => 1 - (a & b)], ['NOR', '¬(A ∨ B)', (a, b) => 1 - (a | b)]];
    let seen = new Set();
    function drawG() {
      seen.add(A + '' + B);
      g.innerHTML = `<div style="display:flex;gap:14px;align-items:center;margin-bottom:14px"><span>A</span><button class="toggle ${A ? 'on' : ''}" id="ta">${A}</button>
        <span>B</span><button class="toggle ${B ? 'on' : ''}" id="tb">${B}</button><span class="muted">Зерттелген комбинациялар: ${seen.size} / 4</span></div>
        <div class="gate-grid">${gates.map(x => { const o = x[2](A, B); return `<div class="gate"><div class="muted" style="font-size:13px">${x[0]}</div><div>${x[1]}</div><div class="out ${o ? 'on' : 'off'}">${o}</div></div>`; }).join('')}</div>`;
      $('#ta', g).onclick = () => { A = 1 - A; drawG(); };
      $('#tb', g).onclick = () => { B = 1 - B; drawG(); };
      if (seen.size === 4) mark('gates');
    }
    drawG();

    const tt = block(host, '3. Ақиқат кестесін толтырыңыз: F = (A ∨ B) ∧ ¬C', 'F бағанындағы ұяшықтарды басып 0/1 мәнін қойыңыз, содан кейін тексеріңіз.');
    const rows = []; for (let i = 0; i < 8; i++) rows.push([(i >> 2) & 1, (i >> 1) & 1, i & 1]);
    const user = new Array(8).fill(null);
    function drawT(check) {
      tt.innerHTML = `<div class="tbl-wrap" style="max-width:420px"><table class="data"><tr><th>A</th><th>B</th><th>C</th><th>A ∨ B</th><th>¬C</th><th>F</th></tr>
        ${rows.map((r, i) => { const f = (r[0] | r[1]) & (1 - r[2]); const st = check ? (user[i] === f ? 'color:var(--ok)' : 'color:var(--bad)') : '';
          return `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td class="muted">${check ? r[0] | r[1] : '?'}</td><td class="muted">${check ? 1 - r[2] : '?'}</td>
            <td><button class="btn small" data-i="${i}" style="min-width:44px;${st}">${user[i] == null ? '·' : user[i]}</button></td></tr>`; }).join('')}</table></div>
        <button class="btn primary small" id="tck">Тексеру</button> <span class="score-line" id="tcs"></span>`;
      $$('[data-i]', tt).forEach(b => b.onclick = () => { const i = +b.dataset.i; user[i] = user[i] === 1 ? 0 : 1; drawT(); });
      $('#tck', tt).onclick = () => {
        const ok = rows.every((r, i) => user[i] === ((r[0] | r[1]) & (1 - r[2])));
        drawT(true);
        $('#tcs', tt).textContent = ok ? 'Барлығы дұрыс! ✓' : 'Қателер бар – қызыл мәндерді түзетіңіз';
        if (ok) mark('tt');
      };
    }
    drawT();
  };

  /* ========== ОН 6.4 ========== */
  T['6.4'] = (host, done) => {
    const mark = parts(host, 2, done);
    const el = block(host, '1. SQL тренажері', 'Браузердегі нақты SQLite базасы. Кесте: <code>students(id, name, grp, score, city)</code>. Әр тапсырмаға сұраныс жазып, «Орындау» батырмасын басыңыз.');
    el.innerHTML = '<p class="muted">SQL қозғалтқышы жүктелуде…</p>';
    const tasks = [
      { t: 'Барлық студенттерді шығарыңыз.', sol: 'SELECT * FROM students', ord: false },
      { t: 'ЕТ-9-26-2 тобындағы студенттердің тек атын (name) шығарыңыз.', sol: "SELECT name FROM students WHERE grp='ЕТ-9-26-2'", ord: false },
      { t: 'Студенттердің аты мен баллын балл бойынша кему ретімен шығарыңыз.', sol: 'SELECT name, score FROM students ORDER BY score DESC', ord: true },
      { t: 'Әр топтағы студенттер санын шығарыңыз (grp, COUNT(*)).', sol: 'SELECT grp, COUNT(*) FROM students GROUP BY grp', ord: false },
      { t: 'Баллы 85-тен жоғары Астанадағы студенттердің атын шығарыңыз.', sol: "SELECT name FROM students WHERE score > 85 AND city='Астана'", ord: false },
      { t: 'Барлық студенттердің орташа баллын шығарыңыз (AVG).', sol: 'SELECT AVG(score) FROM students', ord: false }
    ];
    const seed = `CREATE TABLE students(id INTEGER PRIMARY KEY, name TEXT, grp TEXT, score INTEGER, city TEXT);
      INSERT INTO students(name,grp,score,city) VALUES
      ('Айбек','ЕТ-9-26-2',92,'Астана'),('Дана','ЕТ-9-26-2',78,'Қарағанды'),('Ерлан','ЕТ-9-26-4',65,'Астана'),
      ('Жанар','ЕТ-9-26-4',88,'Астана'),('Мирас','ЕТ-9-26-2',71,'Көкшетау'),('Аружан','ЕТ-9-26-4',95,'Павлодар'),
      ('Нұрсұлтан','ЕТ-9-26-2',84,'Астана'),('Томирис','ЕТ-9-26-4',59,'Қостанай');`;
    function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
    (window.initSqlJs ? Promise.resolve() : loadScript('https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.js'))
      .then(() => window.initSqlJs({ locateFile: f => 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/' + f }))
      .then(SQL => {
        const db = new SQL.Database(); db.run(seed);
        const solved = new Set();
        let cur = 0;
        const run = sql => { const r = db.exec(sql); return r.length ? r[0] : { columns: [], values: [] }; };
        const norm = (r, ord) => { const rows = r.values.map(v => JSON.stringify(v.map(x => typeof x === 'number' ? Math.round(x * 100) / 100 : x))); return (ord ? rows : rows.sort()).join('|'); };
        const tbl = r => r.columns.length ? `<div class="tbl-wrap"><table class="data"><tr>${r.columns.map(c => '<th>' + esc(c) + '</th>').join('')}</tr>
          ${r.values.map(v => '<tr>' + v.map(x => '<td>' + esc(x) + '</td>').join('') + '</tr>').join('')}</table></div>` : '<p class="muted">Нәтиже жоқ</p>';
        function draw() {
          el.innerHTML = `<div class="chips" style="margin-bottom:12px">${tasks.map((t, i) => `<button class="chip ${i === cur ? 'sel' : ''} ${solved.has(i) ? 'ok' : ''}" data-i="${i}">${solved.has(i) ? '✓ ' : ''}${i + 1}-тапсырма</button>`).join('')}</div>
            <p><b>Тапсырма ${cur + 1}:</b> ${esc(tasks[cur].t)}</p>
            <textarea class="code-in" id="sq" style="min-height:110px" spellcheck="false">SELECT </textarea>
            <div style="display:flex;gap:8px;margin:8px 0;flex-wrap:wrap"><button class="btn primary" id="sr">▶ Орындау</button><button class="btn" id="sh">Көмек</button>
            <span class="score-line" style="align-self:center">Шешілді: ${solved.size} / ${tasks.length} (4 жеткілікті)</span></div><div id="sm"></div><div id="so"></div>`;
          $$('[data-i]', el).forEach(b => b.onclick = () => { cur = +b.dataset.i; draw(); });
          $('#sh', el).onclick = () => { $('#sm', el).innerHTML = '<pre class="code">' + esc(tasks[cur].sol) + ';</pre>'; };
          $('#sr', el).onclick = () => {
            const sql = $('#sq', el).value.trim();
            if (/\b(drop|delete|update|insert|alter|create)\b/i.test(sql)) { $('#sm', el).innerHTML = '<p class="err">Бұл тренажерде тек SELECT сұраныстары рұқсат етілген.</p>'; return; }
            try {
              const r = run(sql), ok = norm(r, tasks[cur].ord) === norm(run(tasks[cur].sol), tasks[cur].ord);
              $('#so', el).innerHTML = tbl(r);
              $('#sm', el).innerHTML = ok ? '<p style="color:var(--ok)">✅ Дұрыс! Нәтиже күтілгенмен сәйкес.</p>' : '<p style="color:var(--bad)">❌ Нәтиже күтілгеннен өзгеше. Шартты тексеріңіз.</p>';
              if (ok) { solved.add(cur); if (solved.size >= 4) mark('sql'); setTimeout(() => { if (cur < tasks.length - 1) { cur++; } draw(); $('#so', el).innerHTML = tbl(r); }, 1200); }
            } catch (e) { $('#sm', el).innerHTML = '<p class="err">SQL қатесі: ' + esc(e.message) + '</p>'; }
          };
        }
        draw();
      }).catch(() => { el.innerHTML = '<p class="err">SQL қозғалтқышын жүктеу мүмкін болмады (интернет байланысын тексеріңіз).</p><button class="btn" id="skip">Бөлікті өткізу</button>'; $('#skip', el).onclick = () => mark('sql'); });

    // Блокчейн симуляторы
    const bc = block(host, '2. Блокчейн симуляторы', 'Блоктағы деректі өзгертсеңіз, хэш өзгеріп, тізбек бұзылады. Тапсырма: 2-блоктағы мәтінді өзгертіп, тізбекті «майнинг» арқылы қайта жарамды етіңіз (хэш «000»-нан басталуы керек).');
    const blocks = [{ data: 'Айбек → Дана: 10 монета', nonce: 0 }, { data: 'Дана → Ерлан: 4 монета', nonce: 0 }, { data: 'Ерлан → Жанар: 2 монета', nonce: 0 }];
    const original = blocks[1].data;
    const H = s => API.sha256(s);
    async function hashOf(i, prev) { return H(i + '|' + prev + '|' + blocks[i].data + '|' + blocks[i].nonce); }
    async function mine(i, prev) { let n = 0; for (;;) { blocks[i].nonce = n; const h = await hashOf(i, prev); if (h.startsWith('000')) return; n++; } }
    async function drawBC() {
      let prev = '0'.repeat(16), allOk = true; const hs = [];
      for (let i = 0; i < blocks.length; i++) { const h = await hashOf(i, prev); const ok = h.startsWith('000'); if (!ok) allOk = false; hs.push({ h, prev, ok }); prev = h; }
      bc.innerHTML = `<div class="chain">${blocks.map((b, i) => `<div class="block ${hs[i].ok ? '' : 'bad'}"><b>Блок #${i + 1}</b> ${hs[i].ok ? '✅' : '❌'}
        <div class="muted" style="margin-top:6px">Дерек:</div><input class="inp" data-i="${i}" value="${esc(b.data)}" style="padding:6px 8px;font-size:13px">
        <div class="muted" style="margin-top:6px">Nonce: ${b.nonce}</div><div class="muted">Алдыңғы хэш:</div><div class="h">${hs[i].prev.slice(0, 32)}…</div>
        <div class="muted">Хэш:</div><div class="h" style="color:${hs[i].ok ? 'var(--ok)' : 'var(--bad)'}">${hs[i].h.slice(0, 32)}…</div>
        <button class="btn small" data-m="${i}" style="margin-top:8px">⛏ Майнинг</button></div>`).join('')}</div>
        <p class="score-line">${allOk ? (blocks[1].data !== original ? 'Тізбек өзгертіліп, қайта жарамды болды ✓' : 'Тізбек жарамды. Енді 2-блоктың дерегін өзгертіп көріңіз.') : 'Тізбек бұзылған! Қызыл блоктарды ретімен майнинг жасаңыз.'}</p>`;
      if (allOk && blocks[1].data !== original) mark('bc');
      $$('input[data-i]', bc).forEach(inp => inp.onchange = () => { blocks[+inp.dataset.i].data = inp.value; drawBC(); });
      $$('[data-m]', bc).forEach(b => b.onclick = async () => {
        const i = +b.dataset.m; b.disabled = true; b.textContent = '⛏ Есептелуде…';
        let p = '0'.repeat(16); for (let k = 0; k < i; k++) p = await hashOf(k, p);
        await mine(i, p); drawBC();
      });
    }
    (async () => { let p = '0'.repeat(16); for (let i = 0; i < blocks.length; i++) { await mine(i, p); p = await hashOf(i, p); } drawBC(); })();
  };

  /* ========== ОН 6.5 ========== */
  T['6.5'] = (host, done) => {
    const mark = parts(host, 1, done);
    const el = block(host, 'HTML/CSS онлайн редакторы', 'Сол жақта код жазыңыз – оң жақта нәтиже бірден көрінеді. Барлық тапсырма автоматты тексеріледі.');
    const checks = [
      ['<h1> тегімен тақырып жазыңыз', d => { const h = d.querySelector('h1'); return h && h.textContent.trim().length > 2; }],
      ['Кемінде екі <p> абзац қосыңыз', d => d.querySelectorAll('p').length >= 2],
      ['Сілтеме жасаңыз: <a href="https://...">', d => Array.from(d.querySelectorAll('a[href]')).some(a => /^https?:\/\//.test(a.getAttribute('href')))],
      ['Кемінде 3 жолдан тұратын кесте (<table>, <tr>, <td>)', d => d.querySelectorAll('table tr').length >= 3],
      ['Тізім жасаңыз (<ul> немесе <ol>, кемінде 3 <li>)', d => d.querySelectorAll('ul li, ol li').length >= 3],
      ['Сурет қосыңыз: <img src="..." alt="...">', d => Array.from(d.querySelectorAll('img')).some(i => i.getAttribute('src') && i.getAttribute('alt'))],
      ['CSS: <h1> түсін өзгертіңіз (color)', (d, w) => { const h = d.querySelector('h1'); if (!h) return false; const c = w.getComputedStyle(h).color; return c !== 'rgb(0, 0, 0)'; }],
      ['CSS: бет фонын өзгертіңіз (body background)', (d, w) => { const c = w.getComputedStyle(d.body).backgroundColor; return c !== 'rgba(0, 0, 0, 0)' && c !== 'rgb(255, 255, 255)'; }]
    ];
    const start = `<!DOCTYPE html>
<html lang="kk">
<head>
<meta charset="utf-8">
<style>
  body { font-family: Arial, sans-serif; padding: 16px; }
  /* Осында CSS жазыңыз */
</style>
</head>
<body>
  <!-- Осында HTML жазыңыз: менің мамандығым туралы бет -->

</body>
</html>`;
    el.innerHTML = `<div class="editor-grid"><textarea class="code-in" id="hc" spellcheck="false"></textarea><iframe class="preview" id="hp" sandbox="allow-same-origin"></iframe></div>
      <div style="margin-top:12px" id="hk"></div><button class="btn small" id="hr">Бастапқы кодқа қайтару</button> <button class="btn small" id="hx">Үлгіні көрсету</button>`;
    const ta = $('#hc', el), fr = $('#hp', el);
    ta.value = localStorage.getItem('ip_html_draft') || start;
    let tm;
    function render() {
      localStorage.setItem('ip_html_draft', ta.value);
      fr.srcdoc = ta.value;
    }
    fr.onload = () => {
      const d = fr.contentDocument, w = fr.contentWindow; let n = 0;
      $('#hk', el).innerHTML = checks.map(c => { let ok = false; try { ok = !!c[1](d, w); } catch (e) {} if (ok) n++;
        return `<div style="padding:4px 0">${ok ? '✅' : '⬜'} ${esc(c[0])}</div>`; }).join('') + `<p class="score-line">Орындалды: ${n} / ${checks.length}</p>`;
      if (n === checks.length) mark('html');
    };
    ta.oninput = () => { clearTimeout(tm); tm = setTimeout(render, 400); };
    ta.onkeydown = e => { if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.setRangeText('  ', s, ta.selectionEnd, 'end'); } };
    $('#hr', el).onclick = () => { ta.value = start; render(); };
    $('#hx', el).onclick = () => { ta.value = start.replace('/* Осында CSS жазыңыз */', 'body { background: #eef4ff; }\n  h1 { color: #1a5fb4; }\n  table { border-collapse: collapse; }\n  td, th { border: 1px solid #999; padding: 6px; }')
      .replace('<!-- Осында HTML жазыңыз: менің мамандығым туралы бет -->', `<h1>Менің мамандығым</h1>
  <p>Мен есептеу техникасы мамандығында оқимын.</p>
  <p>Толығырақ: <a href="https://egov.kz">egov.kz</a></p>
  <img src="https://upload.wikimedia.org/wikipedia/commons/thumb/d/d3/Arduino_ftdi_chip-1.jpg/320px-Arduino_ftdi_chip-1.jpg" alt="Плата" width="200">
  <ul><li>Компьютер жинау</li><li>Желі баптау</li><li>Бағдарламалау</li></ul>
  <table><tr><th>Пән</th><th>Сағат</th></tr><tr><td>Информатика</td><td>96</td></tr><tr><td>Желілер</td><td>72</td></tr></table>`); render(); };
    render();
  };

  /* ========== ОН 6.6 ========== */
  T['6.6'] = (host, done) => {
    const mark = parts(host, 3, done);
    // Көпіршікті сұрыптау визуализаторы
    const v = block(host, '1. Көпіршікті сұрыптау (Bubble sort) визуализаторы', 'Алгоритмнің қадамдарын бақылаңыз: сары – салыстырылып жатқан, жасыл – орнына келген элементтер. Соңына дейін жеткізіңіз.');
    let arr, steps, si, timer;
    function genSteps(a) {
      a = a.slice(); const s = []; const n = a.length;
      for (let i = 0; i < n - 1; i++) {
        for (let j = 0; j < n - 1 - i; j++) {
          s.push({ a: a.slice(), cmp: [j, j + 1], done: n - i });
          if (a[j] > a[j + 1]) { [a[j], a[j + 1]] = [a[j + 1], a[j]]; s.push({ a: a.slice(), cmp: [j, j + 1], done: n - i, sw: true }); }
        }
      }
      s.push({ a: a.slice(), cmp: [], done: 0 });
      return s;
    }
    function reset() { arr = shuffle([3, 7, 1, 9, 4, 6, 2, 8, 5]); steps = genSteps(arr); si = 0; drawV(); }
    function drawV() {
      const s = steps[si];
      const cmpCount = steps.slice(0, si + 1).filter(x => !x.sw && x.cmp.length).length;
      const swCount = steps.slice(0, si + 1).filter(x => x.sw).length;
      v.innerHTML = `<div class="bars">${s.a.map((x, k) => `<div class="b ${s.cmp.includes(k) ? 'cmp' : ''} ${k >= s.done ? 'done' : ''}" style="height:${x * 10}%"><span>${x}</span></div>`).join('')}</div>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;align-items:center"><button class="btn small" id="vs">Қадам →</button><button class="btn small primary" id="vp">${timer ? '⏸ Тоқтату' : '▶ Автоматты'}</button>
        <button class="btn small" id="vr">Жаңа массив</button><span class="muted">Салыстыру: ${cmpCount} · Орын ауыстыру: ${swCount} · ${si + 1}/${steps.length}</span></div>`;
      $('#vs', v).onclick = () => step();
      $('#vp', v).onclick = () => { if (timer) { clearInterval(timer); timer = null; } else timer = setInterval(() => { if (!document.body.contains(v)) return clearInterval(timer); step(); }, 350); drawV(); };
      $('#vr', v).onclick = () => { clearInterval(timer); timer = null; reset(); };
    }
    function step() { if (si < steps.length - 1) { si++; drawV(); } else { clearInterval(timer); timer = null; drawV(); mark('bubble'); } }
    reset();

    // Екілік іздеу ойыны
    const b = block(host, '2. Екілік іздеу: санды тап', 'Компьютер 1-ден 100-ге дейін сан ойлады. Екілік іздеу стратегиясымен 7 немесе одан аз әрекетте табыңыз.');
    function binGame() {
      const secret = rnd(1, 100); let lo = 1, hi = 100, tries = 0;
      b.innerHTML = `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input class="inp" id="bg" type="number" min="1" max="100" style="max-width:140px" placeholder="1–100">
        <button class="btn primary" id="bt">Тексеру</button><span class="muted" id="br">Аралық: [1; 100] · ұсыныс: 50</span></div><div id="bm" style="margin-top:10px"></div>`;
      const go = () => {
        const x = +$('#bg', b).value; if (!x) return; tries++;
        if (x === secret) {
          $('#bm', b).innerHTML = `<p style="color:var(--ok)">✅ Таптыңыз! ${tries} әрекет. ${tries <= 7 ? 'Екілік іздеу log₂100 ≈ 7 қадам – тамаша!' : '7 әрекеттен көп – ортаңғы санды таңдап көріңіз.'}</p><button class="btn small" id="ba">Қайта ойнау</button>`;
          $('#ba', b).onclick = binGame; if (tries <= 7) mark('bin'); return;
        }
        if (x < secret) lo = Math.max(lo, x + 1); else hi = Math.min(hi, x - 1);
        $('#br', b).textContent = `Аралық: [${lo}; ${hi}] · ұсыныс: ${Math.floor((lo + hi) / 2)}`;
        $('#bm', b).innerHTML = `<p>${tries}-әрекет: ${x} – ${x < secret ? 'ойлаған сан <b>үлкенірек</b> ⬆' : 'ойлаған сан <b>кішірек</b> ⬇'}</p>`;
        $('#bg', b).value = ''; $('#bg', b).focus();
      };
      $('#bt', b).onclick = go; $('#bg', b).onkeydown = e => { if (e.key === 'Enter') go(); };
    }
    binGame();

    // BFS
    const g = block(host, '3. Графта ені бойынша іздеу (BFS)', 'А төбесінен бастап BFS реттілігімен төбелерді басыңыз. Көршілер алфавит ретімен қарастырылады, кезек (FIFO) қолданылады.');
    const N = { 'А': [140, 40], 'Б': [60, 120], 'В': [220, 120], 'Г': [20, 210], 'Д': [110, 210], 'Е': [190, 210], 'Ж': [270, 210] };
    const E = [['А', 'Б'], ['А', 'В'], ['Б', 'Г'], ['Б', 'Д'], ['В', 'Е'], ['В', 'Ж'], ['Д', 'Е']];
    const adj = {}; Object.keys(N).forEach(k => adj[k] = []); E.forEach(([a, c]) => { adj[a].push(c); adj[c].push(a); });
    Object.values(adj).forEach(l => l.sort((x, y) => x.localeCompare(y, 'kk')));
    const order = []; { const q = ['А'], vis = new Set(['А']); while (q.length) { const x = q.shift(); order.push(x); adj[x].forEach(y => { if (!vis.has(y)) { vis.add(y); q.push(y); } }); } }
    let pos = 0;
    function drawGraph(msg) {
      g.innerHTML = `<svg class="graph" viewBox="0 0 300 250" style="width:100%;max-width:460px;background:var(--bg2);border-radius:12px">
        ${E.map(([a, c]) => `<line x1="${N[a][0]}" y1="${N[a][1]}" x2="${N[c][0]}" y2="${N[c][1]}" stroke="#5a656c" stroke-width="2"/>`).join('')}
        ${Object.keys(N).map(k => { const idx = order.indexOf(k), vis = idx < pos;
          return `<g data-n="${k}"><circle cx="${N[k][0]}" cy="${N[k][1]}" r="18" fill="${vis ? '#3ecf8e' : '#2a2f33'}" stroke="#7ed957" stroke-width="2"/>
          <text x="${N[k][0]}" y="${N[k][1] + 5}" text-anchor="middle" fill="${vis ? '#0d1f05' : '#eceff1'}" font-weight="700" pointer-events="none">${k}</text>
          ${vis ? `<text x="${N[k][0] + 20}" y="${N[k][1] - 14}" fill="#f3bd3a" font-size="11" pointer-events="none">${idx + 1}</text>` : ''}</g>`; }).join('')}</svg>
        <p>Реттілік: <b>${order.slice(0, pos).join(' → ') || '—'}</b></p><p id="gm">${msg || ''}</p><button class="btn small" id="gr">Қайтадан</button>`;
      $$('[data-n]', g).forEach(n => n.onclick = () => {
        const k = n.dataset.n;
        if (order.indexOf(k) < pos) return;
        if (k === order[pos]) { pos++; drawGraph(pos === order.length ? '<span style="color:var(--ok)">✅ BFS реттілігі дұрыс!</span>' : ''); if (pos === order.length) mark('bfs'); }
        else drawGraph('<span style="color:var(--bad)">❌ ' + k + ' әлі ерте. Кезектің басындағы төбенің көршілерін алфавит ретімен қосыңыз.</span>');
      });
      $('#gr', g).onclick = () => { pos = 0; drawGraph(); };
    }
    drawGraph();
  };

  /* ========== ОН 6.7 ========== */
  T['6.7'] = (host, done) => {
    const mark = parts(host, 3, done);
    // Құпиясөз
    const p = block(host, '1. Құпиясөз беріктігін тексеру', 'Мысал құпиясөз ойлап табыңыз (нақты құпиясөзіңізді жазбаңыз!). Мақсат – «Өте күшті» деңгейге жету. Ешнәрсе сақталмайды.');
    p.innerHTML = `<input class="inp" id="pw" type="text" autocomplete="off" placeholder="Мысалы: Ала-Тау_2026!Kok" style="max-width:420px">
      <div class="meter"><i id="pm" style="width:0"></i></div><div id="pi"></div>`;
    $('#pw', p).oninput = e => {
      const s = e.target.value;
      const sets = [[/[a-z]/, 26], [/[A-Z]/, 26], [/[0-9]/, 10], [/[^A-Za-z0-9А-Яа-яӘәҒғҚқҢңӨөҰұҮүҺһІіЁё]/, 33], [/[А-Яа-яӘәҒғҚқҢңӨөҰұҮүҺһІіЁё]/, 84]];
      let pool = 0; sets.forEach(([r, n]) => { if (r.test(s)) pool += n; });
      let bits = s.length * Math.log2(pool || 1);
      const common = /^(123456|password|qwerty|111111|admin|йцукен)/i.test(s) || /(.)\1{3,}/.test(s);
      if (common) bits = Math.min(bits, 15);
      const secs = Math.pow(2, bits) / 1e10;
      const t = secs < 1 ? 'бірден' : secs < 3600 ? Math.round(secs / 60) + ' минут' : secs < 86400 * 365 ? Math.round(secs / 86400) + ' күн' : secs < 1e12 ? Math.round(secs / 31536000).toLocaleString('ru') + ' жыл' : 'миллиардтаған жыл';
      const lvl = bits < 28 ? ['Өте әлсіз', '#ff6b6b'] : bits < 45 ? ['Әлсіз', '#ff9f43'] : bits < 65 ? ['Орташа', '#f5b301'] : bits < 85 ? ['Күшті', '#5aa9ff'] : ['Өте күшті', '#3ecf8e'];
      $('#pm', p).style.width = Math.min(100, bits) + '%'; $('#pm', p).style.background = lvl[1];
      const crit = [[s.length >= 12, 'Ұзындығы кемінде 12 таңба'], [/[a-zа-яәғқңөұүһі]/.test(s) && /[A-ZА-ЯӘҒҚҢӨҰҮҺІ]/.test(s), 'Бас және кіші әріптер'],
        [/\d/.test(s), 'Сандар'], [/[^\wА-Яа-яӘәҒғҚқҢңӨөҰұҮүҺһІі]/.test(s), 'Арнайы таңбалар (! # _ - …)'], [!common, 'Қарапайым үлгі емес']];
      $('#pi', p).innerHTML = `<p><b style="color:${lvl[1]}">${lvl[0]}</b> · ≈${Math.round(bits)} бит · Бұзу уақыты (10 млрд/с): <b>${s ? t : '—'}</b></p>` +
        crit.map(c => `<div>${c[0] ? '✅' : '⬜'} ${c[1]}</div>`).join('');
      if (lvl[0] === 'Өте күшті' && crit.every(c => c[0])) mark('pw');
    };
    // Цезарь шифры
    const c = block(host, '2. Цезарь шифры', 'Қазақ әліпбиіндегі Цезарь шифры. Төмендегі шифрланған хабарды кілтті (ығысуды) табу арқылы ашыңыз.');
    const AB = 'АӘБВГҒДЕЁЖЗИЙКҚЛМНҢОӨПРСТУҰҮФХҺЦЧШЩЪЫІЬЭЮЯ';
    const caesar = (s, k) => s.toUpperCase().split('').map(ch => { const i = AB.indexOf(ch); return i < 0 ? ch : AB[(i + k + AB.length * 10) % AB.length]; }).join('');
    const msgs = ['ҚҰПИЯСӨЗДІ ЕШКІМГЕ АЙТПА', 'ДЕРЕКТЕРДІ ҚОРҒА', 'СМС КОДТЫ ЕШКІМГЕ БЕРМЕ', 'ЕКІ ФАКТОРЛЫ ҚОРҒАНЫС'];
    const plain = msgs[rnd(0, msgs.length - 1)], key = rnd(2, 7), enc = caesar(plain, key);
    c.innerHTML = `<p>Шифрланған хабар: <b style="font-size:20px;letter-spacing:1px">${esc(enc)}</b></p>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span>Ығысу кілті:</span><input type="range" id="ck" min="0" max="${AB.length - 1}" value="0" style="width:260px"><b id="cv">0</b></div>
      <p>Ашылған мәтін: <b id="cd" style="font-size:20px"></b></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><input class="inp" id="ca" placeholder="Ашылған хабарды жазыңыз" style="max-width:380px"><button class="btn primary" id="cc">Тексеру</button></div><p id="cm"></p>
      <div class="hint">Өз хабарыңызды шифрлау: <input class="inp" id="co" placeholder="Мәтін" style="max-width:260px;display:inline-block;padding:6px 10px"> → <b id="ce"></b> (кілт = жоғарыдағы ығысу)</div>`;
    const upd = () => { const k = +$('#ck', c).value; $('#cv', c).textContent = k; $('#cd', c).textContent = caesar(enc, -k); $('#ce', c).textContent = caesar($('#co', c).value, k); };
    $('#ck', c).oninput = upd; $('#co', c).oninput = upd; upd();
    $('#cc', c).onclick = () => {
      const ok = $('#ca', c).value.trim().toUpperCase().replace(/\s+/g, ' ') === plain;
      $('#cm', c).innerHTML = ok ? `<span style="color:var(--ok)">✅ Дұрыс! Кілт = ${key}</span>` : '<span style="color:var(--bad)">❌ Әлі дұрыс емес. Сырғытпаны жылжытып көріңіз.</span>';
      if (ok) mark('caesar');
    };
    // Фишинг
    trueFalse(block(host, '3. Фишингті анықта', 'Әр хабарламаны бағалаңыз. Кемінде 7 дұрыс жауап қажет.'), [
      { s: '«Kaspi: картаңыз бұғатталды! Ашу үшін kaspi-bank-secure.top сайтына кіріп, карта деректерін енгізіңіз»', v: true, why: 'Жалған домен, асықтыру, карта деректерін сұрау' },
      { s: '«Құттықтаймыз! Сіз iPhone 16 ұттыңыз. Жеткізу үшін 2000 ₸ төлеңіз»', v: true, why: 'Ұтыс + алдын ала төлем – алаяқтық белгісі' },
      { s: 'Колледж сайтындағы сабақ кестесі өзгергені туралы хабарландыру (ресми сайтта)', v: false, why: 'Ресми көз, ешқандай дерек сұралмайды' },
      { s: 'Белгісіз нөмірден: «Мама, телефоным сынды, осы нөмірге 30 000 ₸ аудар»', v: true, why: 'Әлеуметтік инженерия – туысын тікелей қоңырау шалып тексеріңіз' },
      { s: 'egov.kz: «Сіздің өтінішіңіз қаралды, нәтижесін жеке кабинеттен көріңіз»', v: false, why: 'Сілтемесіз, ресми кабинетке өзіңіз кіресіз' },
      { s: '«Банк қызметкерімін, SMS-та келген кодты айтыңыз, шотыңызды қорғаймыз»', v: true, why: 'Банк ешқашан SMS-код сұрамайды' },
      { s: 'Google: «Жаңа құрылғыдан кіру. Бұл сіз бе?» – хабар Gmail қосымшасының өзінде', v: false, why: 'Қосымша ішіндегі ресми хабарлама' },
      { s: 'Email: «Instagram аккаунтыңыз жойылады! 24 сағат ішінде instagrarn-help.com сайтында растаңыз»', v: true, why: '«rn» = «m» – домендегі алдау, қорқыту' }
    ], ['Фишинг', 'Қауіпсіз'], 7, () => mark('phish'));
  };

  function mount(id, host, onDone) {
    host.innerHTML = '';
    if (T[id]) T[id](host, onDone); else host.innerHTML = '<p class="muted">Тренажер дайындалуда.</p>';
  }
  return { mount };
})();
