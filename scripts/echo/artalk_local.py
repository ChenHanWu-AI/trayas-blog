from http.client import HTTPConnection
from contextlib import closing
import json
import os
from pathlib import Path
import sqlite3

SIZE = 20


def upstream(path, body):
    with closing(HTTPConnection("127.0.0.1", int(os.environ["TRAYAS_MODERATION_PORT"]), timeout=5)) as conn:
        headers = {"X-Admin-Key": os.environ["TRAYAS_MODERATION_KEY"], "Content-Type":"application/json"}
        conn.request("POST", path, json.dumps(body), headers)
        response = conn.getresponse()
        if response.status != 200:
            raise OSError("Local moderation unavailable")
        return json.loads(response.read())


def read_comments(db, keys, flt, page, q, article):
    scope = "c.page_key IN (SELECT value FROM json_each(?))"
    clauses = {"all": "c.deleted_at IS NULL",
               "pending": "c.deleted_at IS NULL AND c.is_pending = 1",
               "deleted": "c.deleted_at IS NOT NULL"}
    totals = ", ".join(f"count(*) FILTER (WHERE {condition})" for condition in clauses.values())
    counts = dict(zip(clauses, db.execute(f"SELECT {totals} FROM comments c WHERE {scope}",
                                        (keys,)).fetchone()))
    query = f"FROM comments c LEFT JOIN users u ON u.id=c.user_id WHERE {scope} AND {clauses[flt]}"
    params = [keys]
    if article:
        query += " AND c.page_key=?"
        params.append(article)
    if q:
        query += " AND (c.content LIKE ? OR u.name LIKE ? OR u.email LIKE ? OR c.page_key LIKE ?)"
        params.extend([f"%{q}%"] * 4)
    total = db.execute("SELECT count(*) " + query, params).fetchone()[0] if article or q else counts[flt]
    items = db.execute("""SELECT c.id, u.name AS nick, c.content, c.created_at, c.page_key,
                          c.is_pending AS pending, c.is_pinned AS pinned, c.deleted_at IS NOT NULL AS deleted
                          """ + query + " ORDER BY c.is_pinned DESC, c.id DESC LIMIT ? OFFSET ?",
                       (*params, SIZE, (page-1)*SIZE))
    return {"items": [dict(row) for row in items], "total": total, "counts": counts}


def dispatch(data, articles, call=upstream):
    database = Path(os.environ["TRAYAS_ARTALK_DB"]).resolve().as_uri() + "?mode=ro"
    action = data.get("action")
    if action == "articles":
        return {"items": [{"key": key, "title": title} for key, title in articles.items()]}
    keys = json.dumps(list(articles))
    if action == "list":
        flt, page = data.get("filter"), data.get("page")
        q, article = data.get("q", ""), data.get("article", "")
        if (flt not in ("all", "pending", "deleted") or type(page) is not int
                or not 1 <= page <= 1000000 or not isinstance(q, str) or len(q) > 200
                or not isinstance(article, str) or len(article) > 1024):
            raise ValueError
        with closing(sqlite3.connect(database, uri=True, timeout=3)) as db:
            db.row_factory = sqlite3.Row
            db.execute("BEGIN")
            return read_comments(db, keys, flt, page, q.strip(), article)
    cid = data.get("id")
    if action not in ("approve", "delete", "restore", "pin") or type(cid) is not int or not 0 < cid < 2**53:
        raise ValueError
    body = {"id": cid}
    if action == "pin":
        if type(data.get("value")) is not bool:
            raise ValueError
        body["value"] = data["value"]
    with closing(sqlite3.connect(database, uri=True, timeout=3)) as db:
        if not db.execute("SELECT 1 FROM comments WHERE id=? AND page_key IN (SELECT value FROM json_each(?))",
                          (cid, keys)).fetchone():
            return {"ok": False}
    result = call("/" + action, body)
    return {"ok": result.get("ok") is True and result.get("changed") == 1}
