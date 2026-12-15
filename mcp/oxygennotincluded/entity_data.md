# 实体数据只读分组

## 实机读取注意事项

- 需要过去的行为时调用 [oni_history](api.md#数据复盘)。复制人用 `duplicants.id` 对应 `dupeId`，设施用 `layers` 里的实例号对应 `deviceId`。施工对象换成成品时编号会变，用 `world,x,y` 关联并回查 `facility`。区分 `BuildFetch` 运料、`Build` 施工与 `work_completed` 的具体操作对象。地图格与管道只在已订阅范围内有历史。

- 读档即暂停时先查 `status.inventoryReady`；为假时本世界暂时的零库存或缺料结论不可用。机器刚加载时的电源读数也要在获准推进后再次确认。
- 工作中断和角色状态事件来自原生监测，实体名字仅用于显示，用 `duplicants.id` 或事件中提供的世界及位置复核。`idle` 要求工作时段持续空闲 30 游戏秒。技能点默认不通报。参见[事件表](../../doc/oni/oni_stage3.md)。

- `duplicants.calories` 读取原始 Calories，除以 1000 才能与 `food.kcal` 比较。估算口粮先核对名单是否完整、`prefab` 是否为 BionicMinion、`difficulty.levels.CalorieBurn` 和个体特质。呼吸需求另算。缺失的可选字段不能当作零。
- `plants` 只枚举 Harvestable。花盆和未完成的种植订单请按设施本格查 `farm`。植株本体温度看 `farm.temperatureK`，空气和光照看作物所在格的 `cells`。装饰植物可以没有生长进度，查 `decoration`、`wilting`、`wiltSources` 及房型是否恢复。
- 记录 `food` 的实体 ID、世界、位置、热量和时间。实测土培砖的米虱落在砖上方一格，种植箱产物可落在箱本格。结合成熟、Harvest、进度回落和新增产物验收。搬运或进食可能改变位置和热量，单次库存差值不足以归因。
- 施工实体转为完工建筑后重新按坐标和层取得 ID。任务下达前复核世界、预制体和 ID。多格建筑可在多个格子出现，按实体去重。用 `layers` 看线管，`machine.found=false` 只表示该格未找到已建主体或地基建筑。
- 物品实体总量、建筑内部库存、世界可用量分别查 `items`、`storages` 或 `machine.inventory`、`world_resources`。刚读档时资源统计可能尚未刷新。先查对应 tag、可达性及 `build_check`，避免首次零值触发误挖。

## 分组与字段

`EntityData.Read(group, offset, limit, id)` 在游戏主线程读取组件集合，返回 `{ total, items }`。MCP 查询可省略 id，指定时先按实例编号筛选再分页。`offset` 从 0 开始，`limit` 为 1–200，默认 50。分页时按实际收到的条目数推进，空页停止。施工、收获或切档后重新核对对象。系统库存的两种结果格式见[资源回读](system_data.md#资源回读)。每项只包含普通 JSON 值，不保留或序列化 Unity 对象。坐标 `x/y` 和 `cell` 的单位为格，`massKg` 为千克，`temperatureK` 为开尔文。

分组：

- `duplicants`：存活复制人，包含姓名、性别及通用实体标识和位置。
- `buildings`：已完成建筑。
- `construction`：建设中的建筑。
- `plants`：可收获植物。
- `critters`：生物脑组件实体（排除复制人）。
- `eggs`：带蛋标签的可拾取实体。
- `items`：可拾取实体（蛋除外）。
- `storages`：具有 Storage 组件的已完成建筑。
- `batteries`：电池。
- `generators`：发电机。
- `food` 按 Edible 组件列出食物、热量和品质。
- `geysers` 读取间歇泉产物、温度、喷发速率、时长和休眠状态。

通用字段包括 `id`（`KPrefabID.InstanceID`，缺少时为 -1）、`prefab`、`name`、`active`；有效格子时增加 `cell`、`x`、`y`、`world`。有 `PrimaryElement` 时增加 `element`、`massKg`（千克）、`temperatureK`（开尔文）。建筑记录含 `buildingId`、`buildingState`、生命值/上限、`operational` 和优先级；电池含当前/容量焦耳，发电机含焦耳与瓦数，储物建筑含容量千克。复制人额外包含姓名、性别、健康值/上限、压力、卡路里、呼吸余量 breath、耐力、当前任务、感染/病症、体表病菌、技能点和已掌握技能（读取不到的可选 Amount 会略过）。食物含 `kcal`、品质和 foodId，植物含自动收获与收获标记，间歇泉含产物、温度、排放率、周期时长与休眠状态。

植物按 `Harvestable` 组件识别，动物按 `Brain` 组件识别并排除复制人，蛋按 `GameTags.Egg` 从可拾取物中筛选。施工组枚举活动的 `BuildingUnderConstruction` 对象，因为 U60 的 `Components` 没有对应的专用施工索引。

## 存档身份与版本

`oni_query` 的 `difficulty` 组提供 `saveId`、每次加载更新的 `session`、`levels`、`sandbox`、`modVersion` 及排序后的 `dlc`。游戏构建号由本机宿主从游戏日志读取，缺失时保留未知状态。

MOD 在原版 JSON 存档头加入可选的 `lilaOniMcpSimSecondsV1`。当前周期来自 `GameClock.GetCycle() + 1`，模拟总秒数来自 `GetTimeAsDouble()`。无秒数的旧档不作为同周期回退候选。存档号、原版殖民地编号和文件摘要必须同时吻合。`oni_history` 的 session 是分支边界，切换后不能把旧分支的工作当成当前分支已完成的施工。
