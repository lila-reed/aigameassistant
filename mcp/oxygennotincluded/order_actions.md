# 原生玩家指令

本页只列 `OrderActions` 这一组。完整命令看 [API 的操作与回执](api.md#操作与回执) 及存档内 `oni_catalog`。游戏助手仍受[服务器允许列表](../../server/scripts/ai_game_helper/lila_oni_mcp/agent.ts)限制，[值守](../../doc/oni/oni_stage3.md)能执行的动作更少。

`OrderActions.Execute(action, args)` 必须由游戏主线程调用。动作只调用游戏自带工具/组件，并先校验当前网格、世界归属及可见性。`args` 仅包含动作参数。

| 动作 | 参数 | 行为 |
|---|---|---|
| `dig` | `x`, `y`, `world` | 对可见的实心、非地基格使用原生挖掘放置器。 |
| `cancel_dig` | `x`, `y`, `world` | 向该格的挖掘标记发送原生取消事件。 |
| `deconstruct` | `x`, `y`, `world` | 使用原生 `DeconstructTool.DeconstructCell`。 |
| `cancel_deconstruct` | `x`, `y`, `world` | 对该格已标记对象调用原生取消拆除方法。 |
| `cancel_build` | `x`, `y`, `world`, `layer` | 取消该格指定层的施工订单；只接受仍在施工且有施工组件的对象。 |
| `move_duplicant` | `x`, `y`, `world`, `duplicantId` | 只为当前存活复制人设置可达的移动目标。ID 与 `EntityData.id` 对齐。 |
| `priority` | `x`, `y`, `world`, `priority` | 设置该格可优先对象的基础优先级（1–9）。`affected` 为更改数，`alreadySet` 为已经是目标值的对象数。 |
| `sweep` / `cancel_sweep` | `x`, `y`, `world` | 设置或取消该格可清扫物品的原生清扫标记。 |
| `harvest` | `x`, `y`, `world` | 对可收获植物设置游戏原生收获标记。 |
| `auto_harvest` | `x`, `y`, `world`, `enabled` | 设置可用植物的自动收获开关。 |

坐标必须是全局网格中的有效格，且 `world` 与格子实际世界一致。未知参数、越界值或无效状态将抛出 `ArgumentException` / `InvalidOperationException`。移动目标使用复制人导航监视器的原生移动请求。`Describe()` 提供动作参数说明。

施工、建筑开关、研究等其他操作见 [API 指南](api.md)。标记和移动属于任务请求。批次中途失败，先看成功前缀和现场，不能重发整批。按坐标查 `layers`、`facility`、实体状态和位置。要确认由谁执行，另查[复盘事件](api.md#数据复盘)，单独的接单记录不足以证明完成。
