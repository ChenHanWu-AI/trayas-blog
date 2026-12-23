"""Local Echo feasibility checks. No physical mic, blog content or model credentials."""
import json
import os
import subprocess
import tempfile
from math import ceil
from pathlib import Path
from test_search import QuietHandler, ThreadingHTTPServer, Thread, partial, sync_playwright

TTS = """async ([lang, interrupt]) => {
  const s = speechSynthesis;
  const voice = s.getVoices().find(v => v.localService && v.lang === lang);
  if (!voice) return {status:'missing voice'};
  const u = new SpeechSynthesisUtterance(lang === 'zh-CN' ? '打开文章。' : 'Open the article.');
  u.voice = voice;
  u.lang = lang;
  return new Promise(resolve => {
    const t = performance.now();
    let start, cancel, timer;
    const finish = status => {
      clearTimeout(timer);
      resolve({status, start, cancel});
    };
    timer = setTimeout(() => { finish('timeout'); s.cancel(); }, 8000);
    u.onstart = () => {
      start = performance.now() - t;
      if (interrupt) setTimeout(() => {
        const at = performance.now();
        s.cancel();
        cancel = performance.now() - at;
        finish(s.speaking || s.pending ? 'pending' : 'cleared');
      }, 150);
    };
    u.onend = () => finish('end');
    u.onerror = e => finish(e.error);
    s.speak(u);
  });
}"""

ASR = """lang => {
  const API = window.SpeechRecognition || window.webkitSpeechRecognition;
  const btn = document.querySelector('button');
  window.state = {status:API ? 'ready' : 'text-only'};
  if (!API) return;
  const r = new API();
  r.lang = lang;
  let at;
  btn.onpointerdown = e => {
    btn.setPointerCapture(e.pointerId);
    state.status = 'listening';
    r.start();
  };
  btn.onpointerup = () => {
    if (state.status !== 'listening') return;
    at = performance.now();
    r.stop();
  };
  r.onerror = e => state.status = e.error;
  r.onresult = e => {
    const text = e.results[0][0].transcript.toLowerCase();
    state.status = /打开文章|open the article/.test(text) ? 'match' : 'mismatch';
    if (at) state.afterRelease = Math.round(performance.now() - at);
  };
  r.onend = () => { if (state.status === 'listening') state.status = 'empty'; };
}"""


def fixture(path, lang):
    # Generate only a fixed test phrase via Windows SAPI. No microphone access.
    phrase = '打开文章' if lang == 'zh-CN' else 'Open the article'
    name = 'Huihui' if lang == 'zh-CN' else 'Zira'
    subprocess.run(['pwsh.exe', '-NoProfile', '-Command', """
    $ErrorActionPreference='Stop'
    $v=New-Object -ComObject SAPI.SpVoice
    $v.Voice=@($v.GetVoices() | Where-Object {$_.GetDescription() -match $env:VOICE_NAME})[0]
    $s=New-Object -ComObject SAPI.SpFileStream
    $s.Open($env:WAVE_PATH,3,$false)
    $v.AudioOutputStream=$s
    [void]$v.Speak($env:PHRASE)
    $s.Close()
    """], timeout=20, check=True, env=dict(os.environ, VOICE_NAME=name, WAVE_PATH=str(path), PHRASE=phrase))


def probe(pw, origin, path, lang):
    fixture(path, lang)
    args = ['--use-fake-device-for-media-stream', f'--use-file-for-fake-audio-capture={path}']
    browser = pw.chromium.launch(channel=os.getenv('BROWSER_CHANNEL', 'msedge'), args=args)
    try:
        page = browser.new_page()
        page.goto(origin)
        page.set_content('<button>Hold</button>')
        page.locator('button').click()
        page.evaluate('speechSynthesis.getVoices()')
        page.wait_for_timeout(800)
        for interrupt in (False, True):
            rows = [page.evaluate(TTS, [lang, interrupt]) for _ in range(5)]
            print(lang, 'interrupt' if interrupt else 'speak', json.dumps(rows))
            assert all(r['status'] == ('cleared' if interrupt else 'end') for r in rows)
            for field in ('start', 'cancel') if interrupt else ('start',):
                values = sorted(r[field] for r in rows)
                print(field, 'p50/p95 ms', *(round(values[ceil(len(values)*q)-1], 1)
                                            for q in (.5, .95)))
        for permit in (False, True):
            page.context.grant_permissions(['microphone'] if permit else [], origin=origin)
            page.evaluate(ASR, lang)
            page.mouse.move(24, 17)
            page.mouse.down()
            page.wait_for_timeout(2200)
            page.mouse.up()
            for _ in range(50):
                if page.evaluate('state.status') != 'listening':
                    break
                page.wait_for_timeout(100)
            print(lang, 'synthetic' if permit else 'denied', page.evaluate('state'))
            if not permit:
                assert page.evaluate('state.status') in ('not-allowed', 'text-only')
            page.reload()
            page.set_content('<button>Hold</button>')
        page.evaluate('window.SpeechRecognition = window.webkitSpeechRecognition = undefined')
        page.evaluate(ASR, lang)
        assert page.evaluate('state.status') == 'text-only'
    finally:
        browser.close()


if __name__ == '__main__':
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        root = Path(tmp)
        (root / 'index.html').write_text('<title>Echo</title>')
        with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietHandler, directory=tmp)) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            try:
                for language in ('zh-CN', 'en-US'):
                    probe(pw, f'http://127.0.0.1:{server.server_port}', root / 'speech.wav', language)
            finally:
                server.shutdown()
