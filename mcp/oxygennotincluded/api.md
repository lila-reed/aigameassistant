# ONI MCP API 指南

[命令行](#从命令行试用) · [选人和读档](#模块验证与新建殖民地) · [查询](#查询) · [操作](#操作与回执) · [施工](#决策与施工) · [经营与计量](#普通经营及实测计量) · [通信](#殖民地通讯与本机调试) · [值守](#游戏内事件与值守) · [监测](#监测与主动回调) · [复盘](#数据复盘) · [回退](#玩家确认的读档回退) · [沙盒](#沙盒实验)

## 连接和权限

游戏内 Streamable HTTP 地址为 `http://127.0.0.1:18741/mcp/`。运行时以 `oni_catalog` 和[协议源码](src/mcp_protocol.cs)为准。网站助手另受[宿主权限](../../doc/oni/oni_helper.md#配置与接口)限制。[实机手册](testing.md)说明选档、部署和收尾。

| 调用 | 前提 |
|---|---|
| `oni_get_status`、`oni_pause`、`oni_load_latest` | 基础接口，无需控制令牌。未入档时状态可能以工具错误附带阶段。暂停只用于已载入的存档。仅在确认最近兼容档是授权目标时续玩 |
| `oni_catalog`、`oni_query` | 需要有效存档快照，无需控制令牌 |
| `oni_new_game`、`oni_load_colony`、`oni_starting_crew`、`oni_quit` | 需要令牌。创建和指定载入限空闲主菜单，选人限原生选人界面。退出时主菜单直接退出，档内保存退出 |
| 其他扩展工具 | 需要令牌以及有效存档快照，唯有 `oni_events` 可在未入档时补读 |

受控调用通过 HTTP 头 `X-ONI-Control` 提交当前进程令牌，见[本机客户端](README.md#本机-mcp-客户端)。CLI 每次都读取令牌。排队成功后须查状态或进程确认完成。

## 从命令行试用

在本目录用 Node.js 22+ 和仓库现有的 MCP SDK 运行 [client.mjs](client.mjs)。示例使用 PowerShell 7.3+ 的 Windows 或 Standard 参数模式。程序自己读取本地令牌，默认只连接回环地址。每次调用都可以使用新客户端。下面的操作示例会暂停、调速或注册监测，只在已核实的授权测试档按需执行。完成后按[收尾流程](testing.md#每次收尾)恢复现场。

```powershell
node client.mjs
node client.mjs oni_query '{"queries":[{"group":"status"},{"group":"duplicants","limit":5},{"group":"resources","tag":"Water"}]}'
$batch = @{ requestId=[guid]::NewGuid().ToString(); actions=@(@{action='pause'},@{action='speed';args=@{level=1}}) } | ConvertTo-Json -Depth 5 -Compress
node client.mjs oni_execute $batch
node client.mjs oni_watch '{"id":"low-water","query":{"group":"resources","tag":"Water"},"path":"amount","op":"lt","value":100,"action":"pause"}'
node client.mjs oni_watches
node client.mjs oni_events '{"after":0}'
node client.mjs oni_unwatch '{"id":"low-water"}'
```

另开一个终端运行 `node client.mjs listen` 持续接收事件。可附加最后处理的事件序号，例如 `node client.mjs listen 42`。退出监听器不会移除规则。

## 模块验证与新建殖民地

0.27.0 起 `oni_get_status` 提供进程级 bootId、modVersion 和 phase。选人阶段为 draft，playing 的 newColony 表示本局由原生选人确认创建，读档为 false。控制令牌还可读取 session 及已分配的 saveId。主菜单等场景仍以 isError 携带有效阶段信息。手动选人时 `oni_starting_crew` 返回 manual=true 和游戏中的难度项 levels，只支持读取和按版本重抽，不接受 accept。平台[开局私聊](../../doc/oni/oni_helper.md#新建游戏助手)经本机助手管理台连接，助手不直接持有本机令牌。


`oni_new_game` 可加 `"world":"terra"` 选择经典类地星群，保留默认种子与难度预设。不传 world 时沿用旧流程。加 `"draft":true` 后在原生选人界面等待交互。本机用 `oni_starting_crew` 空参数获取三位候选，重抽用 `{"op":"reroll","revision":"当前版本","slots":[0,2]}`，采用当前三人用 `{"op":"accept","revision":"当前版本"}`。每次提交后重新读取，旧 revision 会被拒绝。不得向普通 Agent 开放创建、载入或直接接受候选的权限。

0.29.0 起，每次连续筛选只接受一个 slot（0–2）。以下示例要求恰好一个兴趣，且为挖掘或建造，排除烹饪兴趣及指定特质。

~~~json
{"op":"until","revision":"当前版本","slot":1,"timeoutSeconds":60,"criteria":{"interestCount":1,"any":[{"interests":["Mining"]},{"interests":["Building"]}],"excludedInterests":["Cooking"],"excludedTraits":["Anemic","Narcolepsy"]}}
~~~

同层条件全部满足。all、any 接受 1–32 个子表达式，not 对一个子表达式取反，最多嵌套 8 层。interestCount 精确匹配数量。minAttributes 指定属性最低值，interests、requiredTraits 要求包含全部 ID，excludedInterests、excludedTraits、excludedDisabled 分别排除兴趣、特质和禁用工作。用现场 ID。

0.30.0 起监听目标槽位的原生 `OnReshuffled`，在后续帧复核候选稳定后再判断，不固定等待动画。单次原生重抽未收到回执时 15 秒停止（`roll_timeout`）。每次筛选总时限 1–600 秒，不限轮数。空参数查看 auto.running、rolls、reason、remaining。达标 criteria_met，超时 timeout，主动停止用 {"op":"stop"}。助手的 setup_until 只传 revision、slot 和 criteriaJson（表达式 JSON 字符串），与 setup_reroll 共享调用额度。时限由平台注入。


以下两个主菜单工具仅供本机操作者，要求控制令牌。服务器的普通助手和沙盒实验助手均不提供这两个工具。使用默认随机种子、原生星球及初始三人。选择游戏已有的生存或轻松预设，不设置沙盒开关。若预设意外开启沙盒，中止启动。请在空闲主菜单执行其中一条。

```powershell
node client.mjs oni_new_game '{"difficulty":"survival"}'
node client.mjs oni_new_game '{"difficulty":"no_sweat"}'
node client.mjs oni_load_colony '{"name":"目标存档文件名"}'
```

新档名为 `MCP-难度-8位随机串`。指定读档只按唯一兼容存档的精确文件名匹配，省略目录和扩展名。命令只回执已排队。等待 `oni_get_status` 进入存档，再查 `difficulty` 和暂停状态，不重复发送。新档由原生界面创建，首次写档后自动暂停。[新档流程](src/new_colony.cs)的超时阈值为 240 秒，交互选人等待期间不检查超时，确认人选后重新计时。失败时查 Player.log 和当前界面。实机脚本见[模块验证](../../doc/oni/oni_modules.md)。

| 分组或操作 | 入参和读法 |
|---|---|
| `oni_query` 的 `difficulty` | 无额外参数，返回 colony、saveId、session、trainingFeedback、sandbox、levels。0.20.0 起 planLinked 表示读入时有规划引用字段，planRefs 为该次加载的账号到 SHA-256 映射（宿主专用，不随编辑刷新）。难度含 CalorieBurn、Stress、Morale、ImmuneSystem、Durability、StressBreaks |
| `farm` | world、x、y 指向活动世界种植设施的本格。看 exists、ordered、occupied、plant、seed、crop、growing、grown、stalled、wilting、growthPercent（0–1）。还返回植株 temperatureK、wilting、wiltSources 数组和 decoration。装饰植物可无收获数据，判断房间装饰时看 decoration |
| `room` | world、x、y 指向室内可见格。依据 found、roomTypeId、area、effects、边界与建筑数量判断。分区变更后需等待原生判定刷新 |
| `machine` | world、x、y。返回已建主体设备的 prefabId、operational、active、working、alerts 和 inventory。details 随组件提供 powered、wattsUsed、投入和产出速率。averageKgPerSec 为滚动均值，不能据此断言此刻工作 |
| `oni_execute` 的 `plant` | world、x、y、seed（例如 BasicSingleHarvestPlantSeed）。仅给空的已建种植设施下原生订单。要有合适的种子和可达的复制人，回读 farm |
| `connect` | world、x、y、x2、y2、layer、connected。对同一世界可见、正交相邻且兼容的管线接通或断开，支持在建、已建及两者交界，例如 Wire、LiquidConduit。布置工地需另用 build。用 layers 的 connections 复核双端，左 1、右 2、上 4、下 8 |

## 查询

`oni_query` 的 `blueprint` 组查单建筑定义。独立工具 `oni_blueprint {}` 返回当前世界已分享的[区域蓝图](../../doc/oni/oni_blueprint.md)，需控制令牌。AI 知识库目录、分页和投影由 Node 宿主提供。玩家本地蓝图库没有 MCP 接口。

参数严格按组传递。`status`、`difficulty` 无附加参数。`power` 必须传 x、y。`cells`、`layers`、`pipes` 与 `power` 都不接受 world。需要限定世界时核对返回格子的 world。`facility`、`machine`、`farm`、`room` 需要 world、x、y。按坐标查房间用单数 room。

`oni_catalog` 列出当前分组、操作参数、已注册的第三方数据提供者和上限。`oni_query` 的 `queries` 接受 1–16 个查询，顺序与 `results` 相同。每项返回 `group` 和 `data`，失败项返回 `error`。部分失败时顶层 `isError=true`，可继续读取其他成功项。数组页默认 `offset=0,limit=50`，每页最多 200 条；非分页组拒绝这些字段。分页之间模拟可能已推进，需要一致视图时先暂停。

| 分组 | 参数与含义 |
| --- | --- |
| `status`, `view` | 当前周期、周期内秒数、总模拟秒数、昼夜、速度档、焦点、活动世界，或相机位置、缩放、视图与选中对象 |
| `cells`, `layers`, `pipes` | 必填全局 `x,y`，可选 `width,height`，默认 1×1，最多 256 格。分别读取元素、温度、质量、病菌、光照、辐射等，格子各层对象，气管与液管内容。未探索格只报告位置与可见性 |
| `power` | 指定 `x,y` 所在电路，含发电、负载、安全功率。joules 保留游戏原生本轮可分配量。batteryCount、storedJ、capacityJ 分别是全回路电池数、实际储能及总容量。异容量时勿用 joules 作总存量 |
| `elements`, `building_defs`, `recipes`, `technologies` | 元素物性、建筑定义、配方输入输出、前置科技与解锁项。定义列表包含未解锁内容 |
| `blueprint`、`build_check` | `techComplete` 读取原生科技项，`ready` 还要满足菜单资格，`constructionSkill` 取自施工预制体的 Constructable，缺失时未知。`required=true` 时给出 `perkId`、本世界是否有具备者 `availableInWorld`、当前 DLC 下提供该能力的技能 `skillIds`。本世界有具备者仍需检查人员可达性、工作限制与待办。蓝图原有的 `requiredSkillPerkId`、`skillAvailableInWorld` 来自建筑定义，不能代替施工技能。 |
| `blueprint` | 传 `prefab`、可选 `orientation`。返回 `permittedOrientations`、当前朝向、相对锚点的旋转占地、电力、管线和逻辑端口偏移、图层、功耗和发电、质量及材料选项。`logicPortsReliable=false` 时端口需另查 |
| `oxygen_report` | 仅显式查询前一周期和当前周期的氧气收支。不会触发自动事件 |
| `duplicant_defaults` | 无额外参数。返回工作组 `priorities`、默认禁食列表 `forbiddenDietTags` 和可修改的 `availableDietTags` |
| `door_settings` | `world,x,y`，可选 `layer`。只查当前世界已揭示的完工门，读取默认通行权限和可用标签 |
| `disinfection` | 不带额外参数或分页字段；返回 `enabled`，即原生全局自动消毒开关 `SaveGame.enableAutoDisinfect` |
| `build_check` | `x,y,world,prefab`，可选 `orientation`。返回该朝向的建造资格、位置检查、需要挖掘 `wouldDig`、已有挖掘单 `pendingDig`、可抵达 `reachable`、材料类型和质量。预检成功并不预留资源 |
| [实体组](entity_data.md) | 复制人、动植物、蛋、物品、食物、间歇泉、建筑、施工、储物、电池、发电机。可指定 `id` 精确筛选，避免分页变化导致监测对象错位 |
| [世界和系统组](system_data.md) | 世界、资源、研究队列、房间、日程和警报。`resources` 与 `world_resources` 额外支持 `tag`，此时返回 `amount` 和 `present`，未知标签返回 0 和 false。无 `tag` 时读 `items[].amountKg`。本世界库存先核对 `inventoryReady` |
| `notifications` | 当前通知列表，含标题、类型和游戏时间 |
| `mods`, `mod_data` | 已安装 MOD 的公开元数据，或某个 `provider` 注册的 JSON 快照 |

网格原点在左下，按先 x 后 y 排序。温度用 K，质量用 kg，能量用 J，功率用 W。实体和系统查询使用游戏内部集合，可能包含未探索区域的实体或世界信息。地图可见性过滤仅适用于格子类查询。

## 操作与回执

0.21.0 起，在建连接与实际通路不同时，图层额外给出 `plannedConnections`。核查工地优先读它，缺省回读 `connections`。完工后用 `connections` 验收双端。线路排障先读 `items[].layers.Wire.connections` 或 `items[].layers.LiquidConduit.connections`。相向位单独检查，水平接通时左端旧值按位或 2，右端旧值按位或 1。例如 1/0 变成 3/1。不要覆盖其他支路。暂停时可验连接位，运行后再核对两端电路、实际功耗和下游变化。断线两侧仍可能各自 connected，断管也可能保留水包。

`oni_execute` 需要 `requestId` 和 1–16 项 `actions`。每项指定 `action` 与可选对象 `args`。使用新的 UUID 标识一批操作。主线程依次执行，遇错立即停止并保留已完成项，不提供事务回滚。响应 `ok` 和 `results` 描述游戏接口当时的反馈。施工、移动、清扫、建筑启停等需要复制人执行的任务仅表示已下达，应再次查询确认最终效果。

- `pause`、`resume`、`speed`（`level` 为 1–3）、`save`。保存覆盖当前存档。
- `camera` 使用目标格 `x,y` 及可选 `zoom` 2–20。`select` 使用 `x,y,layer`，层名取自 `layers`。`deselect` 清空选择。`overlay` 的 `mode` 取自目录。
- `research_target` 以 `techId` 替换研究队列，游戏自动安排前置研究。`clear_research` 清空队列。
- `build` 使用预检坐标、世界、预制体名称，另附按 `choices` 顺序分别选取的材料名数组 `materials`。可选 `orientation` 须与预检相同，省略为 `Neutral`。只接受单建筑定义允许的精确名称。0.21.0 起工地回执含实际纵坐标 `siteY`。单格管线可传 `connections`（0–15，左 1、右 2、上 4、下 8），指向已有段或同批先下单的工地。新格放置时按指定边双向接通，0 不主动接线，不自动吸附旁路。`cancel_build` 要求 `x,y,world,layer`。
- `building_enabled` 使用建筑 `id` 和 `enabled`，通过游戏按钮排队。`auto_harvest` 使用 `x,y,world,enabled`。其他任务见[地图与复制人操作](order_actions.md)。

最近 128 批操作在当前存档中保留回执。连接中断或超时时，先核实现场与会话。仍在回执窗口内且需要重试时，保持编号和参数完全相同。同一编号携带不同操作会被拒绝。超出保留窗口、切换存档或重启后先重新查询游戏状态。旧的 `oni_pause`、`oni_load_latest`、`oni_quit` 仍返回排队结果，调用方通过状态或进程确认完成。

## 决策与施工

`oni_query` 可在一批 queries 内组合以下分组。

| group | 参数与用途 |
|---|---|
| crew | 存活复制人 ID、姓名、兴趣 skills、工作属性 attributes、可用工作组及优先级 workPriorities、实际所在日程 schedule 和各时段 blocks |
| survey | 以当前世界打印舱或存活复制人为原点。可传中心 x、y，宽 width ≤ 64，高 height ≤ 48。rows 从上到下，每行先标全局 y，再从 leftX 向右读。legend 给出图例，buildings 以锚点 x,y 为键，星号表示施工中。可传 element，例如 Water 或 Cuprite，nearest 按到原点的直线距离查找当前世界可见的至少 1 kg 的最近格，不保证有通路 |
| facility | 传 world、x、y。读取 prefab、complete、solid、dig 和可用时的 operational。已完工手压泵还返回 intakeDepth、waterKg 与 reachable。水量为进水口当前可用量，可随流动变化。reachable 表示至少一个复制人可到泵上方的格子 |

`oni_execute` 仍要求唯一 requestId，批量执行时首错停止，之前的操作仍然有效。以下参数放在各项 args 中。

| action | 参数与行为 |
|---|---|
| rename | id 和 name，长度 1 至 40 |
| schedule | id 和 offset，按原日程整体顺延 0 至 23 小时，按内容复用日程，移动成员后核对实际生效时段 |
| work_priority | id、categories 字符串数组、priority 整数 0 至 5。仅选择该人的可用工作组。0 禁止、3 普通、5 最高 |
| duplicant_default_priority | `choreGroup,priority`，取已查询的可设置工作组及 0–5 的整数，作用于新复制人 |
| duplicant_default_diet | `tag,permitted:boolean`，允许或禁止新复制人消费该标签的食物或药品。不覆盖现有成员的个人饮食设置 |
| door_default_permission | `world,x,y,tag,permission`，可选 `layer`。按门设置 Both、GoLeft、GoRight 或 Neither。未设个人覆盖权限的现有成员也会受影响 |
| disinfection | `enabled:boolean` 设置全局自动消毒开关；动作结果回读实际值和是否改变 |
| dig_area | world、左下角 x 和 y、width、height。最多 48 格，跳过空格、地基和已有挖掘订单 |
| build_line | world、起点 x 和 y、终点 x2 和 y2、prefab、materials。支持水平或垂直 Ladder 和 Tile，含两端最多 24 格 |

建造前查询 build_check，检查地形 allowed、科技与库存 ready 和可选材料 choices。执行后用 facility 确认实际进度。服务器的等待工具 oni_work 由 [Node 助理](../../doc/oni/oni_helper.md) 提供。

## 普通经营及实测计量

以下查询供 `oni_query`，操作走 `oni_execute` 普通命令。装置坐标为活动世界内可见的 `world,x,y`。多层同时命中时指定 `layer`。下单前查当前设备，铺线时连通，建筑完工后再改设置和播种。工地受理、线路连接、实际工作和生产结果要分别回读。

| 查询 | 操作与验证 |
|---|---|
| `crew_skills`，可选复制人 id | `learn_skill(id,skillId)` 只使用自然获得的技能点。检查 learnable、aptitude、blockedBy 和士气要求，回读 masteredSkills 与剩余点数。 |
| `food_access`，可选 `world`、`offset`、`limit`（1–200） | 只列活动世界已揭示格。按原生食物实例分页。`caloriesKcal` 为千卡，`location` 区分散落、容器和携带，`productionStorage` 标记生产仓，`reservedAmount` 为原生预留量，预留用途未知。`nativeEatChoreAllowed` 仅表示进食任务取物过滤通过，`canNavigateToByAnyDuplicantCached` 使用原生组路径缓存。`permittedDuplicantIds` 为本世界个人许可名单，空数组表示全员禁食，null 未确认。`massKg` 是原料质量，`temperatureK` 为食物实例温度。另查实际取餐、`freshness` 的保鲜比例和 `disease` 病菌，未知返回 null 或 unknown。 |
| `machine` 运行约束 | `details.falseFlags` 是原生为假的条件名，具体语义取决于设备。`buildingTemperatureK`、`overheatTemperatureK` 分别为主元素温度、当前过热阈值（仅有对应组件时）。电解器 `maxPressureMassKg`、`roomForPressure` 为设备设置与游戏在相通区域的即时压力检查，后者缺失或 null 表示未知。气液出口 `ventConnected`、`ventState`、`ventBlocked`、`ventOverpressureMassKg` 由原生端点提供。出口通畅与实际流量需分别验证。 |
| `machine` 洗手设备 | `details` 另列 `washDirection`、`washReady`、`washOutputFull`、`washInput`、`washOutput`、`massKgPerUse`、`diseaseRemovalCount` 与是否清洗携带品。实际清洗须复核路过者表面菌与库存。 |
| `facility` 建筑位置 | 活动世界的锚点可见时返回 `anchorX`、`anchorY`、`id` 和实际 `orientation`，按蓝图同朝向偏移解释端口。 |
| `production_meter` 摄入 | 指定 world 且所有采样 `installed`、`foodCountersComplete` 均为真，代次和世界一致，键合法连续，才可把进食累计行首次出现前的空缺按零计。旧日志缺字段、已出现的键中途消失、隐藏或漏采时保留未知。 |
| `consumable_rules`，必填 prefab，可选 world | 查询当前世界个人许可 permitted 和不可修改的体质限制 restricted，使用 `diet(world,id,prefab,permitted)` 调整已发现食物或药品的原生许可。开关不保证取消正在执行的任务，须单独检查可取的替代口粮。 |
| `pickup_stacks`，可选 world、prefab、offset、limit | 默认查地面散落液瓶，有 prefab 则查指定可见物品及其容器、病菌、可达缓存、预留。注意停用手压泵不影响已分装的水。`compost_food(world,x,y,id)` 限未预留、可堆肥且有食物中毒病菌的地面食品。处理口粮箱或冰箱内食物须另外传 `storageId`，不接受手持或加工中物品。通过原生菜单标记，游戏会替换实例，回读目标消失和新堆肥状态。 |
| `plant_seeds`，可选 world、seed、offset、limit | 统计普通和已鉴定变异种子的可见单位与可达实例，省略未鉴定变异组。`farm` 返回当前 plantId、变异和鉴定情况、光照与辐射要求、标记拔除状态。`uproot(world,x,y,plantId)` 仅标记对应种植设施当前栽培的实例，先取消同盆的待种订单。复制人拔除后再 `plant`，可选 `originalOnly=true` 限原种。 |
| `crop_meter`，可选 world、offset、limit | `installed`、`generation` 和页覆盖均须核实。`harvests` 按同一代的 sourceKey 和产物分别列果实实例、原生单位和热量累计值。来源分栽培、野生、未知，首次和末次产物带实例号与模拟时钟。仅计同步可见来源，跨代、漏页、缺计数或无基线不能当作增量。 |
| `navigation`，指定 world、x、y | 分别给出可见的本世界存活复制人从当前位置到目标脚位的原生 `navigationCost` 与 `reachable`。-1 表示这次缓存不可达。请留意读档重建、工作站交互偏移、路线上的窒息风险，回程要从实际到达点另测。 |
| `mop_status`，指定 world、x、y | `mop` 与 `cancel_mop` 均接受相同坐标。前者调用普通游戏工具，要求下方有实心地面、液量未超原生上限且没有标记。取消只针对拖地层。检查 `nativeCanMark`、`isMopMarked`、`rejectionReason`，待复制人实际执行后复查地面、水源及病菌。 |
| `machine` 与 `duplicants` 的卫生字段 | 旱厕还须核对 `details.toiletUsable`、剩余与最大使用次数 `usesRemaining/usesMax`、`cleanChorePending`、`needsDirt` 和 `isClogged`。复制人 `infected`、`sicknesses` 是原生患病状态，`surfaceGermCount` 是体表携菌量。 |
| `device_settings` | 必须传 `world,x,y`，可选 `layer`；不接受 `offset` 或 `limit`。`device_setting` 可设置过滤元素 filterElementId、阀门 flowKgPerSecond、压力或温度 thresholdKg 或 thresholdKelvin、比较方向 activateAboveThreshold、智能电池 activateAtOrBelowPercent 与 deactivateAtOrAbovePercent。只能使用设备支持的字段。 |
| `disinfection` | `disinfection` 动作只接受 `{ "enabled": boolean }`，修改后回读全局自动消毒开关；不改变原生病菌阈值或单个设备许可。 |
| `recipe_orders` | 在原生 ComplexFabricator 上用 `recipe_order` 加 recipeId、count 设置队列。0 取消，-1 无限。区分进行中、排队、可用配方与产物入库。 |
| `stock_settings` | `stock_setting` 按需传 addTags、removeTags、capacityKg、onlyFetchMarkedItems。检查支持的参数和已发现的过滤项。可指定 id 防止同格换物。 |
| `layers` | `deconstruct_layer` 精确向指定 layer 的单个对象下拆除工单，建议传 id。依赖复制人完成，不影响同格其他图层。 |
| `build_check` | `missingSupport` 给出落地或悬挂建筑各列缺失的可见支撑格，`allowed` 可能仍为真。`undermines` 标示天然实心格上下依赖它的落地或悬挂设备，排除同一未完工建筑的内部占地。`reachable` 指当前锚点脚位的原生导航。另查邻位施工、完工操作位置、挡液层、落沙和回程。区域 `production_meter` 的 `supportsBuilding` 可检查直接开挖。 |

`production_meter` 默认返回会话内按设备和世界累加的 actualCounters（kg）、powerJoules（J）、foodKcal（kcal），可选 world。核对 installed、generation、session 和起止时钟。终端电力为原生供电分配量，发电源记录容量截断之前的输入值，后者会包含溢出。配置速率、角色标称耗氧和额定功率仅用于比较。计量不跨读档，来源必须可见，缺失项须核查而不能按零处理。取同一代累计差值，按设备区分备用源。

`conduit_meter` 可选 world、buildingId（原生数值实例号）。按 session 和 generation 取同一输出的 actualSinceResetKg 差。actual_pipe_output 是排放设备实际送入管网的质量，actual_vent_output 是气液排口已实际发出的质量，actual_oilwell_gas_release 是油井泄压时实际释放的气体。仅计来源可见的事件。可比对排口 nativeLifetimeStartKg 和 nativeLifetimeNowKg 差，注意原生浮点误差。lastEventGameSeconds、secondsSinceLastOutput 和 eventCount 可用于检查停顿。无事件的设备可能没有记录。入口与出口不能重复计入新增量，管道存量另查。卸载存档即清空计量。

`survey` 的 buriedMarkers 为已揭示天然实心格中原生可视器给出的埋藏物标记坐标 [x,y]，`cells` 的 buriedMarker 为相同判断。没有种类或数量，不能据此预记库存。

`production_meter` 指定 `op=region,x,y,width,height` 返回最多 256 格的局部快照。检查 coverage 和可见边界，按设备锚点归属储存，区分地面、管道、存储与气液格。库存、即刻功率、管内质量均不可逐次相加当成累计产出。跨区域移入移出时另行记账。

## 殖民地通讯与本机调试

`oni_ui` 的 `tab` 回执可为 `blueprint` 或 `range`。游戏及外部聊天的 text 可包含[绝对区域码](../../doc/oni/oni_planning.md)。`oni_range` 和 `oni_draft` 只在助手宿主使用。`oni_test_blueprint` 限本机暂停沙盒、控制令牌与本次 `difficulty.session`。只用于[编辑器](test/blueprint_live.mjs)和[区域回归](test/range_live.mjs)，不向模型开放。测试复制和粘贴用隔离缓冲区，不能读写系统剪贴板。玩家私库、导入窗口、定位与建造按钮均不在测试白名单内。使用本地库载入草稿后，该世界本次会话禁用此测试工具。

进入存档后，点击右上角资料库和齿轮之间的 **Lila** 打开窗口。四个标签页为「通讯」「事件设置」「数据复盘」「构建蓝图」，默认打开「事件设置」。在「通讯」查看已注册的监测条件和触发动作。保持事件流连接或在最近 15 秒内收到带有效令牌的普通工具请求时，窗口显示已连接。下表后四个调试工具不会刷新这个时间。断开连接后仍可回复，重新连接时可以补读。

| 工具 | 参数与回执 |
| --- | --- |
| `oni_messages` | 无参数。返回 `session,saveId,mode,messages`，每条信道最近 100 条。平台同步还使用 platformVersion、chatRevision |
| oni_platform | 仅宿主控制。按 session 和 saveId 传 mode、ai、developer、busy，确认请求用 ack，旧记录入库后传 migrated=true，静默回灌用 messages。当前 MOD 拒绝 takeover 并将旧同步值折算为 standby；training 仍可同步 |
| `oni_send_message` | 传 `{"text":"已收到"}` 默认由助手向玩家发送。可指定 `session,channel,sender,kind,taskId,id`，返回更新后的同一快照 |
| `oni_training` | 宿主专用且需本机令牌。传 `{"enabled":true}` 开启/关闭并记住反馈设置；或传 `{"text":"...","session":"..."}` 在开启且 session 与当前读档一致时向游戏聊天投递“图书馆管理员”反馈。返回 `enabled`、`delivered` |
| `oni_alert` | 用 `{"text":"请检查制氧设备"}` 打开原生单按钮提醒。仅接受 1–240 个 UTF-16 代码单元的非空纯文本，禁止尖括号。已有提醒时拒绝叠加。成功回执 `shown=true` 表示已展示，玩家可以确认或按 Esc 关闭 |
| `oni_ui` | 检查 `button/open/connected/watches/messages` 及 `operations` 操作数、`notification` 左上角实时状态、`alert` 助理弹窗可见性和 `tab` 当前标签。传 `{"open":true}` 打开，传 `{"open":false}` 关闭，传 `{"tab":"blueprint"}`、`{"tab":"chat"}`（通讯，兼容回执 watches）、`{"tab":"operations"}`、`{"tab":"watches"}`、`{"tab":"events"}` 或 `{"tab":"history"}` 打开对应页 |
| `oni_test_confirm` | 无参数。仅供本机测试确认当前助理弹窗，无法操作游戏其他弹窗 |
| `oni_test_reply` | 传 `{"text":"收到"}` 打开窗口、填写玩家输入框并触发发送按钮。已有未发送的草稿时拒绝覆盖 |
| `oni_screenshot` | 无参数。在当前帧绘制完成后将含界面的 PNG 写入 `%LOCALAPPDATA%\Lila.OniMcp`。回执中的 `path` 为预定的本地文件名，读取前需等待文件出现并设置超时 |

`difficulty` 数据中的 `saveId` 是随存档头保存的 UUID，不含本地路径；`session` 每次成功读档都会变化。旧存档在首次正常保存时分配 saveId。训练反馈默认关闭，可在游戏内 Lila 窗口切换；状态保存在本机设置中，不随存档迁移。反馈必须携带刚查询的 session，切档或重新读档后旧反馈会被拒绝。当前游戏内仅「接管模式」置灰并标为「建设中」，本机请求会被拒绝，平台同步与遗留确认都不能激活接管。待机、辅助、训练、聊天和反馈可用。

左上角常驻一条助理状态。服务器确认进入存档后用带控制令牌的 `oni_task_status` 报告任务。开始时发送 `{"id":"唯一任务编号","phase":"start","text":"正在规划任务"}`，阶段变化或每 5 秒以同一编号和 `phase=update` 更新文字（最长 48 个 UTF-16 单元，禁止控制字符和尖括号）。结束、取消或异常时发送 `{"id":"唯一任务编号","phase":"end"}`。只有当前编号的更新和结束有效。任务状态优先于瞬时操作，连续 20 秒没有续期时恢复默认显示，退出存档时清空。进度不进聊天或操作记录，模型无权直接调用。

独立操作显示约 4 秒，新动作立即替换。空闲时显示待命或尚未连接。点击状态行或进入「Lila → 通讯 → 操作记录」查看本次读档以来的操作，按时间倒序每页 24 条。记录包括经 MCP 发起的操作、执行失败、监测增删、自动操作、发信和提醒，不列出读取、调试工具及相同请求编号命中缓存的重试。执行表示游戏已受理指令，实际施工等结果需要另行核对。记录只在内存中，退出存档即清空。

这些工具都要求进入存档并提供控制令牌。后四个仅供本机调试，项目中的 AI Agent 无权调用。直接接入其他 Agent 时也要限制工具列表，尤其要排除模拟玩家的 `oni_test_reply`。

```powershell
node client.mjs oni_send_message '{"text":"请确认是否暂停。"}'
node client.mjs oni_test_reply '{"text":"已暂停。"}'
node client.mjs oni_messages
node client.mjs oni_screenshot
node client.mjs oni_ui '{"open":false}'
```

0.22.0 起每条消息含 `id,utc,text,channel,sender`。旧档默认归入 `player-ai`。兼容字段 `source` 用 `game` 表示两端玩家，`external` 表示助手或开发者，`host` 保留给宿主反馈。每条文字最多 1000 个 UTF-16 代码单元，首次写入发布 `message` 事件。可指定 32 位小写十六进制 id，历史窗口中同号同内容重发不重复发布。指定 session 时必须与当前会话一致。

- 普通 `kind=chat`，按成员选择 `player-ai,player-dev,ai-dev,group`，发言者为 `player,assistant,developer`。沙盒下用 `oni_ui` 的 `click=channel` 和当前 session 测试轮换。
- `dispatch` 在辅助和训练模式有效。训练默认要求助手和开发者在线；`developerParticipation=false` 时仅要求助手在线，并仅开放 `player-ai` 与 `dispatch`。必须带连字符 UUID `taskId`，玩家发 `assignment`，助手和开发者发 `report`。玩家可随时对原任务发 `feedback`，不依赖当前模式或在线状态。见[派发流程](../../doc/oni/oni_helper.md#三方交流与派发)。
- 原生协议的身份字段由持有控制令牌的可信宿主设置。模型只传文字与参与的信道，不能提供身份或控制凭证。辅助派发带 dispatch:true 与设置版本。训练派发操作的 guard 带 `training:true` 和设置版本 `revision`，模式或版本变化时拒绝操作。训练期间拒绝自动值守写入。接管模式已停用，不能由本机选择或平台同步启用。

0.24.0 起，历史由平台 SQLite 的 oni_channels 按档保存，模式和收件配置在 oni_platform。宿主每 2.5 秒同步，档位或会话变化重新握手。按编号去重、分批补齐每信道最近 100 条，不触发模型。旧存档头 lilaOniMcpMessagesV1 首次读出后，待平台确认入库再在下次保存时移除。新消息只缓存于内存，退档前请确认平台已收到。工作模式由平台确认，游戏模式请求与值守租约互相独立。

## 游戏内事件与值守

事件与选择策略见[事件清单](../../doc/oni/oni_stage3.md)。`node client.mjs oni_assist` 读取设置、当前事件和待确认建议。只有宿主可维护连接或投递建议，助手工具白名单不包含此接口。连接密钥及宿主标识都不应发给模型。

- `op=state` 默认只读。完整响应包括 `saveId,session,world,mode,revision,playerEpoch,active,rules,offer,online,emergency,emergencyPaused`。服务器在每轮核对会话，不消费历史玩家指令。
- 有副作用的调用均带 `host,session,saveId`。`pulse` 建立或刷新 15 秒租约，`notice` 传纯文本，`offer` 另传 `id,text,revision,incidents,actions`。MOD 根据实际动作显示内容，最多八项，有效期 180 秒。只能在游戏中同意或拒绝。`clear` 按建议编号撤回，`stop` 释放租约。没有通过此接口切换模式的指令。
- 助手宿主向写入请求附加 `guard`。手动任务绑定存档会话、星球和玩家控制代次。值守还须提供宿主、设置版本及关联事件编号。接受代办后使用 `guard.offer` 传原编号，游戏核对原批次并在执行前消费批准。已有的本机调试工具仍由持令牌的操作者使用。
- `status`、`world_resources`、`blueprint` 和 `build_check` 的 `inventoryReady=false` 表示库存统计尚未就绪。此时不要根据临时零值判断缺料。世界资源监测等待就绪后再比较，仍可直接监测 `inventoryReady`。
- 推送事件新增 `incident`、`incident_resolved`、`assistant_settings`、`assistant_decision`、`player_control`。SSE 只负责唤醒，处理前以 `oni_assist` 的活动事件为准。普通监测的 `oni_watch` 和值守配置互相独立。

## 监测与主动回调

`oni_watch` 按 `id` 注册一个条件，最多 16 条。每约 0.5 秒在主线程读取一次 `query` 对应的数据，`path` 是相对于该组 data 的点分路径，数组下标从 0 开始。支持数字比较 `lt/lte/gt/gte/eq/ne`，布尔和字符串支持 `eq/ne`。首次采样满足条件、或从假变真时触发。可指定 `once:true`，触发后自动移除。省略 `action` 只推送事件，`pause` 会暂停，`slow` 会切换到一档。查询失败时发布 `watch_error`，不执行自动动作。事件可能漏掉两次采样之间的瞬时变化。施工对象查询需要扫描场景，不能用于监测。

例如监控已探索格温度超过 40°C，下例坐标需换成当前地图的目标格。

```json
{"id":"hot-cell","query":{"group":"cells","x":100,"y":100},"path":"items.0.temperatureK","op":"gt","value":313.15,"action":"pause"}
```

使用 `oni_watches` 检查规则及状态，用 `oni_unwatch` 传 `id` 移除。相同编号和相同参数的重复注册不会重置条件。更改规则先移除旧编号。监测和自动操作不依赖外部客户端。规则和回执在卸载存档时清空，以免误操作其他存档。

**推送通道** 使用独立 SSE 端点 `GET http://127.0.0.1:18741/mcp/events/`，同样需要控制头，最多三个并发监听者。每条事件含 `session,id,kind,utc,data`。可接收 `condition`、`execution`、`watch_error` 与 `unloaded`。这是外部工具的 HTTP 事件流，普通 MCP 客户端也可以直接调用 `oni_events` 补读。MOD 不向任意外部 URL 发起连接。

进程内保留最近 256 条事件。通过 `Last-Event-ID` 请求头或 `?after=N` 续传。调用 `oni_events` 时传 `after`，每页最多 32 条，用返回的 `next` 继续到 `last`。检测到 `gap=true`、SSE 的 gap 事件或 session 变化时，重新查询状态并检查是否要重新注册规则。重启游戏不保留历史数据。

## 数据复盘

进入存档后，在 **Lila → 数据复盘** 调整记录类别与窗口。全体复制人和设备默认开启，按游戏时间滚动保留 2 周期，可调为 1–6 周期。缩短立即限制可查时间，调大不能补回未采集或已清理的记录。

局部记录默认全关。点「框选区域」拖选地图或粘贴区域码，点「使用此区域」后可开启多个图层。无选区时直接点图层也会进入框选，确认后立即开始该层记录。更改选区仅影响新记录。每层每游戏秒检查一次，120 游戏秒后结束，再点该层可提前停止。关闭「允许助手局部记录」立即终止外部区域订阅，玩家已开的区域保留。设置在本机持久化，区域在读档切换时结束。

两个工具均须本机控制令牌。服务器只读委托及事件值守可以查历史，手动委托在允许操作时可以注册局部记录。没有改变玩家设置的 Agent 方法。读档、暂停及身份核验沿用原权限检查。

```powershell
node client.mjs oni_history
node client.mjs oni_history '{"group":"crew","dupeId":53172877,"lastSeconds":120,"limit":6}'
node client.mjs oni_history '{"group":"all","world":0,"x":98,"y":110}'
node client.mjs oni_history '{"group":"device","event":"work_started","prefab":"ManualGenerator"}'
node client.mjs oni_record '{"op":"add","id":"pump","group":"pipes","layer":"liquid","world":0,"x":84,"y":106,"width":4,"interval":0.2,"seconds":60}'
node client.mjs oni_record '{"op":"add","id":"air","group":"cells","world":0,"x":98,"y":111,"width":4,"seconds":300}'
node client.mjs oni_history '{"group":"pipes","subscription":"pump","limit":12}'
node client.mjs oni_record '{"op":"remove","id":"pump"}'
```

**查历史**　空参数返回设置、活动订阅、日志容量与同档时间线。查询时提供下表的 `group` 或 `all`。可组合 `world,x,y,dupeId,deviceId,choreId,chore,event,prefab,subscription` 做精确筛选。时间均为模拟秒，`since`、`until` 是含端点的绝对时刻，`lastSeconds` 相对所选时间线末端。默认最新 12 条，`limit` 可选 1–40。按 `seq` 从新到旧返回，同一秒内按序号还原流程。翻页带上原过滤条件、返回的 `session` 和 `before=nextBefore`。单次至多读三页、解析 160 条候选，空结果也可能有下一页。

| group | 事件与判读 |
|---|---|
| crew | `chore_selected` 是调度意图，含个人优先级、主优先级、原生任务权重和 cost，后两者不是玩家面板级别或行走秒数。`chore_started/ended` 表示任务进入和离开，原生 reason 可能只是通用结束信号。没有行走轨迹。 |
| device | `work_started/work_completed/work_stopped` 表示实际接触工作对象的复制人、对象和操作。停止时看 `aborted`。目标也可能是物品、种植箱或施工中的建筑。`device_state` 为开启时的可见设备基线，`device_started/stopped` 是自动运行转换，`device_operational/unavailable` 是可用性转换。只有实际操作事件能证明由谁操作。 |
| cells / pipes | `baseline` 为登记时的值，`changed` 为上次采样后元素、质量、温度或病菌等变化。质量精确到 0.001 kg，温度到 0.1 K。present=false 表示该层没有管段或线路。液管、气管质量零表示空管，固体运输管道无货时省略物质字段。运载管道记录经过的 duplicantIds，信号线路记录 signal，这三层同时记录 connections。 |
| meta | `settings`、`record_start`、`record_end` 和正常退出时的 `timeline_end` 供核对覆盖范围、授权与结束原因。 |

**登记范围**　使用当前世界已揭示区域的左下角全局坐标。`width,height` 默认 1，各 1–16 格。pipes 必传 layer，选 liquid（液体管道）、gas（气体管道）、tube（运载管道）、solid（固体运输管道）或 logic（信号线路）。cells 不传 layer。时长 `seconds` 默认 120，可选 1–1200。间隔 `interval` 默认 1，可选 0.2–10。共 8 项、64 格，包含玩家区域。标识限 1–32 个 ASCII 字母、数字、下划线或连字符，`ui-` 由面板保留。活动期间同名同参返回已有记录，不延长时长。到期后可再使用，同名多次记录可用起止时间区分。暂停时不采重复样本。高速模拟每帧最多检查一次，帧间短暂出现的内容可能漏过，不能把缺少变化当作流量为零。

**读档回退与缺口**　每次载入生成独立时间线。默认只读当前分支。同一存档编号可从 `timelines` 选旧 `session` 单独查，`active=false` 的证据不能直接当作当前状态。未分配编号的旧档第一次保存后才可跨重启追溯。另存为新档名或编号变化会隔离。不要把历史任务的完成当作本次已经完工。先看 `from/now`、`dropped` 丢弃数、`limited` 容量截断、`unreadable` 不可读页数及 `warning`，再回查 `crew/facility/machine/farm`。开启前、关闭期间、在途工作和未订阅区域可能没有完整起止记录。

**开销**　记录正文不进入存档、聊天、知识库和事件通知队列。临时页在 `%LOCALAPPDATA%\Lila.OniMcp\replay-v1`，每页 128 KiB，写满或约 60 游戏秒封页，保存与退出刷新。崩溃可能丢失尚未落盘的尾部。最多保留同档 4 条时间线，全部存档共用 512 页，封存正文最多 64 MiB。按时间过滤，过期整页回收，容量不足优先淘汰最旧页。内存的固定读写缓冲合计 256 KiB，另有至多四个后台写页，拥堵时报告丢弃。面板和 `storage.retainedBufferBytes` 统计字节缓冲，不含索引、临时 JSON、Unity 或操作系统文件缓存。关闭游戏后可删除此目录清空本机复盘，不影响原版存档。

## 玩家确认的读档回退

仅限本机宿主的 `oni_rollback`。普通助手、值守、计算脚本没有该工具。玩家在管理台提交「申请回档」或「请读档回退到第13周期」，游戏需暂停且本轮允许操作。先分析 `oni_history` 覆盖范围、关键工作、设备和局部事件，再在游戏内确认。省略周期时选择同殖民地最近的较早检查点。没有匹配项时停止。

| op | 输入及边界 |
|---|---|
| `list` | `request` 为本轮独立的肯定申请，`guard` 含当前 saveId、session、world、playerEpoch。只列同原版殖民地编号、同 MOD 存档号、同名且版本兼容的候选，最多 24 个。返回本次 id 和 targets，每项含 token、玩家界面的一基 cycle、可空 seconds、savedAt 和 auto。 |
| `prepare` | 提交本次 id、候选 target 令牌和分析 analysis（最多 120 字单行纯文本）。绑定 SHA-256，打开专用原生弹窗。 |
| `status` | 只带 id。等待时保持心跳，每次轮询检查身份、现场和有效期。没有任何批准命令。弹窗 60 秒、心跳中断超过 8 秒或玩家取消均失效。 |
| `cancel` | 只带 id。取消未消费提案，关闭专用窗口。 |
| `commit` | 只带 id。必须先有同一提案的原生同意点击，在 5 秒内一次性消费。另存当前进度、复核文件后原生加载。提交不等于加载完成，超时只查询状态。 |

`loaded` 收据含 source、saveId、target 和新 session。宿主仍须检查原存档、新会话、时间、暂停状态。`oni_test_confirm` 只处理普通提醒，`oni_ui`、游戏消息和值守批准均不能代替此点击。不要自动重试。详细设计见[回退与知识纠错](../../doc/oni/oni_stage4.md)。

## 沙盒实验

MOD 只读取玩家在游戏中启用的存档标志，不提供沙盒开关、调试开关或修改沙盒工具栏的命令。所有沙盒写操作走 `oni_execute`，游戏主线程逐项检查存档资格、暂停、活动世界和坐标。普通 `build` 和 `build_line` 仍下达施工计划。服务器中的[临时实验助手](../../doc/oni/oni_helper.md#临时沙盒实验)有更窄的权限。

```powershell
node client.mjs oni_query '{"queries":[{"group":"sandbox"},{"group":"sandbox_entities","search":"Seed","limit":5}]}'
node client.mjs oni_query '{"queries":[{"group":"sandbox_sample","world":0,"x":73,"y":118}]}'
```

- `sandbox` 返回存档资格 `enabled`、当前工具栏 `toolbarActive`、即时建造选项 `instantBuildSelected`、暂停与可写标志、活动世界、会话标识和可选剧情等。工具栏收起仍可用。普通 `oni_query` 的 `status` 也有 `sandboxEnabled`。
- `sandbox_sample` 读前景和背景元素、质量、绝对温度及前景疾病数据。实体生成用 `sandbox_entities`，支持 `search/offset/limit`，每页至多 100 项。建筑用 `building_defs`，材料用 `elements`。
- 每个动作都必须提供整数 `world,x,y`。自动化应再传上一步得到的 `session`，重载存档或重启后旧值会被拒绝。只有揭示工具能以迷雾格为目标。矩形从左下角向右上展开，`width,height` 默认 1，面积上限 256 格。
- 画笔参数为 `element,massKg` 和可选的 `temperatureK`（默认 293.15 K，范围 1–9999 K）。真空用 `Vacuum` 与 0 kg，其他元素为 0.001–100000 kg。支持结对提供游戏内的 `disease,diseaseCount`。背景层加 `backwall:true`，限固体或真空。

| 动作 | 附加参数与效果 |
| --- | --- |
| `sandbox_paint` | 矩形和画笔参数，替换范围内各格 |
| `sandbox_flood` | 同上，仅填充与左下格同元素且四向连通的部分，不越界 |
| `sandbox_sprinkle` | 矩形、画笔参数、0–1 的 `density` 和非负整数 `seed`，按固定种子散布 |
| `sandbox_heat` | 矩形和 `temperatureK` 或 `deltaK` 二选一，跳过无质量格与地基 |
| `sandbox_reveal` | 揭示矩形区域 |
| `sandbox_clear` | 清理矩形内可拾取物及动物，保留复制人 |
| `sandbox_destroy` | 擦除矩形内物体、环境和背景，可能连同跨界建筑一起移除。保护打印舱与复制人 |
| `sandbox_debris` | 固态 `element,massKg`，可选 `temperatureK`，投放散料 |
| `sandbox_spawn_entity` | `prefab` 取自原生沙盒实体列表，建筑请用即时建造 |
| `sandbox_remove_critter` | 移除目标格动物 |
| `sandbox_adjust_stress` | `delta` 为 −100 到 100，沿用原生工具的符号，正值降低压力。回执给出施加的数值变化，实际值查 `duplicants` |
| `sandbox_build` | `prefab` 和可选 `materials` 数组，按默认朝向、当前 DLC 和原生占地规则即时建成，不扣库存。管线分段放置后再连接 |
| `sandbox_connect` | `layer,x2,y2,connected`，接通或断开同层相邻的两段已建线路。查询 `layers` 的 `connections` 位值，左 1、右 2、上 4、下 8 |
| `sandbox_remove` | 可选 `layer`，移除以该格为锚点的单个可拆建筑，不返还材料 |
| `sandbox_story` | `storyId` 与显式 `allowSimulation:true`。原生模板会覆盖所在区域并临时运行模拟，完成后由原生流程重新暂停。仅回报已请求，务必另查状态与现场 |

下面的单格示例只适用于已授权的空白实验区。先核实坐标。沙盒写入会改变真实存档，批次首错停止，已执行项保留。绘制和销毁可能延迟到后续帧生效，存在依赖的步骤应分开发送，在读回预期结果后继续。可用 `cells`、`layers`、`facility` 对照 `oni_screenshot`。

```powershell
$state = (node client.mjs oni_query '{"queries":[{"group":"sandbox"}]}' | ConvertFrom-Json).results[0].data
if (!$state.writable) { throw '请先在已启用沙盒的开发档中暂停' }
$target = @{ world=$state.world; x=73; y=118; session=$state.session; temperatureK=296 }
$batch = @{ requestId=[guid]::NewGuid().ToString(); actions=@(@{action='sandbox_heat'; args=$target}) }
node client.mjs oni_execute ($batch | ConvertTo-Json -Depth 5 -Compress)
```

## 其他 MOD 接入

其他 MOD 可在主线程的 OnAllModsLoaded 中引用本 DLL 注册只读提供者。提供者自行决定公开哪些数据，返回不超过 65536 字符、深度不超过 32 的 JSON 对象，避免耗时 I/O。卸载时调用 Unregister。示例为演示数据。

```csharp
Lila.OniMcp.OniDataProviders.Register("Example.Mod", () => "{\"count\":3}");
```

随后用 `{"group":"mod_data","provider":"Example.Mod"}` 查询。未注册的 MOD 仅可通过 `mods` 获取元数据。没有开放任意反射、文件读取或脚本执行入口。

## 验证

`node test/bridge.mjs --exercise-live` 仅用于已暂停的测试存档，会短暂推进模拟，调整并恢复速度，在断开连接期间触发自动暂停，重连核验事件和回执后移除测试规则。离线测试和安装见 [README](README.md)。
