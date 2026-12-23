"""Probe the bundled Echo reading surfaces without recording audio or calling a model."""
import os
from test_search import QuietHandler, ThreadingHTTPServer, Thread, partial, sync_playwright

PROBE = """() => {
  const body = document.createRange();
  body.setStartAfter(document.querySelector('template[data-body-start]'));
  body.setEndBefore(document.querySelector('template[data-body-end]'));
  const p = [...document.querySelectorAll('p')].find(el =>
    body.intersectsNode(el) && el.innerText.trim().length > 5);
  if (!p) throw Error('No visible paragraph between article markers');
  const range = document.createRange();
  range.selectNodeContents(p);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  const snapshot = selection.toString();
  selection.removeAllRanges();
  return {selected: snapshot.trim().length > 0 && snapshot === range.toString(),
          recognition: !!(window.SpeechRecognition || window.webkitSpeechRecognition),
          synthesis: !!window.speechSynthesis,
          webmcp: !!(document.modelContext || navigator.modelContext)};
}"""


def main():
    handler = partial(QuietHandler, directory="dist")
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel=os.getenv("BROWSER_CHANNEL") or None)
        try:
            for width in (1440, 390):
                page = browser.new_page(viewport={"width": width, "height": 800})
                for prefix in ("", "en/"):
                    for path in ("harness/agent-runtime/", "series/claude-code/00/"):
                        url = f"http://127.0.0.1:{server.server_port}/{prefix}{path}"
                        response = page.goto(url)
                        assert response and response.ok, url
                        result = page.evaluate(PROBE)
                        print(width, prefix + path, result)
                        assert result["selected"], url
                page.close()
        finally:
            browser.close()
            server.shutdown()


if __name__ == "__main__":
    main()
