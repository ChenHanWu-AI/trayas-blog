# 本地管理后台 / Local administration

安装 Node 22、Python 3.10+ 和项目依赖后，从仓库根目录运行 `python -B scripts/echo/preview.py`。首次打开 [本机后台](http://127.0.0.1:48773/admin/)，为 admin 设置至少 12 位的独立密码，再用同一账户密码登录。Echo 设置只对管理员开放。前台没有设置入口，管理页面不挂载 Echo 或 WebMCP。

Use a trusted single-user computer only. Run `python -B scripts/echo/preview.py` and immediately visit the local dashboard above. The first local visitor can set the admin password for this process. Use a separate password and never expose either port. Stop the launcher with Ctrl+C. Dashboard credentials and the model key expire on exit. Static builds contain neither the dashboard nor its API.

## Echo 模型连接

默认使用 DeepSeek，填写密钥即可。管理员也可以改用 OpenAI 或其他 OpenAI 兼容接口。

- DeepSeek 和 OpenAI 使用固定的官方地址。其他接口须填写 HTTPS 地址，本机服务可用 HTTP。地址不能带账号、参数或片段，服务端不跟随重定向。
- 密钥留空会沿用当前密钥。接口地址改变时必须重新填写，旧密钥不会发往新地址。密钥不回显，也不写入磁盘。
- 地址、模型名称和密钥都只保留在服务进程内。重启后恢复 DeepSeek 默认配置。环境变量 DEEPSEEK_API_KEY 只用于 DeepSeek 默认地址。
- 前台只显示当前服务商类别，不显示地址、模型名称或密钥。
- 自动测试使用本机模拟服务验证请求格式，没有调用真实的 OpenAI 或第三方接口。不同模型的工具调用能力差异较大，换用后需自行验证。

DeepSeek is the default. An administrator can select OpenAI or another OpenAI-compatible HTTPS endpoint. Changing the address always requires a new key. All model settings expire when the service exits. Only request formats are tested for other providers, not answer quality.

## Echo 语音热词

在本机后台「Echo 设置」的模型配置下方，可启用热词、修改词表、关闭热词。使用逗号或换行分隔，单词最多 64 个字符，输入总长 240 个字符。保存后下一段音频生效，不需要重填模型密钥。启用时使用本机 Fun-ASR Nano，关闭时回到 SenseVoice。未安装 Nano 时仅可编辑备用词表。不要把私密信息放进热词。词表会影响转写，转写结果可能随问题发送给配置的模型。

管理员通过既有的设置接口读取和保存词表，前台不提供编辑入口。热词和开关以明文保存在 TRAYAS_DATA_DIR 下的 echo-hotwords.json，默认位于用户目录的 .trayas-blog 下。不会写入模型密钥。不需要热词时取消勾选并保存。清空内容并关闭即可同时清除保存的词表。仅用于本机预览，和独立的 ASR 对比页分开管理。

## 启动与配置

- 仅信任单人本机环境。首次设置由第一个本机访问者完成。共享电脑请预先通过进程环境提供 TRAYAS_ADMIN_PASSWORD，禁用首次设置。不要在仓库、前端环境变量、命令历史或文档中填写密码。关闭所有浏览器窗口可清除浏览器缓存的 HTTP 登录状态。
- 启动器同时运行 48773 的博客和 48772 的模型服务。要加载语音，在启动器后追加 `--asr ASR_DIRECTORY --r4 R4_DIRECTORY`，模型文件、依赖见 [Echo](echo/README.md)。启动器默认不继承云端密钥。可用后台设置、替换、清除。保存只校验格式，调用模型可能产生费用。
- 分开启动时，两个进程须提供相同的 TRAYAS_ADMIN_PASSWORD 和可选的 TRAYAS_ADMIN_USER。没有配置密码时单独启动的开发站关闭管理入口。服务只绑定本机。不要反向代理到公网。
- TRAYAS_DATA_DIR 指向仓库外专用目录，默认用户主目录下的 .trayas-blog。SQLite 文件 dashboard.sqlite3 保存本地评论和最近七个自然日的统计。不同站点请使用不同目录。停服后单独备份数据库，不要上传到 Git。
- TRAYAS_STATS=0 停止新访问记录。仅统计成功返回的站内 HTML 页面请求，排除后台和静态资源。北京时间按日、小时聚合。UV 以七天浏览器标识估算。来源只保留外域主机名。爬虫按请求标识分类，AI 代读不能证明引用。概览每分钟刷新，完整报告在 /stats/。
- 本地评论默认开启，中文和英文按规范文章共享 commentKey。审核前不公开，后台每 15 秒刷新，可按文章、昵称或正文查询。文章撤稿后对应记录退出管理范围。恢复评论保留原审核状态，删除会取消置顶。
- 选择自托管 Artalk 时，在 site.config.mjs 开启 comments，提供本地 TRAYAS_ARTALK_PORT、站点专用 TRAYAS_ARTALK_DB 只读数据库路径。写操作还需要独立的本机审核服务及 TRAYAS_MODERATION_PORT、TRAYAS_MODERATION_KEY。该服务需兼容 POST /approve、/pin、/delete、/restore 和 X-Admin-Key，成功返回 ok 和 changed=1。普通 Artalk 安装不自带这个适配接口。未配置时不要打开该选项。默认 SQLite 模式不需要外部服务。

## 验收与备份

开发服务和生产适配器共用 `scripts/echo/admin.html`。本机专属的菜单、在线状态、设置区与事件绑定依次放在 `local:menu`、`local:status`、`local:panes`、`local:bindings` 成对标记内。新增本地表单时，其事件和请求也要放在本地绑定区。保留单一脚本的 nonce 占位符。生产适配器遇到缺失、重复或错序的区块会停止提供该模板。

- `python -B scripts/echo/test_production.py --browser` 使用隔离的生产适配器响应和浏览器验证脚本许可、统计、评论、说明以及手机布局，不连接线上后台。

- `python -B scripts/echo/test_storage.py` 检查日期、去重、评论范围和 Artalk 临时库。
- 停止预览并释放两个端口后，使用默认示例配置运行 `python -B scripts/echo/test_dashboard.py`。需要 Playwright，可设置 BROWSER_CHANNEL=msedge。使用临时库与临时密码，覆盖前台、后台和 Echo 模拟响应。不需要真实模型密钥。
- `npm run check` 验证静态发布。普通 npm run dev 和静态构建都不提供后台。请勿上传开发目录。
- `python scripts/check_ai_citations.py ANSWERS_DIRECTORY` 按站点域名统计本地保存的回答链接。
- `python scripts/backup.py NEW_DIRECTORY` 仅在干净工作区运行。保存全分支 Git 备份、源码和手册，并用临时克隆验证。历史可能包含私密内容，归档仅供私用。


## Core workflow / 核心维护

[Shared core, private profiles and release checks / 统一核心、私有内容和版本验收](core-release.md)
