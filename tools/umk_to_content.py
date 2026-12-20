import docx, sys, re, json
from docx.oxml.ns import qn
from docx.table import Table
from docx.text.paragraph import Paragraph

src, out = sys.argv[1], sys.argv[2]
d = docx.Document(src)
rels = d.part.rels

def para_info(el):
    p = Paragraph(el, d)
    style = p.style.name if p.style is not None else ''
    # text incl. hyperlinks, collect links
    text = ''
    links = []
    for ch in el.iterchildren():
        if ch.tag == qn('w:r'):
            text += ''.join(t.text or '' for t in ch.iter(qn('w:t')))
        elif ch.tag == qn('w:hyperlink'):
            t = ''.join(x.text or '' for x in ch.iter(qn('w:t')))
            rid = ch.get(qn('r:id'))
            url = rels[rid].target_ref if rid and rid in rels else None
            text += t
            if url: links.append((t, url))
    return style, text.strip(), links

def tbl_info(el):
    t = Table(el, d)
    shd = el.find('.//' + qn('w:shd'))
    fill = shd.get(qn('w:fill')) if shd is not None else None
    rows = []
    for r in t.rows:
        row = []
        prev = None
        for c in r.cells:
            if c._tc is prev: continue
            prev = c._tc
            row.append(c.text.strip())
        rows.append(row)
    return fill, rows, t

stream = []
for el in d.element.body.iterchildren():
    if el.tag == qn('w:p'):
        s, tx, ln = para_info(el)
        if tx: stream.append(('p', s, tx, ln))
    elif el.tag == qn('w:tbl'):
        fill, rows, t = tbl_info(el)
        stream.append(('t', fill, rows, t))

def tbl_block(fill, rows, t):
    if len(rows) == 1 and len(rows[0]) == 1:
        # single cell box; take paragraphs
        cell = t.rows[0].cells[0]
        lines = [p.text.strip() for p in cell.paragraphs if p.text.strip()]
        kind = {'EAF4EA': 'ex', 'FFF4CE': 'warn', 'F2F2F2': 'code'}.get(fill, 'ex')
        if kind == 'code':
            return {'t': 'code', 'x': '\n'.join(p.text for p in cell.paragraphs)}
        return {'t': kind, 'lines': lines}
    return {'t': 'table', 'rows': rows}

# locate markers
def find(pred, start=0):
    for i in range(start, len(stream)):
        if pred(stream[i]): return i
    return -1

isp = lambda e: e[0] == 'p'
i_theory = find(lambda e: isp(e) and e[1] == 'Heading 2' and e[2].startswith('1.1.'))
i_prac = find(lambda e: isp(e) and e[1] == 'Heading 2' and e[2].startswith('1.2.'))
i_meth = find(lambda e: isp(e) and e[1] == 'Heading 2' and e[2].startswith('1.3.'))
i_glos = find(lambda e: isp(e) and e[1] == 'Heading 2' and e[2].startswith('1.4.'))
i_blk2 = find(lambda e: isp(e) and e[1] == 'Heading 1' and e[2].startswith('II.'))
i_tests = find(lambda e: isp(e) and e[1] == 'Heading 2' and e[2].startswith('2.3.'))
i_blk3 = find(lambda e: isp(e) and e[1] == 'Heading 1' and e[2].startswith('III.'))

sections = []
cur_sec = None
cur = None
mode = None
for e in stream[i_theory + 1:i_prac]:
    if e[0] == 'p':
        _, s, tx, ln = e
        m = re.match(r'ОН (6\.\d)\. (.+)', tx)
        if s == 'Normal' and m and len(tx) < 160 and mode in ('links', None):
            cur_sec = {'id': m.group(1), 'title': m.group(2), 'topics': []}
            sections.append(cur_sec); cur = None; mode = None
            continue
        if s == 'Heading 3':
            mt = re.match(r'Тақырып (6\.\d\.\d+)\. (.+)', tx)
            cur = {'id': mt.group(1), 'title': mt.group(2), 'type': '', 'crit': '', 'plan': [],
                   'blocks': [], 'self': [], 'links': []}
            cur_sec['topics'].append(cur); mode = 'head'
            continue
        if cur is None: continue
        if tx.startswith('Сабақ түрі:'): cur['type'] = tx.split(':', 1)[1].strip(); continue
        if tx.startswith('Бағалау критерийі:'): cur['crit'] = tx.split(':', 1)[1].strip(); continue
        if tx == 'Жоспар:': mode = 'plan'; continue
        if tx == 'Оқу ақпараты': mode = 'body'; continue
        if tx.startswith('Өзін-өзі бақылауға'): mode = 'self'; continue
        if tx.startswith('Бейнесабақтар және онлайн'): mode = 'links'; continue
        if mode == 'plan':
            cur['plan'].append(re.sub(r'^\d+\.\s*', '', tx))
        elif mode == 'body':
            if s.startswith('List'):
                cur['blocks'].append({'t': 'li', 'x': tx})
            elif re.match(r'^\d+\. \S', tx) and len(tx) < 120 and not tx.endswith('.'):
                cur['blocks'].append({'t': 'h', 'x': re.sub(r'^\d+\.\s*', '', tx)})
            else:
                cur['blocks'].append({'t': 'p', 'x': tx})
        elif mode == 'self':
            cur['self'].append(re.sub(r'^\d+\.\s*', '', tx))
        elif mode == 'links':
            kind = 'video' if tx.startswith('▶') else 'res'
            label = re.sub(r'^(▶\s*Бейне:|•\s*Ресурс:)\s*', '', tx)
            url = ln[0][1] if ln else ''
            cur['links'].append({'k': kind, 't': label, 'u': url})
    else:
        if cur is None or mode != 'body':
            if cur is not None and mode in ('head','plan'):
                cur['blocks'].append(tbl_block(e[1], e[2], e[3]))
            continue
        cur['blocks'].append(tbl_block(e[1], e[2], e[3]))

topics = {t['id']: t for s in sections for t in s['topics']}

# practicum
curp = None
for e in stream[i_prac + 1:i_meth]:
    if e[0] == 'p':
        _, s, tx, ln = e
        if s == 'Heading 3':
            mt = re.match(r'(.+?№\d+)\. Тақырып (6\.\d\.\d+)\.', tx)
            curp = {'name': mt.group(1), 'blocks': []}
            topics[mt.group(2)]['prac'] = curp
            continue
        if curp is None: continue
        if s.startswith('List'): curp['blocks'].append({'t': 'li', 'x': tx})
        elif tx.endswith(':') and len(tx) < 60 or tx in ('Тапсырмалар мен сұрақтар', 'Жұмысты орындауға нұсқаулар'):
            curp['blocks'].append({'t': 'h', 'x': tx.rstrip(':')})
        else: curp['blocks'].append({'t': 'p', 'x': tx})
    else:
        if curp is not None: curp['blocks'].append(tbl_block(e[1], e[2], e[3]))

# glossary
glossary = []
for e in stream[i_glos + 1:i_blk2]:
    if e[0] == 't':
        hdr = [c.strip().lower() for c in e[2][0]]
        ti = next((k for k, c in enumerate(hdr) if 'термин' in c), 0)
        di = next((k for k, c in enumerate(hdr) if 'анықтама' in c or 'мәні' in c), len(hdr) - 1)
        for r in e[2][1:]:
            if len(r) > max(ti, di) and r[ti].strip():
                glossary.append({'term': r[ti].strip(), 'def': r[di].strip()})

# tests
tests = {}
cursec = None; q = None
keys_rows = None
j = i_tests + 1
while j < i_blk3:
    e = stream[j]
    if e[0] == 'p':
        tx = e[2]
        m = re.match(r'ОН (6\.\d)\. ', tx)
        if m and len(tx) < 80: cursec = m.group(1); tests[cursec] = []; j += 1; continue
        if tx.startswith('Тесттердің жауап'):
            # next table
            k = j + 1
            while stream[k][0] != 't': k += 1
            keys_rows = stream[k][2]; cursec = None; j = k + 1; continue
        if tx.startswith('Жиынтық бағалау'): cursec = None
        if cursec:
            mq = re.match(r'^(\d+)\. (.+)', tx)
            if mq: q = {'q': mq.group(2), 'o': []}; tests[cursec].append(q)
            elif re.match(r'^A\) ', tx):
                parts = re.split(r'\s*([A-D])\)\s', ' ' + tx)
                q['o'] = [parts[k + 1].strip() for k in range(1, len(parts), 2)]
    j += 1

print('KEYS', keys_rows[:3], file=sys.stderr)
# answer keys: try to map
letters = 'ABCD'
for row in keys_rows[1:]:
    sec = re.search(r'6\.\d', row[0])
    if not sec: continue
    sec = sec.group(0)
    ans = row[1:]
    if len(ans) == 1: ans = re.findall(r'([A-D])', ans[0])
    for idx, a in enumerate(ans):
        a = re.sub(r'^\d+\s*[-–.]\s*', '', a.strip())
        if a and a[0] in letters and idx < len(tests[sec]):
            tests[sec][idx]['a'] = letters.index(a[0])

data = {'sections': sections, 'glossary': glossary, 'tests': tests}
if out.endswith('.js'):
    with open(out, 'w', encoding='utf-8') as f:
        f.write('/* УМК «Информатика» мазмұны – tools/umk_to_content.py арқылы автоматты жасалған */\n')
        f.write('window.COURSE = ' + json.dumps(data, ensure_ascii=False).replace('</', '<\\/') + ';\n')
else:
    json.dump(data, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
for s in sections:
    print(s['id'], s['title'], len(s['topics']), 'tests', len(tests.get(s['id'], [])), file=sys.stderr)
    for t in s['topics']:
        print('  ', t['id'], len(t['blocks']), len(t['self']), len(t['links']), 'prac' in t, file=sys.stderr)
print('gloss', len(glossary), file=sys.stderr)
