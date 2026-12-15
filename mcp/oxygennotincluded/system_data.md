# 游戏系统查询组

`SystemData.Read(group, offset, limit)` 在游戏主线程读取资料并返回 JSON。不传 `tag` 时各组采用 `total`、`offset`、`limit`、`items` 分页结构；`limit` 必须为 1–200，`offset` 从 0 开始。

| 组名 | 内容 | 数据来源与限制 |
| --- | --- | --- |
| `worlds` | 已注册世界的编号、名称、类型、起始/发现状态、尺寸、偏移、群系、世界特征及模块内外关联 | `ClusterManager.WorldContainers`；不遍历地图格子 |
| `resources` | 所有世界库存追踪器提供的可访问资源储量（kg） | `ClusterManager.GetAllWorldsAccessibleAmounts()`；不是地图上所有散落物品的总量 |
| `world_resources` | 当前活动世界库存的可访问资源储量（kg） | 当前活动世界的 `WorldInventory.GetAccessibleAmounts()`；不是地面物品扫描 |
| `research` | 当前研究及排队中的科技，包含进度比例 | `Research` 提供的当前项与队列；只返回已选/排队科技，不罗列科技树全集 |
| `rooms` | 房间类型、面积边界、格数及建筑/植物/生物数量 | `Game.roomProber.rooms` 缓存；不触发重新探测或地图遍历 |
| `schedules` | 日程名称、警报设置及每个时段的活动类型 | `ScheduleManager.GetSchedules()` |
| `alerts` | 当前活动世界的红色警报、黄色警报和开启状态 | 活动世界的 `AlertManager` |

## 资源回读

用 [`oni_query`](api.md#查询) 时，资源组有两种不同的返回结构。下例将结果按 `results` 的顺序取各自的 `data`。

```json
{"queries":[{"group":"world_resources","tag":"Dirt"},{"group":"world_resources","offset":0,"limit":50}]}
```

- 指定 `tag` 时按内部名称精确匹配。读 `data.amount` 和 `data.present`。未知标签返回 0 和 false，不返回分页的 `items`。
- 不指定 `tag` 时取 `data.items[]` 的 `tag`、`amountKg`、`scope`。系统和实体列表的查询默认每页 50 项。聚合库存不能直接作为本星球的施工预算。
- `world_resources` 两种返回都带 `inventoryReady`。若为 false，先等待首轮统计，不能以零库存为由下达开挖指令。未经授权不要解除暂停。现场作业和证据要求见[实机手册](testing.md#常见误判)。

字段统一采用 camelCase。系统没有就绪或世界库存不可用时，返回空 `items`。调用者应在游戏主线程调用，网络响应只应持有已复制出的 JSON 数据，不应保留游戏或 Unity 对象引用。
