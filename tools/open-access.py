"""Turns the Data sheet of the open access workbook (12-2026_dashboard.xlsx) into the files of Market Monitoring, Open Access.

    python tools/open-access.py path/to/workbook.xlsx

Writes src/data/open-access.json (names, places and dates) and public/open-access/<date>.json (the runs of one day).
Close the workbook in Excel first. Needs only the standard library.
"""
import datetime, html, json, re, sys, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CELL = re.compile(r'<c r="([A-Z]+)\d+"([^>]*?)>(?:<f[^>]*?(?:/>|>[^<]*</f>))?<v>([^<]*)</v></c>')
FIXED = 14  # columns before the 96 blocks: Date to MU


def column(letters):
    n = 0
    for ch in letters:
        n = n * 26 + ord(ch) - 64
    return n - 1


def read(path):
    """Each row of the Data sheet: its first 14 values, and MW by block."""
    z = zipfile.ZipFile(path)
    book, rels = z.read('xl/workbook.xml').decode(), z.read('xl/_rels/workbook.xml.rels').decode()
    rid = re.search(r'<sheet name="Data"[^>]*r:id="([^"]+)"', book)[1]
    rel = next(r for r in re.findall(r'<Relationship [^>]*>', rels) if f'Id="{rid}"' in r)
    strings = [html.unescape(''.join(re.findall(r'<t[^>]*>([^<]*)</t>', s))) for s in re.findall(r'<si>(.*?)</si>', z.read('xl/sharedStrings.xml').decode(), re.S)]
    with z.open('xl/' + re.search(r'Target="([^"]+)"', rel)[1]) as f:
        rest, first = b'', True
        while chunk := f.read(1 << 23):
            *rows, rest = (rest + chunk).split(b'</row>')
            for row in rows:
                if first:
                    first = False
                    continue
                values, mw = [None] * FIXED, {}
                for c, a, v in CELL.findall(row.decode()):
                    i = column(c)
                    if i < FIXED:
                        values[i] = strings[int(v)] if 't="s"' in a else v
                    elif i < FIXED + 96:
                        mw[i - FIXED] = float(v)
                yield values, mw


class Names(dict):
    def __missing__(self, key):
        self[key] = len(self)
        return self[key]


def main(path):
    sellers, buyers, traders, markets, days = Names(), Names(), Names(), Names(), {}
    for (date, seller, buyer, segment, trader, market, _, _, _, s_region, s_state, b_region, b_state, mu), mw in read(path):
        if s_region == b_region == 'Exchange' or not mw:
            continue  # placeholders that keep the buttons of the workbook in place
        at = sorted(mw)
        assert at[-1] - at[0] + 1 == len(at), 'a run has a gap'
        assert abs(sum(mw.values()) / 4000 - float(mu)) < 1e-5, 'MU is not the sum of the blocks'
        iso = (datetime.date(1899, 12, 30) + datetime.timedelta(int(float(date)))).isoformat()
        d = days.setdefault(iso, {k: [] for k in 'sbtmflvn'})
        for k, v in zip('sbtmfl', (sellers[seller, s_region, s_state], buyers[buyer, b_region, b_state], traders[trader], markets[segment, market], at[0], len(at))):
            d[k].append(v)
        last = None
        for i in at:  # MW, and for how many blocks it stays the same
            v = round(mw[i], 4)
            v = int(v) if v == int(v) else v
            if v == last:
                d['n'][-1] += 1
            else:
                d['v'].append(v)
                d['n'].append(1)
            last = v
    out = ROOT / 'public' / 'open-access'
    out.mkdir(parents=True, exist_ok=True)
    dump = lambda o: json.dumps(o, separators=(',', ':'), ensure_ascii=False)
    for iso, d in days.items():
        (out / f'{iso}.json').write_text(dump(d), encoding='utf-8')
    index = {'dates': [[iso, len(days[iso]['s'])] for iso in sorted(days)], 'sellers': list(sellers), 'buyers': list(buyers), 'traders': list(traders), 'markets': list(markets)}
    (ROOT / 'src' / 'data' / 'open-access.json').write_text(dump(index), encoding='utf-8')
    print(len(days), 'days,', sum(n for _, n in index['dates']), 'runs,', len(sellers), 'sellers,', len(buyers), 'buyers')


main(sys.argv[1])
