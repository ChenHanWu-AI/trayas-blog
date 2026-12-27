"""Optional Echo sidecar for one local development origin. No files are served."""
import argparse
from hotwords import Vocabulary, nano_paths, merge_hints
import policy
import getpass
import http.client
import json
import os
PORT = int(os.getenv("PUBLIC_ECHO_PORT", "48773"))
if not 1025 <= PORT <= 65535: raise ValueError("Invalid Echo port")
import re
import sys
import threading
from time import monotonic
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "127.0.0.1:" + str(PORT-1)
ORIGIN = "http://127.0.0.1:" + str(PORT)
SCENES = {
    "idle": "目录｜未选｜空闲｜无", "read": "文章｜未选｜空闲｜无",
    "sel": "文章｜已选｜空闲｜无", "both": "文章｜已选｜近期｜解读",
    "chat": "文章｜未选｜近期｜解读", "nav": "文章｜未选｜近期｜导航",
    "menu": "目录｜未选｜近期｜导航", "search": "目录｜未选｜近期｜搜索",
    "find": "文章｜未选｜近期｜搜索",
}


def load_voice(asr, r4, vocabulary):
    sys.path.insert(0, str(asr / "lib"))
    import numpy as np
    import sherpa_onnx
    import torch
    from transformers import AutoModelForSequenceClassification, AutoTokenizer

    recognizer = sherpa_onnx.OfflineRecognizer.from_sense_voice(
        model=str(asr / "model.int8.onnx"), tokens=str(asr / "tokens.txt"),
        language="auto", use_itn=True, num_threads=3)
    nano = None
    paths = nano_paths(asr)
    if paths and hasattr(sherpa_onnx.OfflineRecognizer, 'from_funasr_nano'):
        nano = sherpa_onnx.OfflineRecognizer.from_funasr_nano(
            **paths, num_threads=3, max_new_tokens=180)
    vocabulary.available = nano is not None
    torch.set_num_threads(4)
    tokenizer = AutoTokenizer.from_pretrained(r4, local_files_only=True)
    model = AutoModelForSequenceClassification.from_pretrained(
        r4, local_files_only=True, use_safetensors=True).eval()
    lock = threading.Lock()

    def voice(data, scene, hints=''):
        a = np.frombuffer(data, dtype="<f4")
        if (not np.isfinite(a).all() or np.max(abs(a)) > 1.1 or
                np.mean(a * a) < 0.000002):
            return {"filtered": True}
        with lock, torch.inference_mode():
            settings = vocabulary.read()
            decoder = nano if settings['enabled'] else recognizer
            stream = decoder.create_stream()
            if settings['enabled']:
                stream.set_option('hotwords', merge_hints(settings['words'], hints))
            stream.accept_waveform(16000, a)
            decoder.decode_stream(stream)
            text = stream.result.text.strip()
            if (not re.search(r"\w", text) or len(text) > 500 or
                    re.fullmatch(r"[\W_]*the[\W_]*", text, re.I)):
                return {"filtered": True}
            encoded = SCENES[scene] + "：[SEP]" + text
            inputs = tokenizer(encoded, return_tensors="pt", truncation=True, max_length=64)
            score = model(**inputs).logits.softmax(-1)[0, 1].item()
            return {"text": text, "score": score}

    return voice


def decide(key, data):
    body = json.loads(data)
    try:
        messages, tools = policy.assemble(body)
    except policy.PolicyError as error:
        print(json.dumps({"stage": "policy", "reason": str(error)}), file=sys.stderr, flush=True)
        return {"error": "Echo request rejected"}
    # Match the response reserve in context.ts. Tool availability only controls actions.
    request = dict(model="deepseek-flash", temperature=0, thinking={"type": "disabled"},
                   max_tokens=1024, messages=messages)
    if tools:
        request["tools"] = tools
    payload = json.dumps(request).encode()
    trace = body.get("trace")
    stats = {"trace": trace if isinstance(trace, str) and re.fullmatch(
        r"[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/(?:compact|[0-9]{1,6})", trace) else None,
        "bytes": len(payload)}
    started = mark = monotonic()
    phase = "connect"

    def advance(next_phase):
        nonlocal mark, phase
        now = monotonic()
        stats[phase + "Ms"] = round((now - mark) * 1000)
        mark, phase = now, next_phase

    conn = http.client.HTTPSConnection("api.deepseek.com", timeout=30)
    try:
        conn.connect()
        advance("send")
        conn.request("POST", "/chat/completions", payload,
                     {"Authorization": "Bearer " + key, "Content-Type": "application/json"})
        advance("headers")
        response = conn.getresponse()
        stats["status"] = response.status
        if response.status != 200:
            return {"error": "DeepSeek HTTP " + str(response.status)}
        advance("read")
        raw = response.read()
        advance("decode")
        choice = json.loads(raw)["choices"][0]
        if choice["finish_reason"] == "length":
            phase = "truncated"
            return {"error": "Response truncated"}
        message = choice["message"]
        result = {"content": message.get("content"), "tool_calls": message.get("tool_calls", [])}
        advance("complete")
        return result
    except Exception as exc:
        stats["exception"] = type(exc).__name__
        return {"error": "Local Echo request failed"}
    finally:
        conn.close()
        stats.update(stage=phase, totalMs=round((monotonic()-started)*1000))
        # Never include message text, headers, exception details or model arguments.
        try:
            print(json.dumps(stats), file=sys.stderr, flush=True)
        except (OSError, ValueError):
            pass  # A closed diagnostic stream must not change the model result.


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def allowed(self):
        return (self.headers.get("Host") == HOST and self.headers.get("Origin") == ORIGIN
                and self.path in ("/status", "/voice", "/turn", "/settings"))

    def respond(self, data):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", ORIGIN)
        self.send_header("Access-Control-Allow-Methods", "POST")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Echo-Scene, X-Echo-Hints")
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(json.dumps(data).encode())

    def do_GET(self):
        if self.path != "/settings" or self.headers.get("Host") != HOST:
            return self.send_error(404)
        self.send_response(302)
        self.send_header("Location", ORIGIN + "/admin/#echo")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

    def update_settings(self, size):
        import base64
        import hmac
        password = os.environ.get("TRAYAS_ADMIN_PASSWORD")
        user = os.environ.get("TRAYAS_ADMIN_USER") or "admin"
        expected = b"Basic " + base64.b64encode(f"{user}:{password}".encode())
        bridge = os.environ.get("TRAYAS_BRIDGE")
        if bridge:
            expected = ("Bearer " + bridge).encode()
        if not (password or bridge) or not hmac.compare_digest(self.headers.get("Authorization", "").encode(), expected):
            return self.send_error(403)
        if self.headers.get_content_type() != "application/json" or not 0 < size <= 1024:
            return self.send_error(400)
        try:
            data = json.loads(self.rfile.read(size))
        except ValueError:
            return self.send_error(400)
        if isinstance(data, dict) and data.get('action') in ('getHotwords','saveHotwords'):
            vocab = self.server.vocabulary
            if data == {'action':'getHotwords'}:
                return self.respond(vocab.read())
            if data.get('action') != 'saveHotwords' or set(data) != {'action','enabled','words'}:
                return self.respond({'error':'invalid'})
            try:
                return self.respond(vocab.save(data['enabled'], data['words']))
            except ValueError:
                return self.respond({'error':'invalid'})
            except OSError:
                return self.respond({'error':'storage'})
        if data == {"action": "clear"}:
            self.server.key = ""
        elif (isinstance(data, dict) and set(data) == {"action", "key"} and data["action"] == "set"
              and isinstance(data["key"], str) and re.fullmatch(r"sk-[A-Za-z0-9_.-]{16,253}", data["key"])):
            self.server.key = data["key"]
        else:
            return self.respond({"error": "invalid"})
        self.respond({"voice": bool(self.server.voice), "model": bool(self.server.key)})

    def do_OPTIONS(self):
        if not self.allowed():
            return self.send_error(403)
        self.respond({})

    def do_POST(self):
        if not self.allowed():
            return self.send_error(403)
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if self.path == "/settings":
                return self.update_settings(n)
            if self.path == "/status":
                return self.respond({"voice": bool(self.server.voice), "model": bool(self.server.key)})
            if self.path == "/voice":
                scene = self.headers.get("X-Echo-Scene")
                if not self.server.voice or scene not in SCENES or not 0 < n <= 1400000 or n % 4:
                    return self.send_error(400)
                return self.respond(self.server.voice(self.rfile.read(n), scene, self.headers.get('X-Echo-Hints')))
            if not self.server.key or not 0 < n <= 384000 or self.headers.get_content_type() != "application/json":
                return self.send_error(400)
            self.respond(decide(self.server.key, self.rfile.read(n)))
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception:
            self.respond({"error": "Local Echo request failed"})


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--ask-key", action="store_true", help="Prompt without echoing the key")
    parser.add_argument("--r4", type=Path)
    parser.add_argument("--asr", type=Path)
    args = parser.parse_args()
    if bool(args.asr) != bool(args.r4):
        parser.error("Provide both --asr and --r4 for voice input")
    with ThreadingHTTPServer(("127.0.0.1", PORT-1), Handler) as server:
        server.key = (getpass.getpass("DeepSeek API key: ") if args.ask_key
                      else os.getenv("DEEPSEEK_API_KEY", "")).strip()
        server.vocabulary = Vocabulary(bool(nano_paths(args.asr)))
        server.voice = load_voice(args.asr, args.r4, server.vocabulary) if args.r4 else None
        print("Echo local ready. Voice:", bool(server.voice), "DeepSeek:", bool(server.key), flush=True)
        server.serve_forever()
