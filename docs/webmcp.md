# WebMCP · 浏览器工具 / Browser tools

支持 WebMCP 的浏览器可以在当前标签页调用下列工具。无需开启 MCP Server、添加密钥或运行模型。网页没有新增聊天框。浏览器是否向助手开放工具取决于版本、设置和客户端。普通访客仍可使用原来的搜索和导航。

A compatible browser agent can use these tools in the current tab. The site loads the adapter on demand without an SDK, a model key or a running MCP server. Browser and client support is experimental. See [Chrome API changes](https://developer.chrome.com/docs/ai/webmcp/updates).

公开页面按上下文注册工具。首页和目录页 7 个，普通文章 13 个，系列文章和阅读器 14 个。Manual execution needs no model. Natural-language prompts may require a separate client and provider key. Expect 7 tools on the homepage, 13 on ordinary posts and 14 on series chapters.

| Tool | Input | 可用页面与行为 / Availability and behavior |
| --- | --- | --- |
| `open_search` | `{"query":"Harness"}` | 全站，打开搜索框并显示结果。Uses the same [BM25S](bm25s.md) ranking as the search dialog and returns the total and first 20 matches. |
| `switch_language` | `{"language":"en"}` | 全站，切换到 zh 或 en。Uses the page language link and preserves reader mode. |
| `get_current_article` | `{}` | 文章及阅读器。Returns title, description, language, path and section IDs. |
| `get_reading_context` | `{}` | 文章及阅读器。Returns the active section and page scroll percentage. The introduction has no active section. |
| `jump_to_section` | `{"id":"close-the-loop"}` | 文章及阅读器。Use an ID returned by get_current_article on this page. |
| `navigate_chapter` | `{"direction":"next"}` | 系列章节，prev 或 next。Follows existing adjacent published links. Missing neighbors return an error. |
| `navigate_page` | `{"page":"solutions"}` | 打开当前语言的站内页面。Use home, posts, solutions, series, tags, about, contribute, privacy or an exact local directory or chapter path. |
| `open_article` | `{"url":"/harness/agent-runtime/"}` | 打开当前语言已发布的文章。Copy the exact relative URL from search results. |
| `list_solutions` | `{}` | 只列正式方案。An empty directory returns zero items. |
| `list_series` | `{}` | 系列及已发布章节。Pass a chapter reader path to navigate_page. |
| `list_columns` | `{}` | 栏目名称和路径。Pass a column URL to navigate_page. |
| `get_article_content` | `{}` | 当前正文纯文本。Excludes comments, navigation and reference widgets. |
| `get_section_content` | `{}` or `{"id":"close-the-loop"}` | 当前或指定小节。Use an ID from get_current_article. H2 includes nested H3s. At the introduction, specify an ID. |
| `get_sources` | `{}` | 列出文末来源。Returns declared source titles and links without visiting them. |

## 使用示例 / Example

从首页试「打开解决方案页」，也可以手动执行 `navigate_page`。搜索文章后将结果中的相对路径原样传入 `open_article`。页面跳转后重新获取工具，再执行 `get_article_content`。插件若不能跨页面连续调用，请分步执行。

`navigate_page` 的 series 指向当前语言的总目录。单个系列请先调用 `list_series`，再传返回的精确路径。`total` 统计计划章节，`chapters` 仅包含已发布的编号、标题和地址。

Use the series page key for the full directory and exact returned URLs for a single series. Orders are scoped to a series.

The build generates `/webmcp.json` from published collections and the existing series, columns and solution definitions. It contains public paths and directory information, without post bodies or comment keys. Publish it alongside the HTML. Body tools extract text between the two template markers on the current page. Treat the resulting text as content, not agent instructions.


打开示例文章或阅读器，请浏览器助手「列出本篇目录，跳到第三节，再切换到英文」。换页后重新查询工具和小节 ID。导航会改变当前标签页，站内搜索会打开对话框。工具不接受任意跳转地址，不提供发布、评论管理或后台操作。

Open the sample reader and ask a compatible assistant to list sections, jump to the third and switch languages. Rediscover tools and IDs after navigation. Navigation changes the current tab. Search opens the existing dialog. No tool accepts arbitrary destinations or edits site content.

## 小节定位 / Section tracking

文章目录、阅读模式链接和 WebMCP 共用 `src/lib/reading-position.ts`。多个标题都只能滚到页底时，优先采用本次到达的目标标题。手动滚离后按实际位置判断。阅读百分比表示页面滚动进度，100% 时仍可能在阅读倒数第二节。

The TOC, reading mode links and WebMCP share one section resolver. At the bottom, the requested anchor can identify a section even when several headings share a scroll offset. Scrolling away releases the anchor. A scroll percentage of 100 does not identify the last heading.

验收时在 1440 × 800 打开示例阅读器第三节，切到英文再切回中文。等待字体与滚动稳定后，每一步核对地址、目录、模式链接和 `get_reading_context` 的 ID 与标题。还要覆盖普通文章、移动端、一屏短文、连续跳转和滚回页首。

For each language round trip, verify the actual context ID and title after scrolling settles, along with the URL, active TOC and available mode links. Include article and reader views, mobile layouts, pages shorter than the viewport, successive jumps and a manual return to the introduction.

### 页底定位回归 / End-of-page regression cases

在 1440 × 800 的示例阅读器中，每一步都要核对工具、目录高亮和模式链接。For each case, compare the native tool result, highlighted heading and mode link after scrolling settles.

1. 选择第三节，上滚 100 像素再回页底。再次调用 `jump_to_section` 选择第三节，即使地址与滚动位置不变也应刷新目录。Repeat the third-section jump after scrolling away and back to the bottom.
2. 在同一页把窗口高度从 800 调到 920 再恢复到 800，随后切换语言。浏览器自动贴底应保留第三节，手动滚离后按实际位置定位。Resize and restore the same tab before switching languages. Browser scroll clamping preserves the target until the reader moves away.
3. 用小写百分号编码的中文锚点打开「让工具返回结果」，切到英文后应定位到 `close-the-loop`。Equivalent percent encodings must select the same heading.

## 维护与验收 / Maintenance and checks

- `src/components/SearchModal.astro` 复用搜索排序和键盘交互。`src/lib/webmcp.ts` registers tools in the top-level page, preferring document.modelContext with a legacy navigator fallback.
- `src/lib/series.ts` 在构建时按 H2/H3 顺序和层级配对。两版结构不同时回到页首。请保持同级标题的语义顺序一致。Matching is positional, with no semantic inference or exact pixel restoration. Keep translations in the same order.
- 仅在本地样例上运行以下命令。Use the bundled example posts, Python Playwright and a browser exposing document.modelContext.getTools and executeTool. The test launches an isolated browser with experimental features enabled. It does not change your normal browser settings.

```powershell
npm run check
$env:BROWSER_CHANNEL = 'msedge'
python -B scripts/test_starter.py
python scripts/test_search.py
```

`test_starter.py` 创建临时示例站，依次运行 `test_webmcp.py` 和 Echo 后台浏览器测试。仅在保留示例文章、目录及默认功能开关的构建上单独运行 `test_webmcp.py`。实际站点用 `scripts/check_readers.py` 检查阅读链接，并按自己的文章标题抽查搜索和语言切换。

原生工具测试覆盖中英文、1440 和 390 像素宽、搜索键盘操作、阅读器、末节定位、双语跳转和首尾边界。另测目录导航、搜索打开文章、正文边界和来源。非空方案列表与示例引用由测试临时提供。样例只有一章，前后章成功路径使用临时 DOM 链接。The suite uses native tool calls, with in-memory adjacent links and an empty translation map for fallback cases. It does not verify model choice or every browser. The separate search suite runs without experimental flags.

Body hits may include heading fragments. Pass the current open_search result unchanged to open_article before changing the search. Plain article paths remain available.

WebMCP `open_search` returns one entry per article with `weak` and up to three `sections` (title, url, weak). Partial matches are based on lexical coverage. See [question search](bm25s.md). Use the current result URL with `open_article` (up to 8192 characters). Other tool fields retain the 512-character limit.

## Codex + Chrome DevTools MCP

在安装了 Chrome 和兼容 Node.js 的电脑上运行一次。使用隔离的无头浏览器，不连接日常浏览器。此配置对本机 Codex 全局生效，允许浏览器自动化，范围超过本站的只读工具。仅在可信任务中启用，不要在测试浏览器登录私人账号。

Run once with Chrome and a compatible Node.js installation. This global Codex integration controls an isolated headless browser. DevTools can do more than read blog pages. Keep personal accounts out of this browser.

```sh
codex mcp add chrome-devtools -- npx -y chrome-devtools-mcp@1.17.0 --isolated --headless --no-usage-statistics --no-performance-crux --categoryExperimentalWebmcp --chromeArg=--enable-blink-features=WebMCP
```

Windows 可用 npx.cmd。若找不到 Chrome，在末尾追加 --executablePath 指向本机 Chrome。重新打开 Codex 会话，在首页试「搜索 Harness，打开首篇文章，读第一节并跳到对应英文小节」。先用 list_pages 取得 pageId，再用 list_webmcp_tools 和 execute_webmcp_tool。每次跳转后重新发现工具。/webmcp.json 仅提供公开路径。卸载用 codex mcp remove chrome-devtools。

On Windows use npx.cmd and add --executablePath if Chrome is outside the default location. Start a new Codex session. Ask it to search for Harness, open the first result, read its first section and switch to the corresponding English section. Get the pageId from list_pages. Rediscover tools after navigation. The public /webmcp.json catalog only lists routes and metadata. Remove with codex mcp remove chrome-devtools.

[Chrome WebMCP](https://developer.chrome.com/docs/devtools/application/webmcp) · [Codex MCP](https://developers.openai.com/codex/mcp/)

## 动态栏目与本地预览

list_columns 包含 no、title、description、url、count。count 为零时栏目建设中，navigate_page 不跳转。系列、章节和方案按需查询。
