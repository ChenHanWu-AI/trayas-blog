"""First supervised Echo Gate baseline. Data and weights stay outside the repository."""
from pathlib import Path
import argparse
import hashlib
import json
import math
import random
import time
import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer, get_linear_schedule_with_warmup

WEIGHTS = {
    'lite': ('model.safetensors', '354763b9b1357bc9c44f62c6be2276321081ed2567773608c0d0785b61d5a026'),
    'pro': ('pytorch_model.bin', 'db0506d985574b80c33eec1cf13bd4c130585568753175871095ca13dbad9e23'),
}


def read(path):
    return [json.loads(line) for line in path.read_text(encoding='utf-8-sig').splitlines()]


def metrics(y, pred):
    tp, fp, fn, tn = (sum(a == i and b == j for a, b in zip(y, pred))
                      for i, j in [(1, 1), (0, 1), (1, 0), (0, 0)])
    return dict(tp=tp, fp=fp, fn=fn, tn=tn, recall=tp/(tp+fn), fpr=fp/(fp+tn),
                macro_f1=tp/(2*tp+fp+fn)+tn/(2*tn+fp+fn))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('root', type=Path)
    parser.add_argument('variant', choices=WEIGHTS)
    parser.add_argument('--batch', type=int, default=8, choices=[2, 4, 8, 16, 32])
    parser.add_argument('--epochs', type=int, default=3)
    parser.add_argument('--cpu', action='store_true')
    args = parser.parse_args()
    base = args.root / args.variant
    output = args.root / (args.variant + '-trained')
    name, sha = WEIGHTS[args.variant]
    with (base/name).open('rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != sha:
            raise ValueError('Unexpected model digest')
    cuda = not args.cpu
    device = 'cuda' if cuda else 'cpu'
    torch.set_num_threads(6)
    torch.manual_seed(42)
    rng = random.Random(42)
    print(device, torch.cuda.get_device_name() if cuda else 'CPU', args)
    tok = AutoTokenizer.from_pretrained(base, local_files_only=True)
    labels = {'IGNORE': 0, 'RESPOND': 1}
    net = AutoModelForSequenceClassification.from_pretrained(
        base, local_files_only=True, label2id=labels, id2label={v:k for k,v in labels.items()}
    ).to(device)

    def encode(rows):
        inputs = tok([x['text'] for x in rows], padding=True, truncation=True,
                     max_length=64, return_tensors='pt')
        targets = [int(x['label'] in ('RESPOND', 'A', 'E')) for x in rows]
        return inputs, targets

    x, y = encode(read(args.root/'data/train.jsonl'))
    valid = encode(read(args.root/'data/validation.jsonl'))

    @torch.no_grad()
    def evaluate(data):
        net.eval()
        features, targets = data
        pred = []
        for i in range(0, len(targets), 32):
            batch = {k:v[i:i+32].to(device) for k,v in features.items()}
            pred.extend(net(**batch).logits.argmax(1).tolist())
        return metrics(targets, pred)

    opt = torch.optim.AdamW(net.parameters(), lr=2e-5, weight_decay=.01, foreach=False)
    steps = args.epochs * math.ceil(len(y)/32)
    sched = get_linear_schedule_with_warmup(opt, int(steps*.1), steps)
    scaler = torch.amp.GradScaler('cuda', enabled=cuda)
    best, history = -1, []
    output.mkdir(exist_ok=False)
    for epoch in range(args.epochs):
        indices = list(range(len(y)))
        rng.shuffle(indices)
        net.train()
        start = time.monotonic()
        for i in range(0, len(y), 32):
            block = indices[i:i+32]
            opt.zero_grad(set_to_none=True)
            for j in range(0, len(block), args.batch):
                ids = block[j:j+args.batch]
                n = int(x['attention_mask'][ids].sum(1).max())
                batch = {k:v[ids,:n].to(device) for k,v in x.items()}
                target = torch.tensor([y[k] for k in ids], device=device)
                with torch.autocast(device_type=device, enabled=cuda):
                    loss = net(**batch, labels=target).loss * len(ids)/len(block)
                scaler.scale(loss).backward()
            scaler.unscale_(opt)
            torch.nn.utils.clip_grad_norm_(net.parameters(), 1.)
            prev = scaler.get_scale()
            scaler.step(opt)
            scaler.update()
            if scaler.get_scale() >= prev:
                sched.step()
            if i % 1600 == 0:
                print(epoch+1, i, round(time.monotonic()-start, 1), float(loss))
        report = evaluate(valid)
        print('validation', epoch+1, report, round(time.monotonic()-start, 1))
        history.append(report)
        if report['macro_f1'] > best:
            best = report['macro_f1']
            net.save_pretrained(output)
            tok.save_pretrained(output)
    del net, opt, sched
    net = AutoModelForSequenceClassification.from_pretrained(output, local_files_only=True).to(device)
    dev = Path(__file__).resolve().parents[1]/'docs/echo/routing/questions.jsonl'
    results = dict(validation=history, development=evaluate(encode(read(dev))))
    print(results)
    (output/'metrics.json').write_text(json.dumps(results, indent=2), encoding='utf8')


if __name__ == '__main__':
    main()
