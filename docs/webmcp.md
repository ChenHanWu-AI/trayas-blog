# WebMCP · 浏览器工具 / Browser tools

支持 WebMCP 的浏览器可以在当前标签页调用下列工具。无需开启 MCP Server、添加密钥或运行模型。网页没有新增聊天框。浏览器是否向助手开放工具取决于版本、设置和客户端。普通访客仍可使用原来的搜索和导航。

A compatible browser agent can use these tools in the current tab. The site loads the adapter on demand without an SDK, a model key or a running MCP server. Browser and client support is experimental. See [Chrome API changes](https://developer.chrome.com/docs/ai/webmcp/updates).

| Tool | Input | 可用页面与行为 / Availability and behavior |
| --- | --- | --- |
| `open_search` | `{"query":"Harness"}` | 全站，打开搜索框并显示结果。Uses the current language index and returns the total and first 20 matches. |
| `switch_language` | `{"language":"en"}` | 全站，切换到 zh 或 en。Uses the page language link and preserves reader mode. |
| `get_current_article` | `{}` | 文章及阅读器。Returns title, description, language, path and section IDs. |
| `get_reading_context` | `{}` | 文章及阅读器。Returns the active section and page scroll percentage. The introduction has no active section. |
| `jump_to_section` | `{"id":"close-the-loop"}` | 文章及阅读器。Use an ID returned by get_current_article on this page. |
| `navigate_chapter` | `{"direction":"next"}` | 系列章节，prev 或 next。Follows existing adjacent published links. Missing neighbors return an error. |

## 使用示例 / Example

打开示例文章或阅读器，请浏览器助手「列出本篇目录，跳到第三节，再切换到英文」。换页后重新查询工具和小节 ID。导航会改变当前标签页，站内搜索会打开对话框。工具不接受任意跳转地址，不提供发布、评论管理或后台操作。

Open the sample reader and ask a compatible assistant to list sections, jump to the third and switch languages. Rediscover tools and IDs after navigation. Navigation changes the current tab. Search opens the existing dialog. No tool accepts arbitrary destinations or edits site content.

## 维护与验收 / Maintenance and checks

- `src/components/SearchModal.astro` 复用搜索排序和键盘交互。`src/lib/webmcp.ts` registers tools in the top-level page, preferring document.modelContext with a legacy navigator fallback.
- `src/lib/series.ts` 在构建时按 H2/H3 顺序和层级配对。两版结构不同时回到页首。请保持同级标题的语义顺序一致。Matching is positional, with no semantic inference or exact pixel restoration. Keep translations in the same order.
- 仅在本地样例上运行以下命令。Use the bundled example posts, Python Playwright and a browser exposing document.modelContext.getTools and executeTool. The test launches an isolated browser with experimental features enabled. It does not change your normal browser settings.

```powershell
npm run check
$env:BROWSER_CHANNEL = 'msedge'
python scripts/test_webmcp.py
python scripts/test_search.py
```

原生工具测试覆盖中英文、1440 和 390 像素宽、搜索键盘操作、阅读器、末节定位、双语跳转和首尾边界。样例只有一章，前后章成功路径使用临时 DOM 链接。The suite uses native tool calls, with in-memory adjacent links and an empty translation map for fallback cases. It does not verify model choice or every browser. The separate search suite runs without experimental flags.
