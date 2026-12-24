#!/usr/bin/env python3
"""يولّد site/vendor/mt/terms-ar.tsv.gz (مصطلح إنجليزي ← عربي) من قاعدة arabterm (CC BY 4.0 بحسب ناشرها):
المعجم الطبي الموحد (منظمة الصحة العالمية) ثم معاجم التشريح العياني والطب الباطني والقاموس الطبي المهني لما ينقصه.
الاستعمال: python3 -I scripts/gen-medical-terms.py arabterm.db wordlist-english/   (الأخيرة: مجلد حزمة npm wordlist-english)"""
import sqlite3, json, re, gzip, sys, pathlib
db, words = sys.argv[1], pathlib.Path(sys.argv[2])
common = set()
for lv in ('10', '20', '35'):
    for lang in ('english', 'american'):
        p = words / f'{lang}-words-{lv}.json'
        if p.exists(): common.update(w.lower() for w in json.loads(p.read_text()))
MARKS = re.compile('[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]')
def clean(a):
    a = MARKS.sub('', a or '')
    a = re.sub(r'\[[^\]]*\]', '', a); a = re.sub(r'\(ال\.{2,}\)', '', a)
    if len(a) > 36: a = re.sub(r'\([^)]*\)', '', a)          # الشرح الطويل بين قوسين يُحذف
    a = re.split(r'\s[.؛]|[؛]|\s/\s', a)[0]
    a = re.sub(r'([\u0600-\u06ff])([A-Za-z])', r'\1 \2', a).replace('( ', '(').replace(' )', ')')
    return re.sub(r'\s+', ' ', a).strip(' .،,:-')
out, single = {}, set()
c = sqlite3.connect(db)
for name in ('unified_medical_dictionary', 'at_gross_anatomy', 'internal_medicine', 'medical_hcla_1'):   # الأول أولاً؛ الباقي لما ينقصه
    q = 'select t.english,t.arabic from term t join dictionary d on d.id=t.dictionary_id where d.name_tech=? order by t.id'
    rows = c.execute(q, (name,)).fetchall()
    for en, ar, extra in [(e, a, False) for e, a in rows] + [(e, a, True) for e, a in rows if '(' in (e or '')]:   # «liver (hepar)» ← liver، بعد المداخل الصريحة
        if extra: en = re.sub(r'\([^)]*\)', ' ', en)
        k = re.sub(r'\s+', ' ', (en or '').strip().lower().replace('’', "'"))
        a = clean(ar)
        if not a or len(a) > 70 or len(k) < 3 or k.count(' ') > 4 or not re.fullmatch(r"[a-z][a-z0-9' -]*", k): continue
        if k not in out: out[k] = a
lines = [k + '\t' + v + ('\tc' if ' ' not in k and k in common else '') for k, v in sorted(out.items())]   # c: كلمة شائعة لا تُسرد داخل الجملة
dest = pathlib.Path(__file__).resolve().parent.parent / 'site/vendor/mt/terms-ar.tsv.gz'
dest.write_bytes(gzip.compress(('\n'.join(lines) + '\n').encode(), 9, mtime=0))
print(len(lines), 'terms,', dest.stat().st_size, 'bytes')
