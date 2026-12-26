"""Compare deployed readers with the release build. Also runnable against dist."""
import json
from pathlib import Path
from urllib.parse import urlsplit
from xml.etree import ElementTree
from bs4 import BeautifulSoup


def check_readers(dist, origin, get, check, locs, zh=None, en=None):
    catalog = json.loads((dist / "webmcp.json").read_text(encoding="utf8"))
    for item in catalog["zh"]["series"]:
        root = item["url"]
        pages = ([(200, zh), (200, en)] if zh and en and root == "/series/claude-code/"
                 else [get(prefix + root) for prefix in ("","/en")])
        check(root + " overview", all(status == 200 for status,_ in pages))
        check_series(dist, origin, get, check, locs, pages[0][1], pages[1][1], root, item["total"])


def check_series(dist, origin, get, check, locs, zh, en, root, size):
    def parse(html):
        return BeautifulSoup(html, "html.parser")

    def attr(doc, selector, name):
        node = doc.select_one(selector)
        return node.get(name) if node else None

    def local(path):
        return parse((dist / path.lstrip("/") / "index.html").read_text(encoding="utf8"))

    expected = {}
    for prefix, overview in [("", zh), ("/en", en)]:
        base = prefix + root
        built, live = local(base), parse(overview)
        paths = [a["href"] for a in built.select(".chapter.published a[href]")]
        expected[prefix] = [path.removeprefix(prefix) for path in paths]
        total = len(built.select(".chapter"))
        check(base + " 章节清单", total == len(live.select(".chapter")) == size
              and paths == [a.get("href") for a in live.select(".chapter.published a")]
              and attr(live, ".start-reading", "href") == next(iter(paths), None))
        for path in paths:
            original = attr(local(path), 'link[rel="canonical"]', "href")
            assert original and original.startswith(origin + "/"), path
            article = original.removeprefix(origin)
            other = path.removeprefix("/en") if prefix else "/en" + path
            status, html = get(path)
            status_post, post_html = get(article)
            reader, post = parse(html), parse(post_html)
            check(path + " 阅读页和原文", status == status_post == 200
                  and attr(post, ".reader-open", "href") == path
                  and len(reader.select(".reader-row")) == total
                  and [a.get("href") for a in reader.select("a.reader-row")] == paths)
            check(path + " 双语切换", attr(reader, "header a[hreflang]", "href") == other)
            check(path + " 规范地址与收录", all(
                attr(doc, 'link[rel="canonical"]', "href") == original for doc in (post, reader))
                and locs.count(original) == 1 and origin + path not in locs)
            key = attr(local(article), "#artalk", "data-comment-key")
            check(path + " 评论键", (bool(key) or not local(article).select_one("#artalk")) and all(
                attr(doc, "#artalk", "data-comment-key") == key for doc in (post, reader)))
    check("中英文已发布章节一致", expected[""] == expected["/en"])


if __name__ == "__main__":
    dist = Path(__file__).resolve().parents[1] / "dist"

    def read(path):
        return 200, (dist / path.lstrip("/") / "index.html").read_text(encoding="utf8")

    def verify(name, ok):
        assert ok, name
        print("OK", name)

    urls = [n.text for n in ElementTree.parse(dist / "sitemap-0.xml").findall("{*}url/{*}loc")]
    check_readers(dist, urlsplit(urls[0])._replace(path='', query='', fragment='').geturl(), read, verify, urls)
