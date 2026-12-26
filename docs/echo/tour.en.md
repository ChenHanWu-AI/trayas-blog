# Echo walkthrough · Find, edit and undo

[中文](tour.md) · [Project home](../../README.en.md) · [Dashboard](../local-admin.md)

## 01 / Find a post without an API key

Use a trusted computer with Node 22.x (22.22.1+) and Python 3.10+. If you already cloned the project, run the last two commands from its root.

~~~sh
git clone https://github.com/ChenHanWu-AI/trayas-blog.git
cd trayas-blog
npm ci
python -B scripts/echo/preview.py
~~~

Immediately visit the [local dashboard](http://127.0.0.1:48773/admin/) and set a unique password of at least 12 characters for admin. Keep both ports private. Open the [English home page](http://127.0.0.1:48773/en/) and click **Echo** in the lower left.

Click **Find & open Harness**. Look for “Local run complete” when the article opens. The second button opens Tags and switches languages. Both demos use preset steps and real site tools.

## 02 / Select a passage

Enter your own DeepSeek key in [Echo settings](http://127.0.0.1:48773/admin/#echo), save and reload the article. Custom requests may incur charges and send selected text and page context to the model. Try public sample text first.

> Concept illustrations show the interaction. Font sizes have limits. Start each spoken edit with “Echo” or “艾可”. Typed requests need no prefix.

Select a sentence under “Start with a failing example”. Check the quote in the Echo panel. Try the following requests one at a time.

1. Echo, make the selection bold.
2. Echo, make that sentence a little bigger.
3. Echo, turn it blue.

![Successive edits](freedom/en-scale.webp)

## 03 / Insert a translation

Select a paragraph in English. Ask “Translate this into Chinese and insert it below the original. Keep the English.” Check that both passages are visible.

![Bilingual reading concept](freedom/en-translate.webp)

## 04 / Go back to the original

Click **Undo** to reverse one change. **Restore page** clears temporary edits on this page. The Markdown source stays intact.

## Troubleshooting

- **No Echo button?** Start preview.py instead of the regular npm run dev server.
- **Only two buttons?** Check model settings and re-enter your key after restarting the service.
- **Prefer voice?** See the [local model requirements](README.md). Press Ctrl+C to stop the preview.

[How edits work](patch-lab.md) · [Benchmarks](../benchmarks/README.md)
