# 《缺氧》历史资料索引

[返回交接页](../../oni/oni_handoff.md) · [当前计划](../../oni/oni_agent_plan.md) · [开放问题](../../oni/oni_issues.md)

[MOD 0.34.0 部署与拆分前验证记录](deployment_034.md)

本目录用于复核证据。旧命令、模型、档名、坐标、权限与当时的下一步仅供追溯。复现实验前先读[当前测试规则](../../../mcp/oxygennotincluded/AGENTS.md)。只查当前行为时跳过本目录。

## 开局训练

[MOD 0.30.0 事件重抽、Astra 理论送审、正式库整理与检索样本](opening_030.md)

## 宏观规划与区域讨论

[MOD 0.19.0 框选、Terra 识别、临时草稿、回信与普通施工](planning.md)

## 区域蓝图

[MOD 0.18.0 玩家蓝图库与施工验收、0.17.0 采集及 Terra 工具用量](blueprint.md)

## 首轮普通生存长测

[交付摘要与复查条件](../../oni/oni_longrun_progress.md) · [当次验收标准](../../oni/oni_longrun_plan.md)

| 想查什么 | 定位方式 |
|---|---|
| 某次建设、推进、故障和人工干预 | [逐周期原始记录](longrun/oni_longrun_progress.md)，搜任务 UUID、窗口编号如 `a114` 或主题 |
| 已解决的问题与依据 | [LR-001 至 052](longrun/oni_longrun_issues.md)，前 47 项涉及开局至制氧，后 5 项涉及科研、工具及复审 |
| 助手与审核的消耗 | [按任务、角色和推进窗口的索引](longrun/oni_longrun_tasks.md)，按 UUID 查模型调用、时间及日志路径。缓存已包含在输入中 |

在仓库根目录查具体问题可用 `rg -n 'LR-048|工地技能' doc/archive/oni/longrun`。原始游戏采样和任务日志在本机 `.bin/longrun/` 与 `.bin/oni_helper/`，不随文档迁移。若需从仍保留的日志重算，用[离线索引器](../../../server/scripts/test/oni_longrun_index.ts)输出到临时目录，不覆盖当次报告。索引器会收录起点之后可匹配的任务，复核时注意结束范围。

```powershell
node --import tsx server/scripts/test/oni_longrun_index.ts --stage 阶段一 --segment 阶段二:78ec5760-cb25-468c-814c-5ea11a2fde68 --output .bin/longrun/recheck.md
```

## 早期开发与实验

| 主题 | 原始证据 |
|---|---|
| MOD | [实机回归和固定场景](mod_tests.md) · [早期技术调研](oxygen-not-included.md) |
| 助手开发 | [阶段决策、只读基线与成本对照](baseline.md) |
| 工程模块 | [沙盒隔离室](helper_sandbox_20261213.md) · [普通施工、瞬建、故障维修和难度对照](modules.md) |
| 知识与记忆 | [检索效果与故障题](knowledge.md) · [分层、脚本、审核和延迟验收](helper_memory_20261213.md) |
| 值守与纠错 | [事件、规划与订阅用量](helper_stage3_20261213.md) · [知识修订与回退提案](helper_stage4_20261213.md) |

后续把已解决问题的过程按测试轮次归档。保留适用版本、复现条件、失败样本、修复依据、复测结果和证据索引。未解决项继续在[问题跟踪](../../oni/oni_issues.md)更新。
