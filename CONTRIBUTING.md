# Contributing / 参与贡献

For search changes, build with `npm run check`, then run `python scripts/test_search.py` with Python Playwright and Chromium installed. Set BROWSER_CHANNEL to msedge to use Edge. The suite serves dist on loopback and uses synthetic search entries.

Start from a Fork. Use Node 22.22.1+ on the 22.x line. Run `npm ci`, then `npm run dev`. Keep each pull request focused on one change.

提交前运行 `npm run quality` 和 `npm run check`。类型、命名及格式范围见[工程质量基线](docs/quality.md)。检查格式用 `npm run format:check`，需要写回代码时运行 `npm run format` 并复核差异。界面改动请附上桌面和手机截图，说明中英文界面、键盘操作和深色模式的检查结果。文章必须成对提供，标签遵循 [中英对照表](src/data/tag-pairs.json)。

Before opening a PR, run `npm run quality` and `npm run check`. The first command checks strict TypeScript, Astro templates, formatting and naming. Use `npm run format` to apply formatting and review the diff separately. For layout changes, include desktop and mobile screenshots and describe keyboard and dark mode behavior. Keep published posts paired in both languages.

替换示例文章后，用 `python -B scripts/check_readers.py` 检查实际构建。系列、WebMCP 和 Echo 的固定场景在临时目录运行，见[维护手册](docs/core-release.md#本地验证)。Run `python -B scripts/test_series.py` and `python -B scripts/test_starter.py` for isolated lifecycle and browser tests. Keep test data out of the author's content folders.

Do not include credentials, private drafts, analytics records or production server configuration. 请勿公开任何密钥、私人稿件或生产数据。
