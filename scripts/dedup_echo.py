"""Deduplicate Echo Gate JSONL. Run with Python 3.9+ and a source file path."""
import argparse
import json
import re
from collections import Counter, defaultdict
from pathlib import Path


def normalize(text):
    return re.sub(r'[\W_]+', '', text.lower())


def clean(source, output):
    raw = source.read_bytes()
    encoding = 'utf-8-sig'
    try:
        data = raw.decode(encoding)
    except UnicodeDecodeError:
        encoding = 'gb18030'
        data = raw.decode(encoding)

    groups = defaultdict(list)
    rejected = []
    for n, line in enumerate(data.splitlines(), 1):
        try:
            obj = json.loads(line)
            text = obj['text']
            label = obj['label']
            if not isinstance(text, str) or label not in ('IGNORE', 'RESPOND'):
                raise ValueError
            key = normalize(text)
            if not key:
                raise ValueError
        except (ValueError, KeyError, TypeError):
            rejected.append({'line': n, 'reason': 'invalid JSON, text or label'})
            continue
        groups[key].append({'line': n, 'text': text, 'label': label})

    kept, duplicates, conflicts = [], [], []
    for records in groups.values():
        first = records[0]
        if len({r['label'] for r in records}) > 1:
            conflicts.extend(records)
            continue
        kept.append({'text': first['text'], 'label': first['label']})
        for r in records[1:]:
            duplicates.append(dict(r, kept_line=first['line'], kept_text=first['text'],
                                   kind='exact' if r['text'] == first['text'] else 'normalized'))

    summary = {'encoding': encoding, 'total': len(data.splitlines()), 'kept': len(kept),
               'labels': dict(Counter(r['label'] for r in kept)),
               'duplicates': len(duplicates), 'conflict_rows': len(conflicts),
               'invalid': len(rejected)}
    output.mkdir(parents=True, exist_ok=False)
    for name, rows in [('clean', kept), ('duplicates', duplicates),
                       ('conflicts', conflicts), ('invalid', rejected)]:
        with (output / (name + '.jsonl')).open('x', encoding='utf-8', newline='\n') as f:
            for row in rows:
                print(json.dumps(row, ensure_ascii=False), file=f)
    (output / 'summary.json').write_text(json.dumps(summary, indent=2), encoding='utf-8')
    return summary


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--out', type=Path, help='New output directory')
    args = parser.parse_args()
    target = args.out or args.source.with_name(args.source.stem + '-dedup')
    try:
        print(json.dumps(clean(args.source, target), indent=2))
    except FileExistsError:
        parser.error('Output exists. Choose a new directory with --out.')
