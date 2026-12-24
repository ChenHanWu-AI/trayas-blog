"""Archive a clean revision outside the checkout, then verify a fresh clone."""
import hashlib
import json
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]


def git(*args, cwd=root):
    return subprocess.check_output(["git", *args], cwd=cwd, encoding="utf8").strip()


def backup(destination):
    destination = destination.resolve()
    if destination.is_relative_to(root):
        raise SystemExit("Choose a new directory outside the blog checkout.")
    if git("status", "--porcelain"):
        raise SystemExit("Uncommitted changes detected. Review before archiving HEAD.")
    revision = git("rev-parse", "HEAD")
    tree = git("rev-parse", "HEAD^{tree}")
    destination.mkdir(parents=True, exist_ok=False)
    bundle = destination / "blog.bundle"
    git("bundle", "create", str(bundle), "--all")
    git("bundle", "verify", str(bundle))
    with TemporaryDirectory() as tmp:
        git("clone", "--quiet", str(bundle), tmp)
        for expr, expected in (("HEAD", revision), ("HEAD^{tree}", tree)):
            if git("rev-parse", expr, cwd=tmp) != expected:
                raise RuntimeError("Restored revision mismatch")
        git("fsck", "--full", cwd=tmp)
    for name, paths in [
        ("source.zip", []),
        ("handbook.zip", ["AGENTS.md", "README.md", "README.en.md", "docs/*.md",
                          "site.config.mjs", "src/data/tag-pairs.json", "src/data/solution-taxonomy.yaml"]),
    ]:
        path = destination / name
        git("archive", "--format=zip", "--output=" + str(path), revision, "--", *paths)
        with ZipFile(path) as archive:
            if archive.testzip() or "docs/guide.md" not in archive.namelist():
                raise RuntimeError("Archive verification failed")
    hashes = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in destination.iterdir()}
    manifest = {"commit": revision, "tree": tree, "sha256": hashes}
    (destination / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf8")
    print("Verified backup", revision, destination)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: python scripts/backup.py NEW_DIRECTORY")
    backup(Path(sys.argv[1]))
