"""Count direct site links in saved AI answers, one .md or .txt per answer."""
import re
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit


import subprocess


def configured_host():
    url = subprocess.check_output(["node","--input-type=module","-e",
        "import {config} from './site.config.mjs';console.log(config.url)"],
        cwd=Path(__file__).resolve().parents[1], text=True).strip()
    return urlsplit(url).hostname.removeprefix("www.")


def citations(answer, domain):
    links = re.findall(r"""https?://[^\s<>"'）。，、\])]+""", answer, re.I)
    pages = set()
    for link in links:
        url = urlsplit(link.rstrip(".,;"))
        if url.hostname in {domain, "www."+domain}:
            pages.add(url.path.rstrip("/") or "/")
    return pages


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python scripts/check_ai_citations.py ANSWERS_DIRECTORY")
    files = [f for f in Path(sys.argv[1]).glob("*") if f.is_file() and f.suffix.lower() in {".md", ".txt"}]
    if not files:
        sys.exit("No saved answers found")
    counts = Counter()
    domain = configured_host()
    hits = 0
    for file in sorted(files):
        pages = citations(file.read_text(encoding="utf-8-sig"),domain)
        counts.update(pages)
        hits += bool(pages)
        print(file.name, *sorted(pages))
    print(f"Answers linking to {domain}: {hits}/{len(files)}")
    for path, count in counts.most_common():
        print(count, path)
