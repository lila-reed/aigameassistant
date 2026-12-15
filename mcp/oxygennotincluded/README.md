# Lila ONI MCP

《缺氧》进程内运行的 MCP Server，通过 Streamable HTTP 提供游戏状态、只读查询、受控操作、条件监测和事件补读。地址为 `http://127.0.0.1:18741/mcp/`。MOD 可独立调试，无需启动本仓库 Web 服务或配置模型。项目内游戏助手则由 Node.js 宿主校验权限，见[服务器说明](../../doc/oni/oni_helper.md)。

新会话先读[全流程交接](../../doc/oni/oni_handoff.md)和[实机测试手册](testing.md)。工具目录与当前参数以存档内 `node client.mjs oni_catalog` 为准，API 细节见[API 指南](api.md)。实体与系统查询字段分别见[实体数据](entity_data.md)和[系统数据](system_data.md)。旧版实测见[归档](../../doc/archive/oni/mod_tests.md)。

## 区域讨论

在 Lila → 通讯的消息记录旁点「框选区域」，拖选地图后可复制、插入回复或发送提问。点击聊天中的「查看区域」定位。授权、坐标格式与规划工具见[使用手册](../../doc/oni/oni_planning.md)。

## 区域蓝图

入档后打开 **Lila → 构建蓝图**，勾选图层后拖动。可编辑标记、复制、导入文本、存入玩家本地库或分享单份草稿。点击地图定位，预检通过后可确认批量施工。参见[操作说明和脚本示例](../../doc/oni/oni_blueprint.md)。

## 安装

游戏 DLL 不随 Git 分发。首次编译需要 .NET SDK、.NET Framework 4.8 目标包和本机游戏程序集。安装前先正常退出游戏。在本目录运行以下命令。

```powershell
.\build.ps1 -Install
```

脚本会生成 `bin/Lila.OniMcp.zip`，并把 MOD 文件安装到 Windows「文档」下的 `Klei\OxygenNotIncluded\mods\Local\Lila.OniMcp\`。只编译时省略 `-Install`。自定义存档根目录可用 `-ModsDir` 指向其 `mods` 目录。非默认 Steam 库可显式传入游戏目录。

```powershell
.\build.ps1 -GameDir 'E:\SteamLibrary\steamapps\common\OxygenNotIncluded' -Install
```

也可把已有 ZIP 解压到上述目录，确保 `Lila.OniMcp.dll`、`mod.yaml` 和 `mod_info.yaml` 直接位于 `Lila.OniMcp` 下。启动游戏，在「模组」中启用 **Lila ONI MCP** 并按提示重启。卸载时先禁用 MOD，退出游戏后移除其目录。

[构建脚本](build.ps1)按 `-GameDir`、`ONI_GAME_DIR`、Steam 注册表默认库的顺序定位游戏。每次从 `OxygenNotIncluded_Data/Managed` 复制项目依赖至 `lib/`，包括 Assembly-CSharp、Harmony、Unity、TextMeshPro 与 Newtonsoft.Json。更换游戏版本后重新构建。在仓库根目录用 `node scripts/check_oni_mod_libs.cjs` 检查本机库，按[游戏助手安装说明](../../README.md)初始化 Node 依赖。版本以 [mod_info.yaml](mod_info.yaml)、[工程](oni_mcp.csproj) 和实际加载日志交叉核对。

## 实机与离线验证

当前游戏内「接管模式」显示为灰色的「建设中」选项，无法选择或经旧平台同步启用。「训练」模式仍可选择和同步。通讯、玩家反馈及「训练反馈」设置继续可用。

0.34.0 新增新复制人的默认工作优先级和饮食许可，以及指定门的默认通行设置。先查询 `duplicant_defaults` 或 `door_settings`，再按[接口说明](api.md)设置并回读。门的默认通行规则也可能影响没有个人覆盖设置的现有成员。

可用 `oni_query` 的 `disinfection` 组读取全局自动消毒开关，再用 `oni_execute` 的 `disinfection` 动作修改并回读。该项只控制全局开关，不调整原生病菌阈值或设备自身许可。设备参数请查询 `device_settings` 并明确提供 `world,x,y`；该组不分页。

实机选档、部署、排障、脚本副作用和强制暂停保存流程统一见[实机测试手册](testing.md)。自动实机脚本 `node test/live.mjs` 会在主菜单请求加载最近兼容存档。仅当已确认最近档就是获准目标时使用。指定档应在主菜单显式载入并复核身份。**每次实机测试结束时，只要仍在存档，就必须暂停并重新确认 `paused=true`。保存后核验日志与文件。**

构建与离线夹具按[部署顺序](testing.md#修改部署和后台验证)执行。Windows 使用仓库配套 Node，CLI 依赖 `@modelcontextprotocol/sdk`。`node test/probe.mjs` 无需 npm 包，只核对协议和状态。

### 消息兼容性测试

只在单独的存档副本上执行容量测试。把不含消息的测试存档复制到本地存档目录的独立子目录 `Lila-Chat-Compat-20261213`，文件名用 `Lila-Chat-Compat-20261213.sav`。使用独立测试平台和数据库，副本可能与原档共享 saveId。关闭自动收件，打开副本并暂停，先用 `node client.mjs oni_messages` 确认列表为空。

1. 运行 `node test/chat.mjs --fill`。脚本检查当前存档文件名，连续发送 102 条外部消息和 1 条模拟玩家回复，检查只保留最新 100 条并确认已暂停。此操作会挤掉之前的消息。
2. 核实平台已同步消息，再保存退出，禁用本 MOD，加载同一副本。核对原版进入游戏，暂停并退出，保留副本原文件，不要重新保存。
3. 重新启用 MOD，加载同一副本并暂停，等待同一测试平台回灌。运行 `node test/chat.mjs` 验证消息顺序、方向和编号。恢复原存档前移走测试副本，避免自动续玩选中它。

## 本机 MCP 客户端

仅供受信任的本机开发客户端直连。服务拒绝带 Origin 的浏览器请求，不要将端口转发到公网。需要同机回环网络。命令权限见[接口表](api.md#连接和权限)，令牌由当前游戏进程生成于 `%LOCALAPPDATA%\Lila.OniMcp\control.txt`。不要把令牌写入仓库、日志或模型输入。项目内游戏助手不可绕过宿主权限校验直连。

```toml
[mcp_servers.oni]
url = "http://127.0.0.1:18741/mcp/"
```

支持 MCP `2025-06-18` 与 `2025-11-25`，请求返回无会话的 JSON，SSE 通道为 `/mcp/events/`。URL 保留末尾斜线。

## 维护

- [采集入口](src/mod.cs)在游戏主线程读取 Unity 对象。基础状态在 `Game.Update` 后每 0.5 秒采样，加载或销毁时清空。游戏升级后复核 Harmony 补丁、采样和动作接口。
- 周期用 `GameUtil.GetCurrentCycle()`，从 1 开始。存活数来自 `Components.LiveMinionIdentities.Count`，暂停取 `SpeedControlScreen.Instance.IsPaused`。多星球下网格宽高指全局格数。
- 本地 `.tools/`、游戏程序集、反编译结果与构建产物不进入 Git。

开发参考包括[原始讨论](../../doc/archive/oni/oxygen-not-included.md)、[ONI MOD 结构与元数据](https://github.com/Cairath/Oxygen-Not-Included-Modding/wiki/Mod-Structure)、[Harmony Postfix](https://harmony.pardeike.net/articles/patching-postfix.html)、[OniMcp](https://github.com/LIghtJUNction/OniMods/blob/main/mods/OniMcp/README.md)、[MCP 传输](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports)和[工具规范](https://modelcontextprotocol.io/specification/2025-06-18/server/tools)。
