"""Install the public R4 bundle and verified ASR assets outside the web root."""
import argparse
import hashlib
import os
from pathlib import Path
import http.client
import subprocess
import sys
import tempfile
import urllib.request
import venv
import zipfile

ROOT = Path(os.environ.get('TRAYAS_VOICE_DIR', Path.home() / '.trayas' / 'voice-v1')).resolve()
ASR = ROOT / 'asr'
R4 = ROOT / 'r4'
PYTHON = ROOT / 'venv' / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')
BUNDLE = 'trayas-r4-v1.zip'
RELEASE = 'https://github.com/ChenHanWu-AI/trayas-blog/releases/download/echo-r4-v1/'
DIGEST = 'c0cb6eb645c1f9572015a5c899d5fe7af589eb5e82652d52fe12e47eb823d03e'
HF = 'https://huggingface.co/csukuangfj/'
SENSE = 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17'
NANO = 'sherpa-onnx-funasr-nano-int8-2025-12-30'
FILES = {
    'model.int8.onnx': 'c71f0ce00bec95b07744e116345e33d8cbbe08cef896382cf907bf4b51a2cd51',
    'tokens.txt': 'f449eb28dc567533d7fa59be34e2abca8784f771850c78a47fb731a31429a1dc',
}
EXTRA = {
    'embedding.int8.onnx': '95e61cd0c9c3b9543339a4cf973c95c116815e745ccc1e0285cbd81f76d18644',
    'encoder_adaptor.int8.onnx': 'f36dea2e30fbc33b5db1d7a7265cc976c5e5586c77b042d5adb1ad27c72db422',
    'llm.int8.onnx': 'dfbf9aa3be41bccc257587f151e15c63fbe1b549f2b517f5ccd5bdce3bf4322a',
    'Qwen3-0.6B/merges.txt': '8831e4f1a044471340f7c0a83d7bd71306a5b867e95fd870f74d0c5308a904d5',
    'Qwen3-0.6B/tokenizer.json': 'aeb13307a71acd8fe81861d94ad54ab689df773318809eed3cbe794b4492dae4',
    'Qwen3-0.6B/vocab.json': 'ca10d7e9fb3ed18575dd1e277a2579c16d108e32f27439684afa0e10b1440910',
}


def digest(path):
    with path.open('rb') as src:
        return hashlib.file_digest(src, 'sha256').hexdigest()


def download(url, path, expected):
    if path.is_file() and digest(path) == expected:
        return
    print('Downloading', path.name, flush=True)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        dest = Path(tmp) / 'download'
        for attempt in range(3):
            offset = dest.stat().st_size if dest.exists() else 0
            req = urllib.request.Request(url, headers={'Range': f'bytes={offset}-'} if offset else {})
            try:
                with urllib.request.urlopen(req, timeout=60) as response:
                    resume = response.status == 206 and response.headers.get('Content-Range', '').startswith(f'bytes {offset}-')
                    with dest.open('ab' if resume else 'wb') as out:
                        while chunk := response.read(1024 * 1024):
                            out.write(chunk)
                            if out.tell() % (32 * 1024 * 1024) < len(chunk):
                                print(path.name, out.tell() // (1024 * 1024), 'MiB', flush=True)
                if digest(dest) == expected:
                    dest.replace(path)
                    return
                if response.headers.get('Content-Length') == str(dest.stat().st_size):
                    dest.unlink()
            except (OSError, http.client.HTTPException):
                if attempt == 2:
                    raise
            if attempt < 2:
                print('Retrying', path.name, flush=True)
        raise ValueError('Checksum mismatch for ' + path.name)


def models(hotwords):
    archive = ROOT / BUNDLE
    download(RELEASE + BUNDLE, archive, DIGEST)
    R4.mkdir(exist_ok=True)
    with zipfile.ZipFile(archive) as bundle, tempfile.TemporaryDirectory(dir=ROOT) as tmp:
        for name in ('config.json', 'model.safetensors', 'tokenizer.json', 'tokenizer_config.json',
                     'special_tokens_map.json', 'vocab.txt', 'NOTICE.txt', 'LICENSE.txt'):
            Path(bundle.extract(name, tmp)).replace(R4 / name)
    for name, sha in FILES.items():
        download(HF + SENSE + '/resolve/2365baeacb507f821a0c8120fcee3d484dba7a07/' + name, ASR / name, sha)
    if hotwords:
        for name, sha in EXTRA.items():
            download(HF + NANO + '/resolve/6f16bd378457e13f36ccf3910df9017f96c346fb/' + name, ASR / NANO / name, sha)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('action', choices=['setup', 'start'])
    parser.add_argument('--hotwords', action='store_true')
    args = parser.parse_args()
    if ROOT.is_relative_to(Path(__file__).resolve().parents[2]):
        parser.error('Keep TRAYAS_VOICE_DIR outside the repository.')
    if args.action == 'setup':
        if sys.version_info[:2] != (3, 11):
            parser.error('Use Python 3.11 for the voice installer.')
        models(args.hotwords)
        if not PYTHON.exists():
            venv.create(ROOT / 'venv', with_pip=True)
        pip = [PYTHON, '-m', 'pip', 'install', '--only-binary=:all:']
        if sys.platform == 'linux':
            subprocess.run([*pip, '--index-url', 'https://download.pytorch.org/whl/cpu', 'torch==2.6.0'], check=True)
        subprocess.run([*pip, 'torch==2.6.0', 'transformers==4.49.0', 'numpy==1.26.4',
                        'sherpa-onnx==2.0.4'], check=True)
        subprocess.run([PYTHON, '-B', str(Path(__file__).with_name('voice_check.py')), ASR, R4,
                        *(['--hotwords'] if args.hotwords else [])], check=True)
        print('Voice ready. Run npm run echo:start')
        return
    if not PYTHON.exists() or not (R4 / 'model.safetensors').is_file() or not all((ASR / f).is_file() for f in FILES):
        parser.error('Run npm run echo:setup first.')
    subprocess.run([PYTHON, '-B', Path(__file__).with_name('preview.py'), '--asr', ASR, '--r4', R4],
                   check=True)


if __name__ == '__main__':
    main()
