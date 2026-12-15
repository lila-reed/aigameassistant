# 《缺氧》AI 助理 · 从这里开始

先读[仓库约定](../../AGENTS.md)和[MOD 测试规则](../../mcp/oxygennotincluded/AGENTS.md)。先确认玩家这次要查日志、开发、参与训练还是操作游戏。历史授权、脚本和示例档名不自动沿用。

## 本轮接手点

助手已拆为独立本机服务。以下命令均在游戏助手目录执行，入口见[项目说明](../../README.md)。无需登录。各浏览器共享设置和训练记录，游戏现场按存档区分。首页「系统设置」管理服务商密钥、Agent 配置和联网搜索。

**2026-12-15 · MOD 0.34.0**　助手围绕玩家目标提供规划、建议、风险提醒和获准的重复操作。待机、辅助和训练可用。接管仍显示「建设中」。

- [训练模式](oni_helper.md#完成后的学习问答)用于完善文档库。讲解与实践验收后可追问和拟稿。玩家在「训练与评价」核准全文后直接新增或更新文档。可退回改稿。工程实践、实践续做和玩家直接委托默认允许操作游戏。每轮搜索上限在管理台设置，0 关闭联网搜索。可按档开启「知识库内容较少，优先考虑联网搜索」。全模式仅记录 Token 消耗。Codex SDK 主助手可在委托区设置上下文压缩阈值，在执行记录查看采样与申请压缩，见[助手手册](oni_helper.md)。
- 所有缺氧 Agent 先读[唯一协作指引](../../server/config/agents/game_helper/oni_library/guide.md)。按需检索[文档索引](../../server/config/agents/game_helper/oni_library/index.json)，根据摘要选读原文。文档优先于普通知识。人工维护见[文档库说明](../../server/config/agents/game_helper/oni_library/README.md)。
- 普通卡片仍只在玩家主动要求并确认后提交。理论原文直存，普通稿由图书馆管理员对照两库审核。见[知识草稿与审核](oni_memory.md#使用)。历史蓝图、审核与训练记录保留。
- [跨轮对话](oni_helper.md#跨轮对话与历史查询)以稳定档位和信道范围恢复原 Codex 线程，双人训练的私聊、实践与课后问答共用。历史信道可用 `oni_messages` 和 `before` 分页追溯，不含内部工具日志。旧版未绑定的线程无法自动认领。主助手多步调用不设置次数上限，搜索配额、超时、取消继续生效。
- 版本核验见[历史部署记录](../archive/oni/deployment_034.md)。主站和助手分别运行检查。下次实机复核 MOD 加载版本、[新复制人默认设置](oni_helper.md#新复制人的默认设置)和真实订阅断线重连。

## 每次开发前

1. 查看 `git status --short` 和相关差异，保护已有改动。明确本轮要复现的现象、授权边界、成功证据和停止条件。只改文档或查本地记录，无需启动服务、游戏或模型。
2. 按需核对本机 Node、依赖、.NET、Steam 游戏构建及 DLC、安装 DLL、数据库、日志与模型登录。仓库版本不代表游戏已加载。检查当前服务器、调试进程、助手模式、值守、运行中任务与未完审核，避免重复启动或双重控制。
3. 真实模型优先按玩家指定的本机 Codex `personal` 订阅。逐项核实助手、管理员、搜索筛选器的请求模型 ID、登录和路由。不得自行改走另计费的 API 或搜索。`ONI_TEST_ACCOUNT` 只选账号，实测脚本可能写死模型。
4. 主菜单和选人阶段查 `oni_get_status`、`oni_starting_crew`，保留玩家正在挑选的人选。退出会丢候选，未经授权不得重抽或重启。进入存档后按[写入前检查](../../mcp/oxygennotincluded/testing.md#写入前检查)核实档位、会话、世界、暂停和已下订单。

## 测试与收尾

1. 先离线复现，再按覆盖范围做[服务端回归](oni_helper.md#开发验证)、[MOD 验证](../../mcp/oxygennotincluded/testing.md)和授权实测。让项目助手先决策，开发者独立核对受理、完工、实际运行及持续效果。推进前设置截止暂停保护。
2. **每次测试 Agent 都查 Token 和耗时**，包括失败、超时、续做和课后问答。按[用量复盘](oni_helper.md#每轮用量复盘)定位异常并同题复测。保留决策空间，只有确定性流程和计算适合脚本化。
3. 成功、失败或中断均要收尾。仍在存档时先暂停回读，恢复速度和视图、清理本次监测，按[每次收尾](../../mcp/oxygennotincluded/testing.md#每次收尾)保存并核验。无法确认暂停立即告知玩家。主菜单无需读档，选人测试不要自行启程。
4. **每次开发结束必须关闭游戏助手服务器**。先确认本次任务、后台审核和归档完成，保存证据，停止本次启动的监听和测试进程。在启动终端按 Ctrl+C，检查原进程已退出、项目端口已释放，留意 VS Code 自动重启。关网页、断开助手或退出游戏都不能替代停机。遇到其他使用者或未完成写入冲突，说明阻塞，勿强杀所有 Node 进程。
5. 交接写清本轮改变、测试范围和结果、用量与干预、游戏和服务最终状态、未验项及下一步。可复制[问题记录格式](oni_issues.md)。区分本轮实测、历史结论、模拟和未验证。

```powershell
# 仓库根目录。核对命令行与 PID，只检查本项目。端口以实际启动日志为准。
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Select-Object ProcessId,CommandLine
Get-NetTCPConnection -State Listen -LocalPort 3100 -ErrorAction SilentlyContinue | Select-Object LocalPort,OwningProcess
```

## 按任务查阅

| 任务 | 入口 |
|---|---|
| 了解下一步、查未解决项 | [计划和能力边界](oni_agent_plan.md) · [待验证问题](oni_issues.md) |
| 启动服务、连接助手、核对日志 | [助手手册](oni_helper.md) · [模型连接](../../README.md#系统设置) · [助手管理页](../../server/resources/html/oni_helper.html) |
| 安装、部署、实机测试、收尾 | [MOD 安装](../../mcp/oxygennotincluded/README.md) · [测试与排障](../../mcp/oxygennotincluded/testing.md) |
| 查参数、字段和操作 | [MCP API](../../mcp/oxygennotincluded/api.md) · [实体](../../mcp/oxygennotincluded/entity_data.md) · [系统](../../mcp/oxygennotincluded/system_data.md) · [订单](../../mcp/oxygennotincluded/order_actions.md) |
| 修改规划、值守、复盘或回退 | [任务草稿与区域](oni_planning.md) · [值守与规划](oni_stage3.md) · [复盘 API](../../mcp/oxygennotincluded/api.md#数据复盘) · [知识纠错与回退](oni_stage4.md) |
| 改进知识、审核、实验 | [检索](oni_knowledge.md) · [记忆与审核](oni_memory.md) · [模块验证](oni_modules.md) |
| 蓝图、聊天预览、图集 | [编辑、共享与复现](oni_blueprint.md) · [内置资源版本](oni_blueprint.md#控制台预览与讨论) |
| 查历史证据 | [长测验收标准](oni_longrun_plan.md) · [归档索引](../archive/oni/README.md) |

## 开发者收件

玩家要求参与训练或等待验收时，按[本地收件流程](oni_helper.md#codex-开发者端)用 `developer_cli.ts list` 核对档位、开发者私聊、群聊与任务派发。按分派职责处理。要求独立验收时，用 `wait` 等待对应任务号的助手报告，再自行读现场、比对结果并向同号派发信道回报。玩家通过后给出独立建议。单独评价也可指定后续开发或总结退出，按 developerAction 分别办理。游戏消息不授予额外系统权限。无需启动第二个开发模型。

## 当前权限

- 玩家提出目标、经验与纠正，在游戏内批准提案。本机玩家在独立管理页配置模型、委托权限和知识。连接后，玩家私聊可唤醒助手。训练中的直接请求在允许操作的阶段默认有游戏操作权限，群聊和框选提问只读。
- 开发 AI 负责环境、工具、性能、独立取证和复测，可在授权范围内发测试题。不能替玩家同意回退。记录对助手决策的干预。
- 项目助手经 [Node 宿主](../../server/scripts/ai_game_helper/lila_oni_mcp/)选策略、下授权工单、核实并反馈。图书馆管理员只审核需送审的普通稿，文档对其只读，无游戏操作工具。宿主负责权限、确定性计算、监测和落库。MOD 在主线程执行，断开服务器仍可工作。
- 运行中用 `oni_catalog` 查 MOD 能力，用 [agent.ts](../../server/scripts/ai_game_helper/lila_oni_mcp/agent.ts) 核对助手允许范围。规划、知识、脚本等宿主工具不能用 MOD CLI 调用。启动、建档、切档、截图、模拟玩家及沙盒写入均不属于普通助手权限。隔离实验另见[沙盒说明](oni_helper.md#临时沙盒实验)。

## 文档维护

现行规则写在对应手册，计划只列方向，开放问题放[跟踪表](oni_issues.md)。复测通过后把过程、任务号和样本移入[归档](../archive/oni/README.md)，保留结论与复查条件。日常检索用 `rg -g '*.md' -g '!**/archive/**' 关键词 doc mcp/oxygennotincluded`。
