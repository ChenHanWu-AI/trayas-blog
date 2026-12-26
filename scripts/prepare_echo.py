"""Prepare repeatable, grouped Echo Gate train and validation files."""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import random

from dedup_echo import clean, normalize


def groups(rows):
    # Keep connected components of similar normalized character bigrams together.
    parents = list(range(len(rows)))
    index = defaultdict(list)
    lengths = []

    def root(i):
        while parents[i] != i:
            parents[i] = parents[parents[i]]
            i = parents[i]
        return i

    for i, row in enumerate(rows):
        text = normalize(row['text'])
        grams = set(zip(text, text[1:]))
        lengths.append(len(grams))
        common = Counter(j for g in grams for j in index[g])
        for j, n in common.items():
            if 10 * n >= 4 * (len(grams) + lengths[j]):
                parents[root(j)] = root(i)
        for g in grams:
            index[g].append(i)
    result = defaultdict(list)
    for i, row in enumerate(rows):
        result[root(i)].append(row)
    return list(result.values())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('out', type=Path)
    parser.add_argument('--seed', default=42, type=int)
    args = parser.parse_args()
    summary = clean(args.source, args.out)
    rows = [json.loads(s) for s in (args.out / 'clean.jsonl').read_text(encoding='utf8').splitlines()]
    chunks = groups(rows)
    counts = Counter(x['label'] for x in rows)
    if min(counts[k] for k in ('RESPOND', 'IGNORE')) < 10:
        raise ValueError('Need at least ten samples in each class')
    rng = random.Random(args.seed)
    rng.shuffle(chunks)
    remain = Counter({k: round(n / 10) for k, n in counts.items()})
    train, val = [], []
    for chunk in chunks:
        size = Counter(x['label'] for x in chunk)
        if size <= remain:
            val.extend(chunk)
            remain.subtract(size)
        else:
            train.extend(chunk)
    if any(remain.values()):
        raise ValueError('Cannot satisfy split without breaking groups')
    for name, split in [('train', train), ('validation', val)]:
        rng.shuffle(split)
        summary[name] = dict(Counter(x['label'] for x in split))
        with (args.out / (name + '.jsonl')).open('x', encoding='utf8') as out:
            for row in split:
                print(json.dumps(row, ensure_ascii=False), file=out)
    summary.update(seed=args.seed, groups=len(chunks), largest=max(map(len, chunks)),
                   sha256=hashlib.sha256(args.source.read_bytes()).hexdigest())
    (args.out / 'split.json').write_text(json.dumps(summary, indent=2), encoding='utf8')
    print(summary)


if __name__ == '__main__':
    main()
