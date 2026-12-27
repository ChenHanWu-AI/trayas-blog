"""Faults injected at the local sidecar boundary. Never opens a socket."""
import io
import json
from contextlib import redirect_stderr
from unittest.mock import patch

from model import DEFAULT
from policy import TOOLS
from server import decide

MODE = {"kind":"start", "voice":False, "contextual":False, "edit":True, "recheck":False}
TRACE = "6dc1fabe-0c7b-4ca8-a675-815a0e156820/2"


def probe(fault="", tools=(), answer="ok", trace=TRACE):
    log = io.StringIO()
    with patch("model.http.client.HTTPSConnection") as https, redirect_stderr(log):
        conn = https.return_value
        response = conn.getresponse.return_value
        response.status = 503 if fault == "status" else 200
        response.read.return_value = b"invalid" if fault == "decode" else json.dumps({
            "choices": [{"message": {"content": answer},
                         "finish_reason": "length" if fault == "length" else "stop"}]}).encode()
        if fault in ("connect", "send", "headers", "read"):
            {"connect": conn.connect, "send": conn.request,
             "headers": conn.getresponse, "read": response.read}[fault].side_effect = TimeoutError("private")
        result = decide(DEFAULT, "fixture", json.dumps({"mode": MODE, "messages": [{"role":"user","content":"private"}],
                                              "tools": tools, "trace": trace}))
        conn.close.assert_called_once()
        assert "private" not in log.getvalue() and "fixture" not in log.getvalue()
        stats = json.loads(log.getvalue())
        assert stats["trace"] == (TRACE if trace == TRACE else None)
        assert ("error" in result) == bool(fault)
        payload = json.loads(conn.request.call_args.args[2]) if conn.request.called else {}
        assert "trace" not in payload
        return stats, payload, result


if __name__ == "__main__":
    for stage in ("connect", "send", "headers", "read", "decode", "status", "length", ""):
        stats, _, _ = probe(stage)
        assert stats["stage"] == {"length":"truncated", "status":"headers", "":"complete"}.get(stage, stage)
    probe(trace="untrusted")
    long_answer = "A long reply. " * 160
    for names in ([], ["get_article_content"], ["get_article_content","edit_view"]):
        _, payload, result = probe(tools=names, answer=long_answer)
        tools = [TOOLS[name] for name in names]
        assert payload["max_tokens"] == 1024 and payload.get("tools", []) == tools
        assert result == {"content":long_answer, "tool_calls":[]}
    assert "error" in probe("length")[2]
    print("PASS equal response budget, tool isolation, long text and truncation signal")
    print("PASS transport phases, upstream status and metadata isolation")
