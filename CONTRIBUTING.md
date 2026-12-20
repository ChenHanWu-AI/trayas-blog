# Contributing / 参与贡献

For search changes, build with `npm run check`, then run `python scripts/test_search.py` with Python Playwright and Chromium installed. Set BROWSER_CHANNEL to msedge to use Edge. The suite serves dist on loopback and uses synthetic search entries.

Start from a Fork. Use Node 22.22.1+ on the 22.x line. Run `npm ci`, then `npm run dev`. Keep each pull request focused on one change.

提交前运行 `npm run check`。界面改动请附上桌面和手机截图，说明中英文界面、键盘操作和深色模式的检查结果。文章必须成对提供，标签遵循 [中英对照表](src/data/tag-pairs.json)。

Before opening a PR, run `npm run check`. For layout changes, include desktop and mobile screenshots and describe keyboard and dark mode behavior. Keep published posts paired in both languages.

Do not include credentials, private drafts, analytics records or production server configuration. 请勿公开任何密钥、私人稿件或生产数据。
