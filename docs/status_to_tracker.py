"""Turn docs/STATUS.md into tracker documents (one JSON file per document).

STATUS.md is the source of truth; the tracker page mirrors it. Usage:
    python3 docs/status_to_tracker.py <out_dir>
Prints the batch write list (collection, doc_id, file_path) as JSON.
"""
import json, re, sys, pathlib

src = pathlib.Path(__file__).with_name('STATUS.md').read_text(encoding='utf-8')
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)

def section(title):
    m = re.search(rf'^## {re.escape(title)}\n(.*?)(?=^## |\Z)', src, re.S | re.M)
    return m.group(1) if m else ''

def table(text):
    rows = [l for l in text.splitlines() if l.startswith('|')]
    cells = [[c.strip() for c in r.strip('|').split('|')] for r in rows]
    return [c for c in cells[2:]]  # skip header + separator

def plain(s):
    return re.sub(r'`([^`]*)`', r'\1', re.sub(r'\*\*([^*]*)\*\*', r'\1', s))

def field(label):
    m = re.search(rf'^\*\*{re.escape(label)}:\*\* (.*)$', src, re.M)
    return plain(m.group(1)) if m else ''

writes = []
def put(coll, doc_id, data):
    p = out / f'{coll}-{doc_id}.json'
    p.write_text(json.dumps(data, ensure_ascii=False), encoding='utf-8')
    writes.append({'op': 'set', 'collection': coll, 'doc_id': doc_id, 'file_path': str(p)})

for i, (rid, text, built, tested, verified, ev) in enumerate(table(section('Requirements'))):
    put('requirements', rid, {'order': i, 'text': plain(text), 'built': built, 'tested': tested, 'verified': verified, 'evidence': plain(ev)})

for num, title, v1, own, prod, notes in table(section('Phase 0 checks')):
    put('checks', f'c{int(num):02d}', {'num': int(num), 'title': title, 'scope': 'v1' if v1 == 'yes' else 'future', 'own': own, 'prod': prod if prod != '—' else 'n/a', 'notes': plain(notes)})

put('meta', 'status', {
    'phase': field('Current phase'),
    'lastUpdated': field('Last updated'),
    'nextCheckpoint': field('Next checkpoint'),
    'decisions': [{'date': d, 'text': plain(t)} for d, t in table(section('Decisions'))],
    'risks': [f'{plain(i)} ({sev}): {plain(st)}' for i, sev, st in table(section('Risks and open items'))],
    'next': [plain(re.sub(r'^\d+\.\s*', '', l)) for l in section('Next').splitlines() if re.match(r'^\d+\.', l)],
})
print(json.dumps(writes))
