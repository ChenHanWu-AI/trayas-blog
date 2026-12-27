"""Optional Echo sidecar for one local development origin. No files are served."""
import argparse
from hotwords import Vocabulary, nano_paths, merge_hints
import model
import policy
import getpass
import json
import os
PORT = int(os.getenv("PUBLIC_ECHO_PORT", "48773"))
if not 1025 <= PORT <= 65535: raise ValueError("Invalid Echo port")
import re
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "127.0.0.1:" + str(PORT-1)
ORIGIN = "http://127.0.0.1:" + str(PORT)
# A key and its address always change together. A request must never pair an old key with a new address.
MODEL_LOCK = threading.Lock()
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


def decide(config, key, data):
    body = json.loads(data)
    try:
        messages, tools = policy.assemble(body)
    except policy.PolicyError as error:
        print(json.dumps({"stage": "policy", "reason": str(error)}), file=sys.stderr, flush=True)
        return {"error": "Echo request rejected"}
    return model.ask(config, key, messages, tools, body.get("trace"))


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
        if self.headers.get_content_type() != "application/json" or not 0 < size <= 2048:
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
        with MODEL_LOCK:
            result = self.update_model(data)
        self.respond(result or self.status())

    def update_model(self, data):
        """Apply one change to the model connection. Return an answer only for reads and errors."""
        server = self.server
        action = data.get("action") if isinstance(data, dict) else None
        if data == {"action": "getModel"}:
            return dict(provider=server.config.provider, baseUrl=server.config.base,
                        model=server.config.model, configured=bool(server.key))
        if data == {"action": "clear"}:
            server.key = ""
        elif action == "set" and set(data) == {"action", "key"}:
            if not model.valid_key(server.config, data["key"]):
                return {"error": "invalid"}
            server.key = data["key"]
        elif action == "configure" and set(data) == {"action", "provider", "baseUrl", "model", "key"}:
            try:
                config = model.configure(data["provider"], data["baseUrl"], data["model"])
            except model.ConfigError as error:
                return {"error": str(error)}
            # An empty key keeps the current one, but never for another address.
            if data["key"] == "" and server.key and config.base != server.config.base:
                return {"error": "moved"}
            key = server.key if data["key"] == "" else data["key"]
            if not model.valid_key(config, key):
                return {"error": "key"}
            server.config, server.key = config, key
        else:
            return {"error": "invalid"}

    def status(self):
        """Public to the blog page. Never add the address, model name or key."""
        return {"voice": bool(self.server.voice), "model": bool(self.server.key),
                "provider": self.server.config.provider}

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
                return self.respond(self.status())
            if self.path == "/voice":
                scene = self.headers.get("X-Echo-Scene")
                if not self.server.voice or scene not in SCENES or not 0 < n <= 1400000 or n % 4:
                    return self.send_error(400)
                return self.respond(self.server.voice(self.rfile.read(n), scene, self.headers.get('X-Echo-Hints')))
            with MODEL_LOCK:
                config, key = self.server.config, self.server.key
            if not key or not 0 < n <= 384000 or self.headers.get_content_type() != "application/json":
                return self.send_error(400)
            self.respond(decide(config, key, self.rfile.read(n)))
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
        # DEEPSEEK_API_KEY belongs to the default DeepSeek address. Other settings last until exit.
        server.config = model.DEFAULT
        server.key = (getpass.getpass("DeepSeek API key: ") if args.ask_key
                      else os.getenv("DEEPSEEK_API_KEY", "")).strip()
        server.vocabulary = Vocabulary(bool(nano_paths(args.asr)))
        server.voice = load_voice(args.asr, args.r4, server.vocabulary) if args.r4 else None
        print("Echo local ready. Voice:", bool(server.voice), "DeepSeek:", bool(server.key), flush=True)
        server.serve_forever()
