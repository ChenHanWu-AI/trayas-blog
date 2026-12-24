"""Compare two local static outputs. Never contact either site."""
import json,sys
from pathlib import Path
from xml.etree import ElementTree
from bs4 import BeautifulSoup
from urllib.parse import urlsplit


def compare(before,after):
    def urls(root):
        return {u.text for u in ElementTree.parse(root/'sitemap-0.xml').findall('{*}url/{*}loc')}
    proof=before/'BingSiteAuth.xml'
    if proof.is_file():assert proof.read_bytes()==(after/proof.name).read_bytes(),'Site verification mismatch'
    assert urls(before)<=urls(after),'Lost sitemap URLs'
    def html_paths(root):
        return {p.relative_to(root) for p in root.rglob('*.html') if p.relative_to(root).parts[0] not in ('admin','stats')}
    lost=html_paths(before)-html_paths(after)
    assert not lost, f'Missing page paths: {lost}'
    def read(root,p):
        return BeautifulSoup((root/p).read_text('utf8'),'html.parser')
    for p in html_paths(before):
        old,new=read(before,p),read(after,p)
        for selector,attr in [('link[rel=canonical]','href'),('link[hreflang]','href'),('#artalk','data-comment-key')]:
            def values(doc):
                fallback='/'+p.parent.as_posix().removeprefix('en/')+'/' if selector=='#artalk' else None
                return {n.get(attr) or fallback for n in doc.select(selector)}
            assert values(old)<=values(new),(p,selector)
        if old.select_one('article.post'):
            for tag in ('h2','h3'):
                assert {e.get('id') for e in old.select('article.post '+tag+'[id]')}<={e.get('id') for e in new.select('article.post '+tag+'[id]')},(p,tag)
    for prefix in ['','en/']:
        def catalog(root):
            rows=json.loads((root/prefix/'search-index.json').read_text('utf8'))
            return {(r['url'],r['commentKey']) for r in rows if r.get('commentKey')}
        assert catalog(before)<=catalog(after),prefix+' comment keys'
    print('Verified',len(html_paths(before)),'existing public HTML paths, canonicals, languages, heading anchors and comment keys')


if __name__=='__main__':
    if len(sys.argv)!=3:sys.exit('Usage: python scripts/compare_profile.py OLD_DIST NEW_DIST')
    compare(*map(Path,sys.argv[1:]))
