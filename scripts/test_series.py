"""Exercise the bilingual starter without modifying the author's content or dist."""
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from bs4 import BeautifulSoup

from test_starter import ROOT, prepare, write_article


def exercise(stage):
    def run(*args, expected_error=None):
        proc = subprocess.run(args, cwd=stage, capture_output=True, encoding='utf8', timeout=150,
                              env={**os.environ, 'ASTRO_TELEMETRY_DISABLED': '1'})
        if expected_error:
            if proc.returncode and expected_error in proc.stdout + proc.stderr:
                return
            raise AssertionError(f'Expected a build failure containing {expected_error!r}')
        if proc.returncode:
            raise RuntimeError(proc.stdout[-900:] + proc.stderr[-1200:])

    prepare(stage)
    (stage/'src/data/series/field-notes.yaml').write_text("""
title: {zh: 工程笔记, en: Field Notes}
description: {zh: 测试新章节, en: Test chapters}
chapters:
  - order: 0
    title: {zh: 起点, en: Start}
  - order: 7
    title: {zh: 计划, en: Planned}
""", 'utf8')
    (stage/'src/data/solutions/field-project.yaml').write_text("""
title: {zh: 项目甲, en: Project Alpha}
summary: {zh: 示例方案, en: Example project}
industry: manufacturing
scenario: inspection
""", 'utf8')
    dist = stage/'dist'

    def read(file):
        return (dist/file).read_text('utf8')

    def doc(path):
        return BeautifulSoup(read(path.lstrip('/') + 'index.html'), 'html.parser')

    for phase in ('publish', 'withdraw', 'restore'):
        live = phase != 'withdraw'
        for lang in ('zh', 'en'):
            for slug, series, order in [('second', 'claude-code', 1), ('other', 'field-notes', 0),
                                        ('single', None, None), ('hidden', 'field-notes', 7)]:
                chapter = dict(series=series, order=order) if series else {}
                title = ('现场笔记 ' if lang == 'zh' else 'Field note ') + slug
                write_article(stage, lang, 'harness', slug, title, 'fixture-' + slug,
                              commentKey='case-' + slug, solutions=['field-project'],
                              draft=slug == 'hidden' or not live, **chapter)
        run('node', str(ROOT/'node_modules/astro/astro.js'), 'build')
        run('node', 'scripts/check.mjs')
        run('node', 'scripts/check_sitemap.mjs')
        run(sys.executable, '-B', '-X', 'utf8', 'scripts/check_readers.py')
        run('node', 'scripts/check_article.mjs', 'harness/other', 'visible' if live else 'withdrawn')
        for lang, base in [('zh', '/'), ('en', '/en/')]:
            public = json.loads(read('webmcp.json'))[lang]
            mcp = json.loads(read('mcp-index.json'))[lang]
            series = {s['id']: s for s in public['series']}
            assert len(series['claude-code']['chapters']) == 1 + int(live)
            assert len(series['field-notes']['chapters']) == int(live)
            assert series['field-notes']['total'] == 2
            assert len([a for a in mcp['articles'] if 'field-project' in a['solutions']]) == 3 * live
            assert not (dist/base.lstrip('/')/'series/field-notes/07/index.html').exists()
            assert all('fixture-hidden' not in read(f) for f in ['mcp-index.json', 'webmcp.json', base[1:]+'search-index.json'])
            nav = doc(base).select_one('header.site')
            assert nav.find('a', href=base+'series/field-notes/')
            assert bool(nav.find('a', href=base+'solutions/field-project/')) == live
            assert bool(public['solutions']) == live
            assert (base+'harness/other/' in read(base[1:]+'search-index.json')) == live
            if live:
                rows = json.loads(read(base[1:]+'search-index.json'))
                row = next(a for a in rows if a['url'] == base+'harness/other/')
                assert row['seriesTitle'] == series['field-notes']['title']
                reader = base+'series/field-notes/00/'
                chapter = series['field-notes']['chapters'][0]
                assert chapter['reader'] == reader
                # An article title must replace the planned outline label in its own language.
                assert chapter['title'] == row['title'] == doc(reader).select_one('article.post h1').get_text(strip=True)
                assert chapter['title'] == ('现场笔记 other' if lang == 'zh' else 'Field note other')
                info = json.loads(doc(reader).select_one('article.post')['data-reading'])
                assert info['seriesId'] == 'field-notes' and info['chapter'] == 0
                assert info['solutions'] == ['field-project']
                assert doc(reader).select_one('.reader-home')['href'] == base+'series/field-notes/'
                assert doc(base+'series/claude-code/00/').select_one('a.sn-link.next')['href'] == base+'series/claude-code/01/'
        print('PASS', phase, flush=True)

    # The two locales of each post may share a key. Different posts must not.
    for lang in ('zh', 'en'):
        write_article(stage, lang, 'harness', 'duplicate', 'Duplicate key', 'Collision probe',
                      commentKey='case-other')
    run('node', str(ROOT/'node_modules/astro/astro.js'), 'build', expected_error='commentKey 与')
    print('PASS cross-article commentKey collision rejected', flush=True)


if __name__ == '__main__':
    (ROOT/'.astro').mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT/'.astro', prefix='series-test-') as folder:
        exercise(Path(folder))
