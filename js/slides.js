/* Тақырып мазмұнынан интерактивті презентация (слайдтар) құру. */
window.Slides = (function () {
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const firstSentences = (t, max) => {
    if (t.length <= max) return t;
    const parts = t.split(/(?<=[.!?])\s+(?=[А-ЯӘҒҚҢӨҰҮҺІЁA-Z«"])/);
    let r = '';
    for (const p of parts) { if ((r + ' ' + p).length > max) break; r += (r ? ' ' : '') + p; }
    return (r || t.slice(0, max - 1) + '…').trim();
  };

  function build(topic, sec, si) {
    const slides = [];
    slides.push(`<div class="bigtitle"><div class="kicker">Бөлім ${si + 1} · ОН ${esc(sec.id)} · Тақырып ${esc(topic.id)}</div>
      <h2>${esc(topic.title)}</h2><div class="body" style="opacity:.85">${esc(topic.type)}</div></div><div class="deco"></div>`);
    slides.push(`<div class="kicker">Сабақ жоспары</div><h2>Бүгін не үйренеміз?</h2>
      <div class="body"><ul>${topic.plan.map(p => '<li>' + esc(p) + '</li>').join('')}</ul>
      <p style="margin-top:1em;opacity:.8"><b style="color:#7ed957">Бағалау критерийі:</b> ${esc(firstSentences(topic.crit, 260))}</p></div>`);

    // блоктарды тақырыпшалар бойынша топтау
    const groups = [];
    let g = { h: 'Кіріспе', items: [] };
    topic.blocks.forEach(b => {
      if (b.t === 'h') { if (g.items.length) groups.push(g); g = { h: b.x, items: [] }; }
      else g.items.push(b);
    });
    if (g.items.length) groups.push(g);

    groups.forEach(gr => {
      let body = '', budget = 620, li = [];
      const flushLi = () => { if (li.length) { body += '<ul>' + li.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>'; li = []; } };
      const push = (html, cost) => { body += html; budget -= cost; };
      const extra = [];
      gr.items.forEach(b => {
        if (b.t === 'li') { if (budget > 0 && li.length < 6) { const x = firstSentences(b.x, 150); li.push(x); budget -= x.length; } return; }
        flushLi();
        if (b.t === 'p') { if (budget > 80) { const x = firstSentences(b.x, Math.min(budget, 330)); push('<p>' + esc(x) + '</p>', x.length); } }
        else if (b.t === 'table') extra.push({ k: 'table', b });
        else if (b.t === 'ex' || b.t === 'warn' || b.t === 'code') extra.push({ k: b.t, b });
      });
      flushLi();
      if (body) slides.push(`<div class="kicker">${esc(topic.id)}</div><h2>${esc(gr.h)}</h2><div class="body">${body}</div>`);
      extra.forEach(e => {
        if (e.k === 'table') {
          const rows = e.b.rows.slice(0, 8);
          slides.push(`<div class="kicker">${esc(gr.h)}</div><h2>Кесте</h2><div class="body"><table><tr>${rows[0].map(c => '<th>' + esc(c) + '</th>').join('')}</tr>
            ${rows.slice(1).map(r => '<tr>' + r.map(c => '<td>' + esc(firstSentences(c, 110)) + '</td>').join('') + '</tr>').join('')}</table></div>`);
        } else if (e.k === 'code') {
          slides.push(`<div class="kicker">${esc(gr.h)}</div><h2>Код мысалы</h2><div class="body"><pre style="background:#0e1011;padding:.8em;border-radius:10px;overflow:hidden;font-size:.8em">${esc(e.b.x.split('\n').slice(0, 14).join('\n'))}</pre></div>`);
        } else {
          const l = e.b.lines.slice();
          const title = l.length > 1 && l[0].length < 40 ? l.shift() : (e.k === 'warn' ? 'Назар аударыңыз!' : 'Мысал');
          slides.push(`<div class="kicker">${esc(gr.h)}</div><h2>${e.k === 'warn' ? '⚠️ ' : '💡 '}${esc(title)}</h2>
            <div class="body"><div class="exbox" ${e.k === 'warn' ? 'style="background:rgba(245,179,1,.12);border-color:#f5b301"' : ''}>${l.slice(0, 9).map(x => '<div>' + esc(firstSentences(x, 200)) + '</div>').join('')}</div></div>`);
        }
      });
    });
    if (topic.self.length) slides.push(`<div class="kicker">Өзін-өзі тексеру</div><h2>Сұрақтар</h2><div class="body"><ol>${topic.self.map(x => '<li>' + esc(x) + '</li>').join('')}</ol></div>`);
    slides.push(`<div class="bigtitle"><div class="kicker">Рефлексия «3-2-1»</div><h2>Сабақты қорытындылайық</h2>
      <div class="body"><ul><li><b>3</b> – жаңа білген нәрсе</li><li><b>2</b> – қызықты болған факт</li><li><b>1</b> – әлі түсініксіз сұрақ</li></ul></div></div><div class="deco"></div>`);
    return slides;
  }

  function mount(host, topic, sec, si, onDone) {
    const slides = build(topic, sec, si);
    host.innerHTML = `<div class="slides"><div class="slide-stage" tabindex="0">${slides.map((s, i) => `<div class="slide">${s}<div class="num">${i + 1} / ${slides.length}</div></div>`).join('')}</div>
      <div class="slide-ctrl"><button class="btn" data-a="prev">← Артқа</button><span class="muted" id="sNum"></span>
      <div style="display:flex;gap:8px"><button class="btn" data-a="fs">⛶ Толық экран</button><button class="btn primary" data-a="next">Алға →</button></div></div></div>`;
    const stage = host.querySelector('.slide-stage');
    const els = host.querySelectorAll('.slide');
    let i = 0;
    function go(n) {
      i = Math.max(0, Math.min(slides.length - 1, n));
      els.forEach((e, k) => e.classList.toggle('on', k === i));
      host.querySelector('#sNum').textContent = 'Слайд ' + (i + 1) + ' / ' + slides.length;
      if (i === slides.length - 1 && onDone) onDone();
    }
    host.querySelector('[data-a=prev]').onclick = () => go(i - 1);
    host.querySelector('[data-a=next]').onclick = () => go(i + 1);
    host.querySelector('[data-a=fs]').onclick = () => { if (stage.requestFullscreen) stage.requestFullscreen(); };
    stage.addEventListener('click', e => { const r = stage.getBoundingClientRect(); go(e.clientX - r.left > r.width / 3 ? i + 1 : i - 1); });
    const key = e => {
      if (!document.body.contains(stage)) { document.removeEventListener('keydown', key); return; }
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') go(i + 1);
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(i - 1);
      else if (e.key === 'f' || e.key === 'F' || e.key === 'а') { if (stage.requestFullscreen) stage.requestFullscreen(); }
    };
    document.addEventListener('keydown', key);
    go(0);
  }
  return { mount, build };
})();
