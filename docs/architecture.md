# Trayas Blog 2.0 · Architecture

[中文首页](../README.md) · [English](../README.en.md) · [Echo](echo/README.md) · [Results](benchmarks/README.md)

## 01 / Publish once, read in two languages

```mermaid
flowchart LR
  ZH[Markdown · 中文] --> C{Pair & validate}
  EN[Markdown · English] --> C
  D[Columns · series · solutions] --> C
  C --> A[Astro build]
  A --> H[Article + chapter reader]
  A --> S[RSS · sitemap · llms.txt]
  A --> I[Published content indexes]
  style A fill:#6446da,color:#fff
```

[Content rules](../src/lib/content-rules.mjs) 检查双语文章和章节关系。系列阅读与普通文章共用稿件。重新构建后目录和公开索引同步更新。MCP 服务读取新索引需要重启。

The static site works without a Python process, microphone or model account. Only publish the built **dist** directory. Keep service data and credentials outside it.

## 02 / Find the passage

```mermaid
flowchart TD
  M[Published articles] --> T[Headings + passages]
  M --> A[Article fields]
  T --> B[BM25S · precomputed term weights]
  A --> B
  B --> Z[Chinese index]
  B --> E[English index]
  Z & E --> Q[Shared ranking]
  Q --> S[Site search]
  Q --> W[WebMCP · browser]
  Q --> P[MCP · external clients]
  style Q fill:#00786b,color:#fff
```

[搜索实现](../src/lib/bm25s.mjs) 将中文、英文分开索引。检索不调用模型。命中正文时可以直接链接小节。详见 [ranking and limits](bm25s.md)。

## 03 / Echo · one tool loop

```mermaid
sequenceDiagram
  actor Reader
  participant UI as Browser
  participant H as Echo
  participant M as Model via Python (DeepSeek by default)
  Reader->>UI: Text or optional local ASR + R4
  UI->>H: Request + current page + selection
  loop While tools are requested and within deadline
    H->>M: Context + available tools
    M-->>H: Tool call or reply
    opt Tool call
      H->>UI: Validate scope and execute
      UI-->>H: Observed state or rejection
    end
  end
  H-->>Reader: Answer or verified action receipt
```

[Loop](../src/lib/echo/agent.ts) · [Context](../src/lib/echo/context.ts) · [Editor](../src/lib/echo/editor.ts) · [Policy](../scripts/echo/policy.py) · [Provider](../scripts/echo/model.py) · [Transport](../scripts/echo/server.py)

浏览器端按职责分为以下模块，都在 `src/lib/echo/`。

| 模块 | 职责 |
| --- | --- |
| `agent.ts` | 唯一的执行循环、跨页续接、停止条件 |
| `registry.ts`、`tools.ts` | 本页可用工具及其执行函数 |
| `page-state.ts`、`selection.ts`、`page.ts` | 读取页面事实、正文选区和落点 |
| `run.ts`、`run-facts.ts`、`receipts.ts` | 运行记录、授权判断、请求大小、回执文字 |
| `context.ts`、`transport.ts`、`demo.ts` | 对话压缩、本机请求、离线演示 |
| `editor.ts` | 唯一的编辑工具，负责定位、整批提交与撤销 |
| `edit-rules.ts`、`edit-render.ts`、`edit-style.ts`、`edit-correction.ts` | 编辑取值规则、安全节点、样式校验、单次格式修正 |

当前页面、选区、对话摘要与本轮请求分别提供。语音编辑每次需使用 Echo 或艾可前缀。临时编辑可以撤销，原始 Markdown 保持不变。没有固定四轮上限，任务仍受超时、停止和重复调用保护。

Voice recognition runs locally when configured. Echo may send text, selected passages and page context to the configured model. The text benchmark excludes speech recognition.

## 04 / Trust boundaries

```mermaid
flowchart LR
  A[Public hosting] --> D[dist only]
  L[Local preview] --> B[Reader in browser]
  L --> U[Authenticated admin]
  U --> X[Local statistics and moderation]
  U --> K[Session model settings]
  B --> P[Loopback Python service]
  K --> P
  P --> M[DeepSeek API or configured model]
  style U fill:#b45309,color:#fff
```

Echo 的系统提示词和工具清单只存在于 [服务端](../scripts/echo/policy.py)。浏览器只能提交模式、工具名和对话记录。系统消息、自带的工具定义、未知工具、当前模式不允许的工具，以及不成对的工具结果都会被拒绝，不会发给模型。

服务端不能证明浏览器所述内容属实。页面正文、历史和工具结果仍是不可信数据，编辑模式也由页面根据本句是否获得授权来声明。实际的编辑范围仍由页面执行前校验，改动只影响当前页面显示。执行循环及其纠错提示目前留在浏览器，迁移到服务端是独立的后续工作。

在可信单用户电脑初始化 [本机后台](local-admin.md)。请勿公开预览端口。静态托管不包含后台、Echo 服务、语音权重或管理员密码。自托管前先核对 [deployment guide](deploy.md)。
