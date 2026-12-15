# 缺氧 MOD 实机测试与排障手册

本文说明当前可复用的检查、部署和实机验证流程。游戏版本、已加载 DLL、存档和运行状态都必须现场读取。历史结论见[实测归档](../../doc/archive/oni/mod_tests.md)。工具参数以 [API 指南](api.md) 和游戏内 `oni_catalog` 为准。助手及服务器流程见[新会话交接](../../doc/oni/oni_handoff.md)与[服务器说明](../../doc/oni/oni_helper.md)。

## 写入前检查

1. 阅读 [AGENTS.md](AGENTS.md)，确认任务属于文档、离线开发、游戏内实测或服务器验证。MOD 本地 MCP 可独立使用。验证项目助手或网页时才启动本仓库服务。
2. 先复用已运行的游戏。读取 `oni_get_status`、`difficulty`、`status` 和 `sandbox`，核对存档名、`saveId`、`session`、活动世界、周期、暂停状态及目标实体。历史存档名和坐标只是线索。目标不符时停止所有写入。
3. 先写清成功条件和需要回读的证据。任务操作和最终效果分开核验。超时、断线或部分失败后先查回执与现场，不得盲目重发批次。
4. 有限推进前设置游戏内截止暂停监测，记录并在结束时恢复原速度。异常、中断和重连后仍须核实暂停状态。

## 现场检查与启动

以下命令在本目录用 PowerShell 7.3+（原生参数传递采用 Windows 或 Standard 模式） 执行。建议使用仓库配套 Node。启动异常先看进程、日志和 MCP 三处证据。

```powershell
$log = Join-Path $env:USERPROFILE 'AppData\LocalLow\Klei\Oxygen Not Included\Player.log'
$oni = Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'Klei\OxygenNotIncluded'
Get-Process -Name OxygenNotIncluded -ErrorAction SilentlyContinue
Get-Content -LiteralPath $log -Tail 80
node client.mjs oni_get_status
```

| 当前情况 | 下一步 |
|---|---|
| 未运行，需要自动实机探针 | `node test/live.mjs` 自动启动。在主菜单会请求加载最近兼容档，读档后探测并尝试暂停。可能载入测试副本或自动存档，运行前应确认最近档就是获准目标。当前已读档时复用，不会切档 |
| 未运行，需要指定档或新开局 | 从 Steam 启动《缺氧》（应用 457140），等待主菜单。本路径不要先跑 live.mjs |
| MCP 连接失败 | 看日志是否已出现 Lila.OniMcp 监听记录，启动中继续等。核实 MOD 是否启用、端口 18741、DLL 和本轮令牌。不要反复启动游戏 |
| starting、loading | 等待。主菜单未读档时状态工具可能返回 isError，同时仍有 phase。新建和读档回执只表示排队，不重复提交 |
| menu | 最新档用 `oni_load_latest`。指定档用下方命令。仅创建新档时使用新游戏脚本 |
| blocked 或继续不可用 | 不凭此推断有弹窗。查日志中的 Menu、active、covered、resume-visible/hidden，检查是否有当前 DLC 兼容存档。若原生继续不可用，空闲主菜单可以尝试精确指定兼容档。查失败日志，排除重名或不存在 |
| 已有 cycle、paused 等数据 | 执行下方核对。若是其他存档，先停止写操作。按用户授权正常保存退出再重启选档，不能直接强制结束 |

```powershell
# 仅在主菜单且确认目标时执行这一条，传文件基名，不传路径或 .sav
node client.mjs oni_load_colony '{"name":"已核实的存档文件基名"}'
```

```powershell
# 读档完成后
node test/probe.mjs
node client.mjs oni_query '{"queries":[{"group":"status"},{"group":"difficulty"},{"group":"sandbox"}]}'
node client.mjs oni_assist
node client.mjs oni_watches
node client.mjs oni_history
node client.mjs oni_catalog
```

探针只检查连接与状态字段。先确认目标，再暂停操作。CLI 每次新建连接，自动读取本机令牌。游戏重启会重建令牌，禁止把令牌写入日志、模型输入或仓库。测试脚本可以检查进程，普通助手只能报告连接失败或尚未读档。

## 修改、部署和后台验证

先按 [README](README.md) 准备依赖。从本机 Steam 游戏程序集编译，游戏更新后重新核对 API 和日志。逐条执行，失败时先处理错误。

```powershell
.\build.ps1
dotnet build test/fixture.csproj -c Release
node --test test/offline.test.mjs
```

离线夹具监听 18742，覆盖协议、权限、事件、重连和重复请求。手动调试可单独运行 `.\test\bin\Release\net48\fixture.exe`，输入 `pause`、`run` 或 `clear`，在另一终端用 `node test/probe.mjs http://127.0.0.1:18742/mcp/` 检查。样本有效期 5 秒。它不能证明 Unity 内部操作成功。通过后选择一种部署方式。

- 首次安装或游戏已退出，用 `.\build.ps1 -Install`，按 README 在游戏中启用。仅构建不会更新游戏目录。
- 运行中更新用 `.\update.ps1`。存档中先正常保存退出，主菜单直接退出。脚本安装后自动启动并尝试续玩，随后重新核对档名。仅需退出时可用 `node test/live.mjs --quit`。指定档测试改用分步部署，先核实当前活跃档及退出授权，正常退出后运行 `.\build.ps1 -Install`，单独启动游戏，等主菜单后按名称读档。
- 后台专项用 `.\update.ps1 -Background` 或 `node test/live.mjs --background`，等待窗口失焦。核对 focused=false、日志、状态时间变化和最终暂停。锁屏、休眠和挂起不在该测试范围内。
- 若确实需要玩家切换窗口、解决 Steam 登录或关闭遮挡，说明具体阻塞点，仅请玩家完成这一步，继续轮询。不能确认暂停时立即报告。

```powershell
Get-FileHash 'bin/Release/net48/Lila.OniMcp.dll', (Join-Path $oni 'mods/Local/Lila.OniMcp/Lila.OniMcp.dll') |
  Select-Object Path,Hash | Format-List
```

比较完整 SHA-256。自定义文档或 MOD 目录按实际位置调整。磁盘 DLL 相同仍需确认游戏是在安装后加载的。

## 选择合适的测试入口

下表各行独立，不能串成一键执行清单。先确认测试目标，避免多个脚本并发控制同一游戏。

| 本目录命令 | 前提、作用与副作用 |
|---|---|
| `node test/activity.mjs` | 暂停并关闭通讯窗口和旧提醒。检查待命、读写记录、视图、弹窗、确认、去重及截图 |
| `node test/bridge.mjs --exercise-live` | 已暂停开发档。短暂运行，断开客户端，验证游戏自行暂停、重连补读及回执 |
| `node --import tsx --test server/scripts/test/oni_channels_live.ts` | 从仓库根运行。指定 `ONI_TEST_ACCOUNT=personal` 和 `ONI_CHANNEL_SAVE` 为当前沙盒开发档编号。须暂停、待机、未绑定值守，停用其他平台同步。用隔离服务和 Terra 检查等待讲解、理论问答、查重、两条私聊、同号报告和中止退出。结束后确认待机，暂停保存，退出游戏清空测试消息缓存，再恢复正式平台 |
| `node test/chat.mjs --fill` | **只在指定空白副本**。覆盖历史容量，发送 102 条消息及 1 条模拟回复。按 [兼容性步骤](README.md#消息兼容性测试) 禁用 MOD 读档，再重新启用并用不带 --fill 的脚本核对 100 条历史 |
| `node --test test/range_live.mjs` | 仅用于[已核实的三个样本区域](../../doc/archive/oni/planning.md)。设置 `ONI_RANGE_SAVE` 与 `ONI_RANGE_COLONY`，确认暂停、无值守、世界 0、聊天关闭、选区在屏幕上且未被侧栏遮挡。默认发 3 条游戏提问，已有回信时设 `ONI_RANGE_REUSE=1` 可复测定位。另从仓库根目录运行 `node --import tsx --test server/scripts/test/oni_planning_live.ts`，需另设 `ONI_TEST_ACCOUNT=personal`，消耗 Terra 订阅。可选 `ONI_RANGE_REPLY=1` 实发三条识别回信，`ONI_RANGE_DRAFT=1` 实测草稿续接并发送一条建议。结束照常暂停保存 |
| `node --test test/blueprint_live.mjs` | 指定 `ONI_BLUEPRINT_COLONY` 和 `ONI_BLUEPRINT_CELL=world,x,y`。暂停沙盒、无值守，草稿为空且五层全选。目标格要在面板外可见，叠放梯子、背景墙、气管、电线、固体散料，格内有氧气，右邻可见且可点击。会修改并清空草稿、保存截图，并测试拒绝私库与建造按钮。需在本次入档未读取私库时运行。布置与清理由实验者完成。另见 [玩家操作与 Terra 验证](../../doc/archive/oni/blueprint.md) |
| `node --test test/sandbox_live.mjs` | 设置 ONI_SANDBOX_PAIR 为实际的 world,x,y，指向水平相邻的两个可见、无病菌、各层为空的纯氧格。脚本会重绘格子，验证沙盒资格、会话、线路、建造和清理，缺变量时跳过 |
| `node test/modules_live.mjs` | 仅适用于[旧实验](../../doc/archive/oni/modules.md)的固定布局，要求暂停。检查四房、九设备和八处种植设施。改建后先核对脚本坐标与预期 |
| `node test/modules_live.mjs --fruit 1200` | 两组刺花接近成熟时使用。实际推进并保存，参数为游戏秒上限。记录同格新果实和生长重置。超时先区分未成熟、停长与漏采样 |
| `node test/new_colony_live.mjs survival` 或 `node test/new_colony_live.mjs no_sweat` | 只在确认的主菜单使用。创建 `MCP-...` 命名的新殖民地/独立存档，采用原生预设、随机地图和默认三人。短暂推进约 30 游戏秒并保存。它会产生新档并可能改变自动续玩目标。`--check` 只跳过新建请求，仍要求连接到已运行存档、验证首周期条件、推进并保存，绝不是只读检查。脚本结束时暂停并清理本次监测规则。 |

服务端、模型及网页的检查见[开发验证](../../doc/oni/oni_helper.md#开发验证)。核对脚本是否因缺少环境变量而跳过。

## 自编实验的操作顺序

1. **建立基线。** 暂停，记录原速度、档名、周期、timeSeconds、世界、沙盒 session、已有监测和目标实体。先查 survey，再用 cells、layers、facility、build_check 小范围复核。区域超过 256 格就分块，每批最多 16 组。核对可见范围、供料、液体边界和复制人位置。
2. **区分两组。** 沙盒组在已授权区域内准备环境、实体和瞬建设施，使用当前 session。普通组保留空地，用原生挖掘、建造、接线、播种和运输。记录沙盒补给、普通材料和已解锁科技。搭建完成后截图，切回普通操作验证。不要把沙盒供料当成生存模式自给。
3. **提交与复查。** 用 oni_execute，每批新 UUID，每次最多 16 项。首错停，前序可能已生效。超时先核对当前会话，在回执窗口内用相同编号和相同参数重试。切档或重启后先重查，不重放旧批次。
4. **有限推进。** 只在获准运行时先用 oni_watch 注册唯一 id，query 取 status，path 为 timeSeconds，op 为 gte，value 为当前总秒数加预算，once 为 true，action 为 pause。确认注册成功后才设置速度并 resume。另设墙钟超时，轮询健康、呼吸、热量、压力和模块数据。玩家暂停、异常、失联或任务取消时停止推进，不自动再次 resume。
5. **独立验证。** 记录提交、施工、完工、运行、产出各阶段。故障实验先留正常样本，每次只改变一个关键条件。用普通操作修复，运行后复测。允许等待时由程序采样，避免每次轮询都调用模型。原始样本可按任务写到仓库根 .bin 下，记录游戏时间、查询、结果和判定理由。
6. **断线与截图。** 另开终端用 `node client.mjs listen` 订阅，重连按事件序号补读。gap 或 session 变化时重查状态和规则。截图先用 camera 移镜头，按需切 overlay，等待画面稳定再执行 `node client.mjs oni_screenshot`。返回的是预定路径，等待 PNG 落盘后打开检查，最后恢复视图。普通助手不能自行模拟玩家回复或截图。

## 常见误判

| 现象 | 排查与处理 |
|---|---|
| 工具报坐标越界、未知参数 | 先看目录，power 需要 x,y，不能带 world。区分全局格、world 和实体 id。检查每个 results 的 error，不能只看 HTTP 成功 |
| 读档后材料为零 | 等待统计刷新，区分地面物品、建筑库存、可用量和建造备料。见[实体读取](entity_data.md) |
| 建筑已完成却不起作用 | 查原料、运送路径、启用状态、功耗、产出和积压。堆肥需翻堆，两座会争料。临时调整优先级后恢复。滚动均值可能滞后 |
| 接线后仍未供电、管中有水却停流 | 分清工地和已建段，核对两端连接位、层名及回路。泵有电但 0 W 时查源池、背压和接收池水量变化。空池停机符合预期 |
| 植株或房间判断反复变化 | 播种后 selectedSeed 可清空。canGrow 为真仍可能停长。刺花逐株查光照和灯功耗，其他光源会干扰。装饰植物查本体温度、萎蔫与装饰资格。房型变 Neutral 且面积暴增时检查门上方和梯井缺口 |
| 有建筑掩埋提示，但梯子显示可运行 | 交叉查 facility.solid、cells 和 layers，分页检查建筑。确认上方无继续落沙、脚下有支撑，普通 dig 清沙后复查路径和其他被埋物 |
| Agent 空转、误拒绝、输入超限 | 保留原生字段名和坐标，合批读取最少证据。纯电线格无主体设备不代表缺电线。固定计算、重查和回读交给 TS，策略选择留给模型。查任务日志及 usage，区别输入、缓存、输出、请求数和实际耗时 |

## 数据复盘测试

- 暂停沙盒中用 `oni_ui` 的 tab=history、click=area 和当前 difficulty.session 打开选区，用 oni_test_blueprint 的 rangeDrag 框选，rangeClose 取消或 rangeApply 确认。核对超限提示、不同图层的 ui- 订阅范围和 baseline，结束时逐项关闭本次记录。
- 参照[复盘 API](api.md#数据复盘)记录覆盖、缺口和时间线。查 `oni_history` 的 `storage`、`dropped`、`limited`、`warning`。容量测试用 `.\test\bin\Release\net48\fixture.exe --replay-stress`，与游戏进程分开计量。
- `node test/replay_live.mjs` 仅用于暂停、复盘设置默认且无活动订阅或其他控制者的授权沙盒档。它会操作界面并改回默认开关。`--run 1201` 还会推进两周期并保存，先核实生存条件。
- 工作分配和规划实测要从真实施工追踪运料、施工、完工和使用。核对工作者、工单、设备、坐标、时间及实际结果。空闲样本只作对照。[旧场地与实测](../../doc/archive/oni/mod_tests.md#数据复盘测试)

## 每次收尾

游戏收尾和助手服务停机分别核实。涉及 Agent 时按[每轮用量复盘](../../doc/oni/oni_helper.md#每轮用量复盘)保留日志。完成下列游戏检查、确认任务和审核写盘后，按[开发收尾](../../doc/oni/oni_handoff.md#测试与收尾)关闭游戏助手服务器并核实进程与端口。

不论成功、失败或中断，只要仍在存档中，立即暂停并重新查询确认 `paused=true`。无法确认时停止其他游戏操作并报告。已处于主菜单或游戏已退出时无需重新读档。确认目标档后恢复原速度、临时优先级和视图，停止本次值守，只清理本次创建的监测与复盘订阅，再显式保存。

```powershell
node client.mjs oni_pause
Start-Sleep -Milliseconds 1000
node client.mjs oni_query '{"queries":[{"group":"status"},{"group":"difficulty"}]}'
node client.mjs oni_watches
node client.mjs oni_history
```

确认暂停、存档身份和本次清理结果后保存。禁用 MOD 读取[兼容性副本](README.md#消息兼容性测试)时保留原文件，不要保存。若另开终端，先按[启动检查](#现场检查与启动)设置 `$log`。

```powershell
$batch = @{requestId=[guid]::NewGuid().ToString(); actions=@(@{action='save'})} | ConvertTo-Json -Depth 5 -Compress
node client.mjs oni_execute $batch
node test/probe.mjs
Get-Content -LiteralPath $log -Tail 20
```

检查 `saved=true`、探针 `paused=true`、`Player.log` 中保存路径，以及目标存档的更新时间和文件长度。需要退出时走正常保存退出流程。交接记录写明游戏版本、已加载 DLL 哈希、存档身份、周期、测试范围、结果、未验证项和最终暂停/保存状态。

若测试涉及回档，必须先复盘，并取得玩家在游戏内对具体目标的明确同意。提醒、沙盒许可、测试授权或 AI 输出不能代替同意。未获明确同意时仅做只读调查、取消演练或隔离模拟。详见 [API 回退说明](api.md#玩家确认的读档回退)。

## 接管模式兼容回归

- 离线合约验证「接管模式」不可选，旧平台同步和确认都不能启用；同时验证训练模式本地申请、平台确认、参与者离线限制与训练权限。核对聊天、玩家反馈和训练反馈设置及投递。

## 开局任务与连续重抽回归

[0.30.0 实测对照](../../doc/archive/oni/opening_030.md)。游戏更新后核实原生 `OnReshuffled` 是否仍在生成新属性后同步触发。区分单轮回执缺失 `roll_timeout`、整次筛选到期 `timeout` 和主动停止 `stopped`。

- 离线运行 `oni_new_game.test.ts`、`oni_service.test.ts`、`oni_search.test.ts` 和 MOD 合约测试。覆盖临时分区、按档迁移、草稿确认、接管模式兼容、重抽额度和搜索筛选。
- 实机只在空闲主菜单用独立测试会话进入选人，勿动玩家正在挑选的候选。实践任务只授权一次调用，限时 10 秒，第二槽要求单兴趣、挖掘或建造且挖掘属性 99。核对一次 setup_until、多轮重抽、timeout、其他两人不变。再用已满足的表达式确认零轮达标，测试 stop 后确认 running=false。
- 原生界面点「返回」，核对 phase=menu。同一进程再次进入选人，核对新 revision、auto.rolls=0，再退回主菜单。全程不点「启程」。
