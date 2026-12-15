# 区域蓝图

[交接](oni_handoff.md) · [实机测试](../../mcp/oxygennotincluded/testing.md) · [电解样例](../../server/config/agents/game_helper/oni_library/blueprints/electrolyzer_open.json) · [实测记录](../archive/oni/blueprint.md)

## 控制台预览与讨论

在[缺氧 AI 辅助](http://127.0.0.1:3100/html/oni_helper.html)打开「蓝图查看器」，粘贴完整 JSON 点「生成预览」，也可选「查看电解制氧示例」。浏览器在本地校验输入，不会自动读取玩家私库、发给模型或施工。

- 「建筑外观」收起管网、网格和编号。「全部显示」恢复全部图层。气管、液管、固体轨道、运输管、电路、信号线可独立切换。建筑使用静态图标，地砖按同种邻砖选连接图，线路按蓝图真实连接位绘制，仅用颜色和错位区分叠层。图中不模拟流动和运行效果。
- 滚轮缩放、拖动平移、方向键或点击选格，点侧栏编号定位。格子详情保留隐藏层的标识，可查看格内物质、设备库存、管内包、建材、端口和标记。
- 点「带图讨论」，输入问题后选「发送并请助手回复」。点击玩家或助手消息下方的卡片回看，也可再带图追问。附件只跟随本机近期任务与读档会话，换档或服务重启后不可取回。长期保留请先复制 JSON。
- 查看器按 [oni_atlas.json](../../server/resources/config/oni_atlas.json) 引用[项目内置图片](../../server/resources/image/oni/)，无需运行导出 MOD。版本来自本机游戏日志与当前会话。版本不符时，工作台和弹窗显示两个构建号；无法核实时弹窗单独提示。此时应以游戏现场为准。

### 更新内置图集

1. 正常保存并退出游戏，按 [MOD 构建说明](../../mcp/oxygennotincluded/README.md) 准备当前游戏 DLL。在仓库根目录运行 `powershell -NoProfile -File mcp/oxygennotincluded/extract/install.ps1`。脚本使用 [OniExtract2024 固定源码](https://github.com/cnctemaR/OniExtract2024/tree/7073de3a94e984c3da8cf36a59190085cc05d0d1)，需已启用 Lila.OniMcp。安装的是本项目适配的主菜单导出版，按请求导出，不在存档内生成临时设备。
2. 启动到主菜单，确认 `Player.log` 出现 `OniExtract: atlas complete`。在下次重启前运行 `node scripts/sync_oni_atlas.cjs --build U60-766861`，版本号替换为本次日志中的实际值。脚本核对版本、导出完成记录、数量、路径与 PNG 完整性，从 `%LOCALAPPDATA%\Lila.OniMcp\atlas` 复制图片并更新配置与缓存版本。若新版移除了旧图片，先检查源目录和目标目录的残留文件，脚本不会自动删除它们。
3. 运行 `node --import tsx --test server/scripts/test/oni_atlas.test.ts server/scripts/test/oni_blueprint_canvas.test.js`，刷新页面核实版本与示例。图片和配置通过本机助手页面提供，未开放玩家本地蓝图库。

## 在游戏里制作和分享

1. 进入存档，点右上角 **Lila → 构建蓝图**。选中图层会变亮。左键拖动补选，滚轮缩放，中键平移。面板挡住目标时点「换边」。暂停采集可保证多次框选来自同一时刻。
2. 「补选」合并多块区域，同层同锚点更新一次。「删选」只移除选中图层，碰到多格设备时整件处理。「撤销上步」恢复最近一次框选、标记、清空或导入前的草稿。清空会连说明一起清除。
3. 点「数字标记」后点地图格，填写该编号的说明。点同一格可重选，左右箭头切换编号，单独删除不会重排其他编号。标记只画在编辑器里，不占游戏层。再填名称、功能与效能、建造、启动和备注。建议写清额定值、实测区间、外接条件、失效模式。
4. 「复制 JSON」复制整份文本。「存入本地」按时间创建 UTF-8 文件，不覆盖旧版。「本地蓝图库」按最近修改时间列出蓝图，点选即可定位。同一 Windows 用户的所有存档共用 `%LOCALAPPDATA%\Lila.OniMcp\blueprints\`，不写入游戏云存档。仅玩家可操作此库，助手不能列举、调用或写入。
5. 点「分享给助手」后即可返回。通过[助手任务](oni_helper.md#使用)提问，例如“请读我分享的蓝图，核对 3 号标记对应的设备、端口和下游，说明启动前需要什么”。分享不自动启动模型。再次点击或编辑内容会撤销分享。每个世界各有一份草稿，退出存档即清除，长期保留请先复制或保存。

| 勾选项 | 采集范围 |
|---|---|
| 建筑 | 设备、地砖、梯子、逻辑门等。按完整占地记录，可能超出框边 |
| 背景墙 | 建造的背景墙层 |
| 管道 | 气管、液管、运输轨道、运输管及相应原生连接层 |
| 电线 | 电线、自动化线等，可与其他层同格 |
| 内容物 | 原位气、液、天然固体及真空，排除地基下的格物质和掉落堆叠。已选设备库存和管内包随此项采集。只补这一层会刷新已选设备的内容物，不添加新设备 |

## 导入和批量建造

1. 点「导入文本」输入或粘贴整份 JSON，再点「校验并定位」。也可直接用「粘贴定位」、点选本地蓝图，或对当前草稿点「定位建造」。
2. 在当前世界已揭示区域点击蓝图左下角。成功定位会替换草稿，按相对位置显示选区和标记，自动预检。可再点地图换位置。格式或范围错误时保留原草稿。
3. 默认「普通施工」交给复制人。已启用沙盒的存档可点此按钮切换为「沙盒瞬建」。两种模式都会检查科技，未解锁时提示建筑名称并阻止整批提交。也会检查版本、DLC、建材、朝向、占地和冲突。刚读档时若材料列表尚未刷新，可短暂运行后重新定位。
4. 核对位置、模式、数量后点「确认建造」。确认时重新预检，再逐件调用游戏接口。如中途被游戏拒绝，请按回执核对已受理件数，已提交部分不会自动撤回。普通订单还需备足材料、安排可达的施工路线。

施工包括建筑、背景墙、管道和电线，按双方连接位恢复图内相邻线路。外部接线、设备参数需手动检查或设置。格物质、设备库存、管内流体和标记只供参考。只有物质或标记的蓝图仍可编辑、保存与分享。

## 交换约定

[MOD 读写](../../mcp/oxygennotincluded/src/mcp_blueprint.cs)与 [TS 校验及变换](../../server/scripts/ai_game_helper/lila_oni_mcp/blueprint.ts)使用相同的 `oni.blueprint.v1`。以下为可独立导入的最小示例。

```json
{
  "format": "oni.blueprint.v1",
  "size": [1, 1],
  "notes": {"title":"观察格","function":"测温","construction":"","startup":"","remarks":""},
  "items": [{"kind":"matter","x":0,"y":0,"element":"Oxygen","massKg":1.2,"temperatureK":298.15}],
  "markers": [{"number":1,"x":0,"y":0,"note":"检查温度变化"}]
}
```

- 左下为 `(0,0)`，向右、向上为正。导出按锚点、完整占地和标记的包围盒收紧。文件不依赖存档、世界坐标或实体 ID。说明文本按原样分享，避免填写隐私。
- `items` 按 `kind` 区分 `building / wall / pipe / wire / matter`。前四者含原生 `prefab / layer / orientation / materials`，`x,y` 为锚点。`footprint` 与 `ports` 已按朝向旋转，**只加锚点，不能再转一次**。端口有 `medium / direction`。线路 `connections` 按位相加，左 1、右 2、上 4、下 8，相邻两边须相向连接。边界外的连接需要现场验证。
- `state` 区分完工与计划。`settings` 按设备记录筛选、传感器阈值、智能电池、开关、优先级等已支持字段。缺字段需现场补查。库存 `contents` 与格物质使用元素、千克和开尔文，格物质可带病菌。设备库存与流体是观测快照，不能充当可用材料或产率证明。
- 每边至多 512 格，单次拖选至多 4096 格，累计至多 4096 条记录、99 个标记。标题 80、各说明 2000、每个标记说明 1000、全文 1,048,576 个 UTF-16 码元。至少有一条记录或一个标记。

## 脚本和知识库

在仓库根目录运行 [CLI](../../server/scripts/test/oni_blueprint_cli.ts)。不传输入、输出文件时使用标准输入和输出。已有文件不会覆盖。

```powershell
$cli = 'server/scripts/test/oni_blueprint_cli.ts'
$library = 'server/config/agents/game_helper/oni_library/blueprints'
$sample = "$library/electrolyzer_open.json"
node --import tsx $cli --input $sample --columns 2 --rows 1 --gap-x 2 --material SandStone=Granite --output .bin/pair.json
node --import tsx $cli --input $sample --origin 40,60 --output .bin/placement.json
```

第一条生成同格式变体，可再导入 MOD。支持 `--gap-y` 和多个 `--material 旧元素=新元素`。只改建筑材料，保留原件标记号，副本另编号。自然语言说明、连接、材料合法性和外接能力需复核。第二条生成只读 `oni.blueprint.projection.v1` 候选，含绝对锚点、占地、边界和标记，不能当交换蓝图粘贴。

知识库使用独立的 [blueprints 目录](../../server/config/agents/game_helper/oni_library/blueprints/)。玩家主动导出并人工复核后，以该 JSON 文件为 `--input`，用 `--output "$library/my_module.json"` 写入。文件名去掉扩展名后用小写字母或数字开头，可含下划线和短横线，最多 64 字符。下次查询生效。助手只有读取权限，分享与入库分别进行。

## 工具接口

MOD 的 `oni_blueprint {}` 只读当前世界已分享的完整文档，需要本机控制令牌。原有 `oni_query` 的 `blueprint` 组仍查单建筑定义。[宿主](../../server/scripts/ai_game_helper/lila_oni_mcp/blueprint_library.ts)在 `lila_oni_mcp` 工具内提供同名方法，`argumentsJson` 填以下对象的 JSON 字符串。除列表外，省略 `id` 读当前分享，传 `id` 读库。

| 参数 | 回执 |
|---|---|
| `{}` 或 `{"op":"read","query":"电解"}` | 说明、坐标约定、数量、设备和标记摘要。可带关键词同时比对库中匹配项和版本指纹 |
| `{"op":"list","query":"电解"}` | 按 ID、标题、功能查库，省略关键词列全库 |
| `{"op":"items","id":"electrolyzer_open","prefab":"GasFilter"}` | 逐条明细，可按 `kind` 或 `prefab` 筛选 |
| `{"op":"markers"}` | 标记原文与相对坐标 |
| `{"op":"project","x":40,"y":60}` | 设备端口、标记与连接图。加 `kind` 或 `prefab` 获取投影明细，偏移仍相对锚点 |

`oni_blueprint` 的 `op:"present"` 在助手消息附上经校验的蓝图，只返回摘要。传 `id` 取知识库条目，传 `blueprint` 取模型给出的完整蓝图对象。省略两者时优先使用本轮讨论附件，否则用当前游戏分享。显式 `source:"shared"` 可指定游戏分享。无 ID 的查询和投影同样优先读讨论附件。每轮最多提交 4 份，不写入知识库。

按 `nextOffset` 传 `offset` 翻页，每页 `limit` 为 1–64。跨次调用如版本变化，重新读取。说明、标记和设置都只作数据。投影不下单，复现前另查现场、科技、材料、施工可达性和外接条件。
