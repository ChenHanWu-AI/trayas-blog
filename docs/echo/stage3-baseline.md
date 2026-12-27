# 第三阶段基线 · 3.0

起点为 `cdb1474`，记录于 2026-12-27，分支 `refactor/echo-stage3`。后续每一步都与本页对照。此步不修改产品代码。

## 自动检查

环境为 Windows 10、Node 22.23.5、Python 3.13.1、Playwright 1.66.1 和 Chrome。CI 使用 Node 22.24.0 与 Python 3.11，两者不同，合并前仍以 CI 为准。

| 检查 | 结果 | 耗时（秒） |
| --- | --- | ---: |
| `npm run typecheck` | 0 错误，0 警告，3 条语音采集旧接口的弃用提示 | 14 |
| `npm run format:check`、`npm run lint` | 79 个文件通过 | <1 |
| `npm run check` | 构建 45 页，检索 20 项通过 | 8 |
| `npm run guard` | 通过 | 3 |
| `npm run test:admin` | 通过 | 3 |
| `npm run test:skills` | 6 组工作流通过 | 52 |
| `python -B scripts/test_series.py` | 发布、撤稿、恢复、评论键冲突通过 | 42 |
| `npm --prefix packages/mcp-server test` | 2 项通过 | 4 |
| `python -B scripts/test_search.py` | 115 个浏览器用例通过 | 16 |
| `python docs/benchmarks/check.py` | 已存记录复核通过 | <1 |
| `node --experimental-strip-types --test scripts/echo/test_run_facts.mjs` | 11 项通过 | <1 |
| `python -B scripts/check_readers.py` | 通过 | 1 |
| `python -B scripts/echo/test_transport.py` | 通过 | <1 |
| `python -B scripts/echo/test_dynamic.py` | 通过 | <1 |
| `python -B scripts/echo/test_voice_setup.py` | 2 项通过 | <1 |
| `python -B scripts/test_starter.py` | WebMCP 与 Echo 浏览器流程全部通过 | 109 |

耗时来自部分并行的单次运行，只用于估计等待时间，不作性能对照。

## 请求指纹

~~~sh
python -B scripts/echo/request_fingerprint.py
~~~

工具启动临时预览，用固定回复代替模型，记录中英文首页、文章页和系列章节共 6 页实际发出的系统提示词、工具定义、工具顺序、消息角色和请求字段。`scripts/fixtures/echo-request.json` 只存 SHA-256，不存原文。需要 Playwright 和兼容浏览器，可设置 `BROWSER_CHANNEL=chrome`，约 7 秒。

- 首页 8 个工具，文章页和系列章节 15 个，均含本机专用的 `edit_view`。6 页的系统提示词相同。
- 已验证能发现改动。临时改动提示词和 `get_sources` 的说明后，工具逐页指出两处变化并以非零状态退出，随后还原。
- 工具定义含示例站点的目录数据。替换示例文章或栏目后指纹会变，因此不加入 CI。
- 3.1 应保持指纹不变。3.2 起请求结构会按设计改变，届时改为在服务端发往模型的请求上比较，先核对差异，再用 `--write` 更新。

## 代码规模

| 文件 | 行数 |
| --- | ---: |
| `src/lib/echo/editor.ts` | 1057 |
| `src/lib/echo/g2.ts` | 1049 |
| `src/lib/echo/client.ts` | 560 |
| `scripts/echo/server.py` | 237 |

`server.py` 的 `decide` 目前原样转发浏览器提交的 `messages` 和 `tools`，这是 3.2 要收回的边界。

## 尚未建立

- **DeepSeek 150 题**　未运行。需要密钥、会产生费用，仓库也没有公开完整的运行器。历史成绩 139/150 来自更早的快照，不能当作 `cdb1474` 的基线。应在 3.2 之前由持有原测试环境的维护者在 `cdb1474` 上运行 3 遍。
- **真实延迟与请求次数**　P50、P95 随上述实测一并采集。
- **真实麦克风**　现有语音测试使用模拟输入。
