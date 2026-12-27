"""Build a disposable, predictable site for tests that need specific content."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def write_article(stage, lang, column, slug, title, body, **fields):
    folder = stage / 'src/content' / ('en/blog' if lang == 'en' else 'blog') / column
    folder.mkdir(parents=True, exist_ok=True)
    meta = dict(title=title, description=title, tldr=title, date='2026-01-10',
                column=column, tags=[], draft=False)
    meta.update(fields)
    # JSON scalars and arrays are valid YAML. Keep each field on its own line.
    header = '\n'.join(f'{k}: {json.dumps(v, ensure_ascii=False)}' for k, v in meta.items())
    (folder / (slug + '.md')).write_text(f'---\n{header}\n---\n\n{body}\n', encoding='utf8')


def prepare(stage):
    def skip(directory, names):
        omitted = {'__pycache__', 'node_modules'}
        if Path(directory) == ROOT / 'src':
            omitted.add('content')
        if Path(directory) == ROOT / 'src/data':
            omitted.update(('series', 'solutions'))
        return omitted.intersection(names)

    for name in ('src', 'public', 'scripts'):
        shutil.copytree(ROOT / name, stage / name, ignore=skip)
    for name in ('package.json', 'tsconfig.json', 'astro.config.mjs'):
        shutil.copyfile(ROOT / name, stage / name)
    shutil.copyfile(ROOT / 'scripts/fixtures/setup.mjs', stage / 'site.config.mjs')
    for name in ('series', 'solutions'):
        (stage / 'src/data' / name).mkdir(exist_ok=True)

    for lang in ('zh', 'en'):
        zh = lang == 'zh'
        title = 'Harness Engineering 导论：从修改建议到补丁' if zh else 'Harness Engineering: From a Suggestion to a Patch'
        body = (ROOT / f'scripts/fixtures/reading-{lang}.md').read_text(encoding='utf8')
        write_article(stage, lang, 'harness', 'agent-runtime', title, body,
                      series='claude-code', order=0, date='2026-01-12', commentKey='fixture-reader')
        write_article(stage, lang, 'compute', 'latency',
                      '为什么生成速度更快，等待却更久？' if zh else 'When faster generation still feels slow',
                      '## 把等待拆开\n\n观察首字延迟。\n\n## 短回答的差别\n\n比较生成速度。' if zh else
                      '## Measure the wait\n\nMeasure initial latency.\n\n## Compare short answers\n\nCompare throughput.')


def main():
    (ROOT / '.astro').mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT / '.astro', prefix='starter-') as folder:
        stage = Path(folder)
        prepare(stage)
        env = {**os.environ, 'ASTRO_TELEMETRY_DISABLED': '1'}
        subprocess.run(['node', ROOT / 'node_modules/astro/astro.js', 'build'], cwd=stage, env=env, check=True)
        for script in ('test_webmcp.py', 'echo/test_dashboard.py'):
            subprocess.run([sys.executable, '-B', 'scripts/' + script], cwd=stage, env=env, check=True)


if __name__ == '__main__':
    main()
