"""Local ASR vocabulary. This file never handles model credentials."""
from pathlib import Path
import json
import os
import re
import tempfile
import threading

DEFAULT = 'MCP,DeepSeek,关于页,系列目录,解决方案'


def normalize(raw):
    if not isinstance(raw, str) or len(raw) > 240:
        raise ValueError
    words = {}
    for word in re.split(r'[,，、\r\n]', raw):
        word = word.strip()
        if not word:
            continue
        if (len(word) > 64 or not word.isprintable() or
                re.search(r'(?i)(?:sk-|github_pat_|ghp_|bearer\s|://)', word)):
            raise ValueError
        words.setdefault(word.casefold(), word)
    return ','.join(words.values())


class Vocabulary:
    def __init__(self, available, path=None):
        self.path = path or Path(os.getenv('TRAYAS_DATA_DIR') or Path.home()/'.trayas-blog')/'echo-hotwords.json'
        self.available = available
        self.lock = threading.Lock()
        self.config = (available, DEFAULT)
        if self.path.exists():
            try:
                data = json.loads(self.path.read_text('utf8'))
                self.config = self.validate(data['enabled'], data['words'])
            except (OSError, ValueError, TypeError, KeyError):
                self.config = (False, DEFAULT)

    @staticmethod
    def validate(enabled, raw):
        words = normalize(raw)
        if type(enabled) is not bool or (enabled and not words):
            raise ValueError
        return enabled, words

    def read(self):
        enabled, words = self.config
        return dict(available=self.available, enabled=enabled and self.available, words=words)

    def save(self, enabled, raw):
        value = self.validate(enabled, raw)
        if enabled and not self.available:
            raise ValueError
        with self.lock:
            self.path.parent.mkdir(exist_ok=True, parents=True)
            with tempfile.NamedTemporaryFile(dir=self.path.parent, mode='w', encoding='utf8', delete=False) as f:
                tmp = Path(f.name)
                json.dump(dict(enabled=enabled, words=value[1]), f, ensure_ascii=False)
            try:
                tmp.replace(self.path)
                self.config = value
            finally:
                tmp.unlink(missing_ok=True)
            return self.read()


def nano_paths(asr):
    if asr is None:
        return None
    for folder in sorted(asr.glob('sherpa-onnx-funasr-nano-int8-*'), reverse=True):
        paths = {name: folder/(name+'.int8.onnx') for name in ('encoder_adaptor','embedding','llm')}
        vocab = next(folder.glob('*/vocab.json'), None)
        if vocab and all(p.is_file() for p in paths.values()) and (vocab.parent/'merges.txt').is_file():
            return dict(tokenizer=str(vocab.parent), **{k:str(v) for k,v in paths.items()})
    return None


def merge_hints(manual, encoded):
    from urllib.parse import unquote
    if not encoded or len(encoded) > 4096:
        return manual
    result = manual
    for hint in unquote(encoded).split(',')[:48]:
        try:
            result = normalize(result + ',' + hint)
        except ValueError:
            continue
    return result
