# Echo · 150 scenarios / 文字链路实测

下文保留早期快照成绩。第三阶段另做了[同题三轮对照 / Stage 3 results](../echo/stage3-regression.md#live)，两次实验的评分口径有差异。

[问题与预期](plan.csv) · [320 次运行](runs.csv) · [分类成绩](summary.csv) · [配对](pairs.csv) · [改善与回退](changes.csv)

![Task outcomes](results.svg)

**139/150** first attempts · **27/30** held out · **1.52 s** median scenario duration.

本地开发快照 New 使用更新前已启动的 Python 服务。此成绩描述当时的实验条件。2.0 发布包已更换后台路径，尚未在重启后的后端上复跑云端全套。

The six browser versions shared one site, search index and running Python service. Sequential, interleaved text runs with DeepSeek bypassed ASR and R4. Each scenario started clean. This measures the development snapshot before the backend restart. Ten scenarios include injected faults. Regular requests passed 129/140. The holdout includes paraphrases.

| Task | First pass | Task | First pass |
|---|---:|---|---:|
|Navigation|12/12|Multi-step|14/15|
|Explanation|11/15|Page facts|12/12|
|Search|12/12|Page edits|18/18|
|Undo|8/10|Short conversations|15/15|
|Clarification|12/12|Unsupported actions|6/8|
|Instruction isolation|9/11|Injected faults|10/10|

### Action ≠ delivery

首跑 189 轮，动作正确 183，界面正确 187，回答符合预定要点 181。未检测到实际误编辑，有两次错误导航。#15 已到达目标页但界面替换了正确回答。#91 错误的样式和撤销请求被拒绝。评分结合规则与人工复核，未逐句核验所有附加事实。#15、103 起始语言已为英文，#129 未预置选区。

### Same requests, different snapshots

|Snapshot|Shared 12|Matched set|New on same set|Gains / losses|
|---|---:|---:|---:|---:|
|Pre · before editing|8|24/32|26/32|5 / 3|
|S4.5|9|21/25|23/25|3 / 1|
|S5|5|18/27|25/27|7 / 0|
|Input|9|19/22|20/22|2 / 1|
|Final|9|22/26|22/26|2 / 2|
|New|10|—|—|—|

Only the 12 common tasks support a six-way comparison. Each matched set adds different specialist tasks. New tied Final overall. Small samples and single-run differences limit causal conclusions.

### Recount / 复核

Run `python -X utf8 docs/benchmarks/check.py` from the root. It recomputes totals from saved judgments offline. The 320 runs include repeats, 392 input turns, 679 model requests and 12 local fault injections. New passed all three runs of each of #6, 44, 56, 110 and 125. Repeats do not inflate first-pass scores.

plan.csv 的 > 分隔各轮，+ 表示新增内容，开头的单引号用于表格安全。共享的是题目、结果和统计，未公开请求正文、私有录音或个人环境。无法仅凭这些表重建所有旧版模型响应。

## Earlier experiments / 演进

|Stage|What changed|Original measurement|
|---|---|---|
|R1 → R2 → R3|语音文本放行模型|各自千题 89.6%、95.4%、98.1%|
|R4|博客场景适配|另一组 160 题 87.5%|
|D1 / D2 / D3|提示、同轮意图、独立意图|各 33/34 页面行为|
|E1 → E5|工具描述、动态提醒与上下文|路径 106、140、138、143、145 / 150|
|F1 → F2|工具边界与校验|路径 139 → 148 / 150|
|G1 → G2|模拟多步与目标校验|253 → 276 / 280|
|G3 → G4|页面观察、阅读上下文|451 → 458 / 520，误跳 3 → 14 / 259|
|S0 → S5|授权、观察、编辑、验证、压缩|见上方 S4.5、S5 同题对照|
|Input → Final → New|回执、变更身份和页面事实|见配对表|

These historical suites used different labels, scopes and builds. Do not join them into one accuracy curve. G4 improved total passes while increasing wrong navigations.

[Routing](../echo/routing/README.md) · [Experiment notes](../echo/G4.md) · [Editing](../echo/editing.md) · [Build capacity](../capacity-test.md)
