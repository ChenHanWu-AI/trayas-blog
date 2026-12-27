# 单一核心与独立站点 / One core, separate sites

## 版本与边界

- main 是公开稳定线，dev 是本地集成线。新功能从 dev 建 feature/名称 分支，经本地回归、独立审计、复核变更后再合入 dev。版本标签只打在批准发布的 main 提交上。不要修改 origin、改仓库名、重写历史或强推。
- 发布 GitHub、更新官网分别授权。不要把私有目录提交到任意公开分支。开发期允许脏树模拟，receipt.json 的 dirty 为 true 时禁止作为发布依据。发布前在干净检出重新构建，核对 base、source_sha256 和各文件 SHA-256。构建记录只存于站外。
- Keep public examples in Git. Build the live profile in a new sibling directory, never in the checkout. Review the receipt, compare the previous output and require explicit authorization for each release. Never deploy an Astro dev server or a whole build workspace.

## 目录与日常操作

| 位置 | 用途 |
|---|---|
| 开源仓库 | 唯一维护的 Astro 模板、搜索、工具、后台、测试、示例文章 |
| ../trayas-private | 可信的站点专属内容，单独备份，不上传 |
| ../trayas-runtime | 每轮使用新的子目录。数据库、日志和模型再单独存放，远离 dist |
| 旧官网本地目录 | 迁移前的只读参照，旧发布流程保持原样，切换前不要并行编辑两套内容 |

私有目录结构如下。

- site.json 仅放公开元数据。name、url、author、logo、zh、en 为字符串，可选 authorEn、organization。logo 可为空。comments 开启同源 Artalk，analytics 启用原有 /hit 统计上报，webmcp 控制浏览器工具注册和发现说明。公开导航目录仍供站内功能读取。配置不含任何密码。
- content/blog 与 content/en/blog 按栏目和 slug 配对。双语同发同撤，按 data/tag-pairs.json 维护标签。内置系列使用 data/claude-code-series.ts，其他系列用 data/series/<id>.yaml（私有构建不会混入开源示例大纲），方案使用 data/solutions 和 data/solution-taxonomy.yaml。修改文章只改这个私有目录，开源版继续保留示例。不要在模拟工作区运行写作命令后把临时副本当作正式稿。
- pages 和 pages/en 放 about、privacy、contribute 的 Astro 页面。它们和系列数据属于可执行代码，只接收可信维护者提供的文件。assets 放图片、品牌和字体。verification/BingSiteAuth.xml 只随对应私有站点生成，禁止加入开源仓库。独立站点自行管理域名验证。
- Echo 仍为本机能力。专用开发站设置 TRAYAS_ECHO=0 可关闭访客助手。语音依赖本机模型，MCP 通过独立进程按需启动。正常静态站不包含本机助手、管理模板、数据库或模型。详细步骤见 [本机管理](local-admin.md)。

## 本地验证

CI 使用 Node 22.24.0、Python 3.11、beautifulsoup4、Playwright 及兼容浏览器。首次开发运行 `npm ci` 与 `npm --prefix packages/mcp-server ci`。从开源仓库根目录执行下面的检查。类型、格式、命名及其覆盖边界见[工程质量基线](quality.md)。

~~~text
npm run quality
npm run check
npm run guard
npm run test:admin
npm run test:skills
python -B scripts/test_series.py
npm --prefix packages/mcp-server test
python -B scripts/test_search.py
python -B docs/benchmarks/check.py
node --experimental-strip-types --test scripts/echo/test_run_facts.mjs
python -B scripts/check_readers.py
python -B scripts/echo/test_transport.py
python -B scripts/echo/test_policy.py
python -B scripts/echo/test_model.py
python -B scripts/echo/test_roundtrip.py
python -B scripts/echo/test_dynamic.py
python -B scripts/test_starter.py
~~~

完整浏览器检查包含生产适配器双路由验收，以及 Echo 调用校验、提交回执、重画和模型输入对照。单独复核后台可运行 `python -B scripts/echo/test_production.py --browser`。静态发布内容不包含后台。各项预期见[质量基线](quality.md)。

`check_readers.py` 读取当前构建。`test_series.py` 与 `test_starter.py` 各自创建临时站点，独立生成测试文章和 dist。前者覆盖发布、撤稿、恢复和重复评论键。后者构建样稿并运行 WebMCP 和 Echo 后台、模拟语音、回执交付与编辑恢复。可设置 `PUBLIC_ECHO_PORT` 选择一对空闲端口，后端使用前一个端口。WebMCP 验收使用 `BROWSER_CHANNEL=chrome`，需预先安装支持该 API 的浏览器。

Echo 测试使用隔离数据库，默认占用 48772、48773。端口被占用时换一对空闲端口，不要中断正在使用的服务。guard 检查工作树、暂存快照和静态包，匹配常见凭据、私有数据文件及本机路径。仍需人工检查历史、文章授权与图片内容。CI 中的站点检查针对当前检出的内容，交互测试使用本地示例，不连接线上站点。

~~~text
npm run build:profile -- ../trayas-private ../trayas-runtime/NEW_BUILD
python -B scripts/compare_profile.py OLD_DIST ../trayas-runtime/NEW_BUILD/dist
~~~

每次选择不存在的新目录。脚本用 npm ci --offline，需已预热缓存。它在仓库外复制核心与专属内容，构建并校验 Sitemap、双语链接、RSS、全文、阅读器、评论键、MCP 和静态包。对照旧站验证既有路径、标题锚点及语言互链。主动撤稿需人工审核差异。MCP 从新目录读取同一版索引，使用前单独安装 packages/mcp-server 的锁定依赖。旧配置或索引不要混用。

## 生产后台适配

scripts/echo/production.py 是独立的回环服务，默认端口 48779。只供现有 HTTPS 反代接入。与开发预览相互独立。只开放管理面板、概览、评论与报告，禁用本机 Echo 设置，避免线上请求访问访客的本机端口。

| 运行时参数 | 说明 |
|---|---|
| TRAYAS_ORIGIN | 与反代一致的 HTTPS 源，无末尾斜杠 |
| TRAYAS_DIST | 当前静态目录，读取 search-index.json 判断文章发布状态 |
| TRAYAS_STATS_JSON | 站外聚合快照，保留既有 /hit、日志解析、AI 爬虫规则与定时任务 |
| TRAYAS_ARTALK_DB | 站外只读 Artalk 数据库。站点须独享评论键范围 |
| TRAYAS_MODERATION_PORT、TRAYAS_MODERATION_KEY | 既有本机审核桥，需支持 approve、pin、delete、restore |
| TRAYAS_ADMIN_USER、TRAYAS_ADMIN_PASSWORD | 从服务环境提供登录凭据，禁止写入仓库或构建参数 |
| TRAYAS_ADMIN_PORT | 可选本机监听端口 |

仅将 /admin/、/admin/stats、/admin/comments、/stats/ 转发给该服务。反代保留 Host、Origin、Authorization 和 X-Trayas-Comments，关闭缓存。保留静态 /webmcp.json、/artalk/、/hit 及原有登录边界。先在隔离环境验证与现有代理、快照格式和审核服务兼容，再单独申请上线。不要在真实评论上跑写入测试。

## 回滚

旧代码、上一份 dist、私有内容与运行数据分开备份。先验证旧版本的配置、路径和数据兼容性。回退静态文件和对应后台版本，保留新增评论，禁止覆盖当前数据库。任何远程变更需要另外授权。源码备份脚本要求干净工作区，见本机管理手册。
