# Trayas Echo · 本地开发记录

分支 feature/trayas-echo，从 508ad7a 起步。默认开发与静态构建不加载 Echo。下列本地预览接入真实的双语页面和工具，原有 WebMCP 对外接口保持不变。本文旧探针记录只用来追溯早期设计。

## 页面编辑

本机 S2–S4 维护分支为 `feature/reading-catalog`。见 [页面观察、独立批注与浏览器回执](patch-lab.md#s2-当前呈现和原文)。Echo 优先读取当前呈现，公开 WebMCP 仍读原文。先在本机试用，真实模型与离线模拟分开记录。下文旧分支、端口和实验仅用于历史追溯。

[单入口、可逆页面编辑与回归](patch-lab.md)。本机预览里，每句语音编辑都先说“Echo”或“艾可”。比如“Echo，把这两个词换成中文”，接着说“Echo，再加粗”。询问含义、搜索、导航和切换语言可直接说，普通语音仍经过 R4。文字编辑无需前缀，撤销和恢复按钮可离线使用。

## Windows 本地语音启动

<a id="voice-setup"></a>

### 从 GitHub 下载后启动 / Voice setup

1. 在仓库根目录用 Node 22 和 64 位 Python 3.11 运行 `npm ci` 与 `npm run echo:setup`。首次安装需联网，预留约 5 GB。R4 判断语音是否面向助手，SenseVoice 把音频转成文字。两者都在本机运行。
2. 需要热词时执行 `npm run echo:setup -- --hotwords`。准备好后运行 `npm run echo:start`。打开 http://127.0.0.1:48773/admin/ 设置本机密码和 DeepSeek 密钥，回到首页点 Echo 授权麦克风。按 Ctrl+C 停止。自由问答需要联网并可能产生费用。
3. 默认缓存位于用户目录的 `.trayas/voice-v1`。可用 `TRAYAS_VOICE_DIR` 指定仓库外的专用目录，安装与启动保持一致。下载失败可将 [R4 压缩包](https://github.com/ChenHanWu-AI/trayas-blog/releases/download/echo-r4-v1/trayas-r4-v1.zip) 原名放在缓存根目录，将 [SenseVoice](https://huggingface.co/csukuangfj/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17) 的 model.int8.onnx 和 tokens.txt 放入 asr 子目录，再运行安装命令。安装会核验文件 SHA-256。Python 依赖仍须可安装。

The installer caches models under `~/.trayas/voice-v1`. Set `TRAYAS_VOICE_DIR` consistently to use another private directory. R4 is a fine-tuned [MacBERT](https://huggingface.co/hfl/chinese-macbert-base) classifier distributed with its Apache 2.0 license. Speech models are separate upstream downloads. Review their terms before use. Local recognition works without a cloud key. Free-form requests use DeepSeek.

已有独立训练环境的维护者仍可运行 `./scripts/echo/start-local.ps1`。默认网页 http://127.0.0.1:49583/ ，后台 /admin/#echo，语音端口 49582。可用 -Port、-Python、-Asr、-R4 覆盖路径和端口。启动前关闭同端口旧实例。密钥只在后台填写，服务重启后需要重新配置。

## 本机语音热词

与管理员模型设置共用鉴权，见[本地后台说明](../local-admin.md)。从仓库根目录运行：

    python -B scripts/echo/preview.py --asr ASR_DIRECTORY --r4 R4_DIRECTORY

ASR_DIRECTORY 根目录放 SenseVoice 的 model.int8.onnx、tokens.txt 和 lib。若还包含 sherpa-onnx-funasr-nano-int8-* 子目录及三个 INT8 模型 encoder_adaptor、llm、embedding 和分词器目录（含 vocab.json 与 merges.txt），启动时也会加载 Nano。已用 sherpa-onnx 2.0.4 验证。新配置在有 Nano 时默认启用基础词并合并动态热词，支持每次识别通过 stream.set_option 单独设置。只启用一条解码路径，之后仍走 R4。两套模型驻留内存，首次加载较慢。

测试用 python -B scripts/echo/test_dashboard.py 验证后台。可选本地音频测试 test_hotwords_audio.py 需要本地同级 Echo-ASR、echo-training-r4 和现有测试音频，不会调用云端。模型与音频不入库。测试预览副本使用其他端口时以实际地址为准，正式开发启动器仍使用 48772/48773。

## G4 · 本地候选版本

[改进、逐题实验与限制](G4.md)。新增工具时同步核对工具说明、运行状态分类及中英文测试。诊断回放保留已知误停，不能用来估计真实模型准确率。

## G3 · 阅读上下文

构建时从公开文章生成标题、栏目、系列、章节号、方案 ID、文章 ID 与摘要（最多 320 字符）。运行时单独读取视口小节和页面滚动百分比。滚动位置仅供参考。选区在正文边界内时附带最多 800 字符选文、起始段落片段（最多 500 字符）和所属小节。正文之外的选区不发送。在本页按容量保留对话，换选区移除旧回答，保留过往问题供辨认明确偏好。需要更多资料时沿用现有目录和正文工具。

Echo remains opt-in for local previews. A model request can send this reading context to the configured provider. Page titles, visible headings and selected passages have separate fields. Browser tests use simulated responses and verify the request payload, not answer quality.

## G2 · 开源版本机联调

仓库根目录运行 `node scripts/echo/dev.mjs`，访问 [本地首页](http://127.0.0.1:48773/) 或 [示例文章](http://127.0.0.1:48773/harness/agent-runtime/)。固定使用 127.0.0.1，不能改成 localhost。单独运行前端即可用左下角 Echo 的两个预设试跑。它们真实执行搜索、打开文章、进入标签目录和切换语言，不调用模型。需要 Node 22 和已安装的项目依赖。示例站生产地址仍为 example.com。

### 本地管理后台

启动本机预览后，打开 [Trayas 后台 → Echo 设置](http://127.0.0.1:48773/admin/#echo)。管理员请使用[本机后台启动器](../local-admin.md)，设置入口仅在后台。前台 Echo 不显示设置链接，管理页面不运行助手。入口只在专用开发预览中注册，不属于 Astro 的发布路由。原本机地址 48772/settings 会跳到这里。勿将开发端口转发至公网或共享网络。

- **概览** 从本机 /webmcp.json 读取中英文公开文章、栏目、方案数量。与官网运维数据相互独立。
- **Echo 设置** 显示本机转写、R4 和模型连接状态，可更换服务商、接口地址与模型，见 [模型连接](../local-admin.md#echo-模型连接)。保存、更换和清除都由本机语音服务处理。页面和标签页间的通知不包含密钥。已打开的博客收到通知会停止当前收音和任务，重新读取状态；若浏览器不支持 BroadcastChannel，请刷新。重新点击 Echo 才会打开麦克风。
- **说明** 解释本地数据、离线试跑和密钥生命周期。本地统计、爬虫报告和评论独立存储。

### 可选的本地服务

以下为分开启动方式。如果已使用启动器，请勿重复启动。分开启动要使用相同的管理员环境配置。在另一个终端启动一个服务，再刷新网页。以下命令二选一。换模式先在原服务终端按 Ctrl+C。只绑定 127.0.0.1:48772，限制来源为上面的开发页。

~~~powershell
# 文字输入和云端规划，按终端提示输入，勿把密钥写入网页、源码、命令行或日志
python scripts/echo/server.py --ask-key

# 本机语音实验环境，权重和依赖均在仓库外。其他电脑应改为自己的路径
..\echo-training-r1\venv\Scripts\python.exe -B scripts/echo/server.py --asr "$env:TEMP\trayas-echo-asr01" --r4 ..\echo-training-r4\pro-trained
~~~

服务启动后，打开 [Echo 本地后台](http://127.0.0.1:48773/admin/#echo)，用密码框填写或更换密钥，点击“保存并启用”。清除后即可恢复固定步骤试跑。网页提交的值只保留在后端进程内存，不回显、不写入仓库，不要让浏览器保存。配置状态不代表鉴权和额度已验证。若用环境变量启动服务，重启会重新读取该值。

第二条默认只在已有 DEEPSEEK_API_KEY 时启用云端。也可加 `--ask-key` 临时输入。服务端使用标准库发起模型请求。语音另需 numpy、torch、transformers、sherpa-onnx，ASR 目录含 model.int8.onnx 和 tokens.txt，R4 目录含本地分词器和二分类 safetensors 权重。没有自动下载。不要把模型、开发服务、录音或实验日志放入 public。

启用语音后点 Echo 开始收音，停顿约一秒提交，再点停止。仅在主动点击时申请麦克风权限。同页执行时继续转写，最多排队两条指令，等待超过 30 秒需要重说。说“停止监听”、点击停止或关闭面板都可以结束。无云端时显示转写、分数、阈值和判定，操作按钮另行执行固定演示。有云端时通过 R4 的语音和手动提交的文字会发送给所配置的模型服务，默认是 DeepSeek，可能产生费用。音频仅发到本地，文字、公开正文选区、可见片段、最近对话和工具返回可能发给云端。不要输入私密信息。Echo 发起站内跳转时释放旧音轨，沿用 20 秒内有效且经落点校验的任务，在前台、已有授权且服务就绪时自动续听。页面切换期间不能录音，未执行的排队指令不会跨页带入。手动刷新、普通导航、切到后台或更换配置会停止收音。浏览器阻止恢复时请点 Echo 继续。可在本地预览开启时运行 python -B scripts/echo/test_voice.py，使用模拟音频帧和模型回复验证连续监听。

### 数据流与验收

1. SearchModal 在本机专用开发模式加载 src/lib/echo/client.ts。普通浏览器和 WebMCP 使用 webmcp.ts 的同一组工具、目录白名单和搜索结果。无须启用浏览器实验开关。首页 7 个，普通文章 13 个，系列页中的章节 14 个。
2. voice.ts 按说话开始时的页面、近期交互与选区时间选择阈值。框选仅取正文标记之间至多 800 字符。已完成的问答存在本页内存，关闭面板清空。接近容量上限时可额外请求一次无工具摘要，见 [压缩与回归](patch-lab.md#s5-上下文)。手动文字不经过 R4。
3. g2.ts 按工具调用继续，正常文本结束本轮，用户可补答。整项任务含跨页共用 45 秒，重复无进展时停止重试。每轮只接受一项操作，切语言核对 expectedPage。前置不明的处理依靠提示和已有状态检查，仍可能发生部分执行。禁止将合成实验的 276/280 当作此版本准确率。
   [诊断、回执与精确撤销](patch-lab.md) 说明如何按请求编号对照本机服务和浏览器记录。工具已生效时，最终回复中断不会重放操作。更新 Python 服务后需重新启动本地进程才能加载新的诊断及统一输出上限。
4. 跨页前用当前标签页 sessionStorage 保存本次请求和预期地址，下一页读一次并移除。仅允许 20 秒内、地址和语言一致的正常导航续跑，刷新、后退或地址不匹配就停止。片段定位还需当前小节与目标标题位置一致。若导航中断，残留记录下次加载时失效检查，关闭标签页可清理。
5. 先停止预览，再运行下列检查。前两项覆盖本地存储和隔离环境下的后台与真实网页操作，不需密钥、不访问云端。其他项针对正常构建。发布另行审批，开发服务不具备公网访问控制与费用治理。

~~~powershell
$env:BROWSER_CHANNEL = "msedge"
python -B scripts/echo/test_storage.py
python -B scripts/echo/test_dashboard.py
npm run check
python scripts/test_webmcp.py
python scripts/test_search.py
python scripts/probe_echo.py
~~~

### 首轮本地联调记录

- Edge，1440 和 390 像素宽。固定模型响应驱动实际站内工具。覆盖中英首页预设操作、选区与追问、目录边界、重复调用、末轮收束、错误页面、失效续跑、系列小节和语言往返。正常构建同步复核 14 个 WebMCP 工具。视口模拟不代表手机真机。
- 同一条既有合成录音“那为什么还得这样？”通过虚拟麦克风送入页面。首页 1.5% 低于 85%，正文框选后约 100% 高于该话术的特殊阈值 0%。仅能证明这条样例的分类流程。
- 历史 G2 输出单独回放到本地页面。116、119 到达 /en/tags/。235 仍自选 /harness/，243、247、255 仍打开 /about/。现有前置页校验不能阻止模型遗漏用户对浏览器操作的要求。历史输出固定，未重新请求模型。真实使用前应另测前提缺失与明确允许降级两种相反情形。
- 没有调用付费模型、没有验证实时语义决策、解释正确率或真人语音成功率。复测使用的个人实验数据与模型不入仓库。

## 早期交互约定（部分已调整）

- 左下角单按钮，用户按下才收音。讲解时再次点击立即停止生成、清空播放队列。桌面留白显示同步短句，窄屏用字幕。无聊天列表。
- 先判断 Action 或 Explain，再检查参数。明确导航指令优先走本地工具，即使存在选区也能操作。无有效引用时请求讲解，直接提示先框选，不发模型请求。
- 在按钮抢焦点前捕获正文选区。保留原文，只压缩背景。追问沿用当前引用，换选区重置引用，按文章与语言隔离，空闲 30 分钟失效。
- 站内调用复用工具函数，外部继续通过 WebMCP。默认关闭模型能力。站长密钥仅在后端，先落实限流、预算和停止开关，再开放模型请求。

## 复现基线

使用内置示例，在仓库根目录执行 PowerShell 命令。

~~~powershell
$env:BROWSER_CHANNEL = "msedge"
npm run check
python scripts/test_search.py
python scripts/test_webmcp.py
python scripts/probe_echo.py
~~~

Node 22.12.0，Edge 159。本地构建 44 页，检索测试 18 项、浏览器用例 115 项通过。启用实验能力的独立测试中，中英文、1440 和 390 宽度各通过 14 个 WebMCP 工具。

普通浏览器探针在两种语言、两种宽度、文章和系列阅读器共 8 个组合通过。通过 Range 模拟整段选择，验证正文标记和选区文本快照。检测到识别和合成 API，未检测到 WebMCP。测试不录音、不播放、不调用模型。接口存在不能证明识别成功或发音质量。窄视口不能替代手机真机。

## 后续独立验收

1. 实测按住说话与松开发送、拒绝权限、无语音接口降级。记录中英文识别结束、模型首字、首音、打断的 P50 和 P95，区分模拟与真实请求。
2. 使用模拟事件验证光球和留白字幕。检查正文、目录、移动端和键盘焦点。
3. 实测拖选半句、跨段、代码、触屏长按、点击按钮后的引用与取消。禁止读取导航、评论和输入框。
4. 接入语音队列、双意图与共享工具。分别验证有无 WebMCP 时的站内行为。
5. 接入网关、流式讲解、临时记忆和跨页恢复。逐步测试异常与成本，最后再做完整回归。

## 01 · 语音可行性记录

在 Windows、PowerShell 7、Python Playwright 和桌面 SAPI Huihui / Zira 语音包环境下，从仓库根目录运行。该探针与网站独立。使用临时 WAV 和浏览器虚拟设备，不采集物理麦克风，不需要模型密钥。浏览器识别服务可能将固定合成短句发送给供应商。

~~~powershell
$env:BROWSER_CHANNEL = "chrome"
python scripts/probe_echo_voice.py
$env:BROWSER_CHANNEL = "msedge"
python scripts/probe_echo_voice.py
~~~

每种语言连续朗读 5 次。下表为提交朗读到浏览器触发 start 事件的毫秒数。P95 使用最近秩，在 5 个样本中等于最大值。无头环境无法测量扬声器实际首音、音质或停止出声时刻。

|浏览器|语言|启动 P50|启动 P95|拒绝权限|虚拟设备识别|
|---|---|---:|---:|---|---|
|Edge|中文|409.4|1807.9|not-allowed|network|
|Edge|英文|241.6|677.9|not-allowed|network|
|Chrome|中文|250.6|1454.3|not-allowed|empty|
|Chrome|英文|249.1|775.7|not-allowed|empty|

Edge 首轮在 start 时立即取消。后续探针改成延迟 150 ms，Chrome 中英文各 5 次均清空播放状态，cancel 调用 P95 分别为 0.4 和 0.2 ms。两款浏览器模拟缺少识别接口时都进入 text-only 分支。此处仅验证探针逻辑，尚未实现产品界面。

按下按钮开始识别，最多等待 2.2 秒后松开。每语言每浏览器一次。empty 表示结束时没有转写，network 表示浏览器报告网络错误。进程正常退出只表示探针执行完成，必须查看 synthetic 字段；只有 match 才表示识别到指定短句。当前未获得有效转写，无法计算识别延迟。不能推断真实设备一定会失败。

下一步先做单按钮和按需出现的单行文字输入，保留点击朗读与停止。语音识别待前台真人授权测试。模型网关未接入，本机未配置 DEEPSEEK_API_KEY，DeepSeek 首字及端到端首音未测。密钥仅允许由未来服务端读取。

### 01 补测 · 独立 ASR 对照

Chrome 虚拟麦克风 → getUserMedia → Web Audio 16 kHz 单声道 → 临时 NumPy 波形 → sherpa-onnx 2.0.4，CPU 3 线程，SenseVoice INT8，显式 zh/en。模型来自 [sherpa-onnx 发布包](https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17.tar.bz2)。模型、依赖和一次性实验脚本位于本机临时目录 trayas-echo-asr01，未打包到站点。原生识别探针不包含本实验。

首次固定短句都丢了开头。增加 1 秒前导静音并延长采集后，中文命中「打开文章」，英文一次全静音却返回 I。英文允许虚拟设备循环供音后得到 Open the article。两种成功波形各重复解码三次，中文 135/142/108 ms，英文 171/203/121 ms。仅测 decode 阶段附近的本机耗时，不含模型加载、采音、网络。非六条独立语料。多项条件同时变化，尚未定位丢字根因。

演示前必须等设备就绪再提示开口，静音与空结果禁止触发操作。仍需统一条件下的真人短句、噪声、打断和端到端延迟测试。云端候选为千问实时 ASR 与实时 TTS，尚未实测。


## Core workflow / 核心维护

[Shared core, private profiles and release checks / 统一核心、私有内容和版本验收](../core-release.md)

## 动态栏目与本地预览

Echo 每次新请求带当前语言栏目目录。系列和方案仍按需读取。开发预览语音请求用 X-Echo-Hints 附带公开标题、小节、系列、标签及栏目名，不含选区正文。启用 Nano 热词后优先使用后台保存的词，逐条补充并去重，总计最多 240 字符。自动词仅本次识别使用，不写入后台。关闭后沿用 SenseVoice。

在开源版根目录沿用原 preview.py 启动方式。可选设置 PowerShell 环境变量 $env:PUBLIC_ECHO_PORT="49283"，网页用该端口，语音用前一个端口，默认 48773 和 48772。请用空闲端口对，重启后刷新页面。不要从旧副本启动。回归检查用 python scripts/echo/test_dynamic.py、test_browser.py 与 test_voice.py，后两项对接同端口的本地 dev.mjs，使用模拟模型。
