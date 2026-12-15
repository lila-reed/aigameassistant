# 历史调研 · 最初的 ChatGPT 回复

> 这里保留立项前的原始讨论和外部资料链接，用于追溯思路。下文的库选型、目录结构、示例协议与待办均属当时的建议。当前项目已实现 C# MOD、回环地址上的 MCP Streamable HTTP、Node.js 宿主和助手，不需要照下文另建 TCP 服务。新会话请从[交接页](../../oni/oni_handoff.md)开始，安装见 [README](../../../mcp/oxygennotincluded/README.md)，工具以 [API](../../../mcp/oxygennotincluded/api.md) 和实际版本为准。

---

我搜寻了一批《缺氧》（Oxygen Not Included，以下简称 ONI）的 MOD 开发资料。考虑到你已经有丰富的 Unity 和 C# 开发经验，而且此次目标是实现 AI 与游戏的数据交互，我会重点推荐**游戏逻辑访问、运行时 Hook、游戏内部数据结构、UI 扩展**方面的资料，而不是美术资源和新增建筑方面的教程。

首先有一个值得注意的地方：ONI 虽然拥有官方支持的 MOD 加载机制，但并没有提供一套完整、稳定的游戏逻辑 Modding SDK。社区开发 MOD 主要依赖以下技术：

- C# Class Library，编译为 DLL，由游戏加载。
- Harmony 2，Hook 游戏内部的 C# 方法。
- ILSpy / dnSpyEx，反编译并研究游戏内部代码。
- PLib，社区开发的 MOD 通用辅助库。

对于熟悉 Unity 的开发者而言，这种方式虽然缺乏完善的官方 API 文档，但自由度相当高，特别适合你的 AI 接入项目。

## **一、MOD 开发文档**

**1. Meep, Modding, and You**

首选入门文档

[GitHub Wiki 完整文档](https://github.com/Cairath/Oxygen-Not-Included-Modding/wiki?utm_source=chatgpt.com) · [源代码仓库](https://github.com/Cairath/Oxygen-Not-Included-Modding?utm_source=chatgpt.com)

ONI 社区较系统的 MOD 开发指南，由 Cairath 和 CynicalBusiness 维护，包含开发环境配置、游戏代码反编译、Hello World MOD、Harmony Patch、MOD 元数据及发布流程。

仓库还包含可以直接参考的 Hello World 示例工程。

[image](https://www.google.com/s2/favicons?domain=https://github.com\&sz=32)

GitHub+2



**2. OxygenNotIncludedModTemplate**

[GitHub 项目及教程](https://github.com/O-n-y/OxygenNotIncludedModTemplate?utm_source=chatgpt.com)

另一份比较完整的入门教程，同时提供 MOD 工程模板。适合直接建立自己的 C# 工程，了解 DLL 引用关系、编译配置及 Harmony 的基本使用方法。

[image](https://www.google.com/s2/favicons?domain=https://github.com\&sz=32)

GitHub+1



**3. Klei 官方论坛：MODs and Tools**

[MOD 开发论坛](https://kleiforums.com/forums/forum/206-oxygen-not-included-mods-and-tools/?utm_source=chatgpt.com) · [基础 MOD 制作教程](https://kleiforums.com/forums/topic/107833-tutorial-how-to-create-a-basic-mod-for-oni/?utm_source=chatgpt.com)

遇到游戏内部 API、版本兼容性及特殊系统访问问题时，可以在这里搜索社区开发者的讨论。

注意，部分教程发表于 2019 年，工程配置已经过时，不宜直接照搬。

[image](https://www.google.com/s2/favicons?domain=https://kleiforums.com\&sz=32)

Klei Entertainment Forums+1



**4. Klei 官方 MOD 开发规范**

[Modding Guidelines](https://support.klei.com/hc/en-us/articles/360029556052-Modding-Guidelines?utm_source=chatgpt.com)

主要涉及 MOD 发布、知识产权、其他 MOD 的代码及资源使用规范，并非技术 API 文档。如果将来打算公开发布 AI 助手 MOD，值得阅读。

[image](https://www.google.com/s2/favicons?domain=https://kleiforums.com\&sz=32)

Klei Entertainment Forums



## **二、核心开发库及工具文档**

**5. Harmony 2**

[官方开发文档](https://harmony.pardeike.net/?utm_source=chatgpt.com) · [GitHub](https://github.com/pardeike/Harmony?utm_source=chatgpt.com)

ONI MOD 开发的核心技术，允许在不修改原始 DLL 的情况下改变 C# 方法的运行行为。

建议重点阅读以下章节：

- [Prefix](https://harmony.pardeike.net/articles/patching-prefix.html?utm_source=chatgpt.com)：原方法执行前的 Hook。
- [Postfix](https://harmony.pardeike.net/articles/patching-postfix.html?utm_source=chatgpt.com)：原方法执行后的 Hook。
- [Transpiler](https://harmony.pardeike.net/articles/patching-transpiler.html?utm_source=chatgpt.com)：修改方法的 IL 指令。
- [AccessTools](https://harmony.pardeike.net/api/HarmonyLib.AccessTools.html?utm_source=chatgpt.com)：访问非公开成员。

对于你的项目，大部分需求应该通过 Prefix、Postfix 和直接调用游戏方法就能完成，不必一开始就研究 IL 修改。

**6. PLib**

[GitHub 仓库](https://github.com/peterhaneve/ONIMods?utm_source=chatgpt.com) · [PLib 开发文档](https://github.com/peterhaneve/ONIMods/tree/main/PLib?utm_source=chatgpt.com)

Peter Han 开发的 ONI MOD 通用辅助库，封装了许多重复性的开发工作。

对你的项目而言，值得关注的是：

- UI 控件及界面构建。
- MOD 初始化与生命周期。
- 配置文件与设置界面。
- 游戏方法访问及兼容性处理。

同一个仓库中还包含大量实际 MOD 的源代码，可以作为游戏内部 API 的参考资料。

[image](https://www.google.com/s2/favicons?domain=https://github.com\&sz=32)

GitHub



**7. ILSpy / dnSpyEx**

[ILSpy](https://github.com/icsharpcode/ILSpy?utm_source=chatgpt.com) · [dnSpyEx](https://github.com/dnSpyEx/dnSpy?utm_source=chatgpt.com)

用于反编译游戏程序集、分析类的定义、查看方法实现及调用关系。

ILSpy 尤其适合将游戏程序集导出为 C# 源代码工程，再交给 Codex 等 Coding Agent 进行分析。

## **三、与你的项目高度相关的开源 MOD**

相比于一般性的 MOD 开发文档，下面两个仓库可能更值得你花时间研究。

### **1. OniMcp：已经实现 AI 接入的 MOD**

**LIghtJUNction / OniMods**

MIT License · 包含中文文档

[GitHub 项目主页](https://github.com/LIghtJUNction/OniMods?utm_source=chatgpt.com)

[中文使用文档](https://github.com/LIghtJUNction/OniMods/blob/main/mods/OniMcp/README.md?utm_source=chatgpt.com)

[MCP API 开发者指南](https://github.com/LIghtJUNction/OniMods/blob/main/docs/api-developer-guide.md?utm_source=chatgpt.com)

[MCP Tools 接口文档](https://github.com/LIghtJUNction/OniMods/blob/main/docs/mcp-tools-reference.md?utm_source=chatgpt.com)

[Release 下载](https://github.com/LIghtJUNction/OniMods/releases?utm_source=chatgpt.com)

这个项目与我们此前讨论的方案非常接近，已经实现了本地 MCP 服务、游戏数据访问、建筑操作、挖掘指令、暂停与恢复、存档管理等功能，并且仓库中还提供了 GPT 实际操作游戏的演示。

[image](https://www.google.com/s2/favicons?domain=https://github.com\&sz=32)

GitHub+1



它的源代码目录大致如下：

```
OniMods/
├── mods/
│   ├── OniModTemplate/
│   ├── OniMcp/
│   │   ├── ModInfo.cs
│   │   ├── Patches/
│   │   ├── UI/
│   │   ├── Config/
│   │   ├── Core/
│   │   ├── Server/
│   │   ├── Support/
│   │   └── Tools/
│   └── CycleTrim/
├── docs/
├── scripts/
└── src/
```

此外，该仓库还提供了一个名为 `onim` 的 MOD 开发 CLI 工具，支持创建工程、编译、安装、卸载、发布 MOD。

即使你打算完全自主开发，而不是直接使用 MCP，也可以参考它的游戏接口实现，省去大量研究游戏内部代码的时间。

\*\*注意：\*\*该项目尚未达到 1.0 版本，接口可能发生不兼容变更，而且其设计更偏向有玩家监督的操作模式，不等于已经实现完全自主游戏。

### **2. Peter Han's ONIMods：大型 MOD 源代码参考库**

**peterhaneve / ONIMods**

大量实际游戏 MOD 及 PLib 源代码

[GitHub 项目主页](https://github.com/peterhaneve/ONIMods?utm_source=chatgpt.com)

这是一个非常适合研究 ONI 内部机制的仓库。我建议重点关注其中以下 MOD：

| MOD                  | 值得参考的技术            |
| -------------------- | ------------------ |
| Fast Track           | 游戏模拟机制、性能优化、底层数据结构 |
| AI Improvements      | 复制人的行为与任务系统        |
| Better Info Cards    | 游戏数据读取及信息展示        |
| Critter Inventory    | 实体遍历、动物数据统计        |
| Show Building Ranges | 建筑信息、地图网格及空间范围     |
| Sweep By Type        | 物品分类、清扫任务下达        |
| PLib                 | UI、配置、MOD 通用基础设施   |

与其在论坛上逐个搜索游戏内部 API 的使用方法，不如直接在这些成熟 MOD 中搜索相关类名和方法名。

## **四、游戏内部 API 的研究方法**

由于 ONI 没有完整的内部 API 参考手册，**反编译代码实际上就是最全面的技术文档。**

假设你使用 Windows Steam 版本，游戏程序集通常位于：

```
SteamLibrary/
└── steamapps/
    └── common/
        └── OxygenNotIncluded/
            └── OxygenNotIncluded_Data/
                └── Managed/
```

重点关注以下 DLL：

| 程序集                             | 用途         |
| ------------------------------- | ---------- |
| `Assembly-CSharp.dll`           | 游戏主要业务逻辑   |
| `Assembly-CSharp-firstpass.dll` | 部分底层及通用逻辑  |
| `0Harmony.dll`                  | 运行时方法 Hook |
| `UnityEngine.dll`               | Unity API  |
| `UnityEngine.CoreModule.dll`    | Unity 核心模块 |
| `UnityEngine.UI.dll`            | UI 系统      |
| `Unity.TextMeshPro.dll`         | 文本渲染       |

这些也是社区 MOD 开发教程中推荐引用的主要程序集。

[image](https://www.google.com/s2/favicons?domain=https://github-wiki-see.page\&sz=32)

cairath/oxygen-not-included-modding GitHub Wiki



### **值得优先研究的游戏内部类**

以下是建议优先搜索的类名及研究方向，不是经过当前游戏版本逐一验证的 API 清单。

\| 类名 | 研究方向 | 优先级 |\
\|---|---|---|\
\| `KMod.UserMod2` | MOD 加载入口 | P0 |\
\| `Game` | 游戏实例及生命周期 | P0 |\
\| `Grid` | 地图格子及元素数据 | P0 |\
\| `SpeedControlScreen` | 暂停、恢复及游戏速度 | P0 |\
\| `Components` | 游戏实体及组件集合 | P0 |\
\| `GameClock` | 游戏时间与周期 | P0 |\
\| `WorldContainer` | 世界数据 |\
P1 |

| `ClusterManager`   | 多星球管理    | P1 |
| ------------------ | -------- | -- |
| `PrimaryElement`   | 元素、质量、温度 | P1 |
| `BuildingDef`      | 建筑定义     | P1 |
| `BuildingComplete` | 已完成建筑    | P1 |
| `BuildTool`        | 建筑操作     | P1 |
| `DigTool`          | 挖掘操作     | P1 |
| `Notifier`         | 游戏通知     | P1 |
| `Chore`            | 复制人工作任务  | P2 |
| `ConduitFlow`      | 管道流体系统   | P2 |
| `CircuitManager`   | 电路系统     | P2 |
| `SimMessages`      | 底层模拟操作   | P2 |
| `KScreen`          | 游戏 UI 界面 | P2 |

特别是 `Grid`、`Components` 和 `PrimaryElement`，很可能成为你实现游戏状态提取模块的重要基础。

## **五、MOD 的基本工程结构**

最简单的 MOD 并不需要建立 Unity 工程。一个普通的 C# 类库工程就可以完成。

```
OniAIBridge/
├── OniAIBridge.csproj
├── Mod.cs
├── mod.yaml
├── mod_info.yaml
├── Patches/
├── GameAccess/
├── Transport/
└── UI/
```

MOD 的入口代码大致如下：

```
using HarmonyLib;
using KMod;
using UnityEngine;

namespace OniAIBridge
{
    public class Mod : UserMod2
    {
        public override void OnLoad(Harmony harmony)
        {
            base.OnLoad(harmony);
            Debug.Log("[OniAIBridge] Loaded!");
        }
    }
}
```

`mod.yaml`：

```
title: "ONI AI Bridge"
description: "External AI integration bridge"
staticID: "Lila.OniAIBridge"
```

`mod_info.yaml`：

```
supportedContent: ALL
version: 0.1.0
APIVersion: 2
```

编译完成后，将 DLL 和两个 YAML 文件放入：

```
%USERPROFILE%\Documents\Klei\
OxygenNotIncluded\mods\Dev\OniAIBridge\
```

启动游戏，在 MOD 菜单中启用它。

游戏日志位于：

```
%USERPROFILE%\AppData\LocalLow\Klei\
Oxygen Not Included\Player.log
```

社区文档也介绍了 `Dev`、`Local`、`Steam` 三种 MOD 安装目录的区别。开发期间推荐使用 `Dev`。

[image](https://www.google.com/s2/favicons?domain=https://github-wiki-see.page\&sz=32)

cairath/oxygen-not-included-modding GitHub Wiki



\*\*版本注意事项：\*\*上述代码是最小工程示意，尚未实际编译测试。旧教程普遍使用 .NET Framework 4.7.1，但不建议直接沿用旧教程的 TargetFramework、Harmony 版本和 `minimumSupportedBuild`。应以你本地游戏程序集和近期 MOD 工程配置为准。

## **六、我建议你如何利用 Codex 开发这个项目**

考虑到你的开发经验和目前使用 Coding Agent 的工作方式，我建议建立如下工作区：

```
ONI-AI/
├── references/
│   ├── game-assemblies/
│   ├── decompiled-game/
│   ├── OniMods/
│   ├── PeterHan-ONIMods/
│   └── modding-docs/
├── mod/
│   └── OniAIBridge/
├── server/
│   └── Node.js Agent Host
├── protocol/
└── AGENTS.md
```

其中 `references/` 目录只作为本地参考资料，不参与项目编译，也不要将游戏 DLL 和反编译源码提交到公开 Git 仓库。

让 Codex 同时具备游戏反编译代码、成熟 MOD 源码和开发文档的访问能力，会比单纯让它依靠训练知识编写 ONI MOD 可靠得多。

我建议在 `AGENTS.md` 中明确以下约束：

# ONI MOD 开发约束

- 游戏内部 API 的使用必须以本地反编译代码为依据，不得凭空假设类、字段或方法存在。
- 优先参考 references 目录中的成熟 MOD 实现。
- 优先直接调用游戏已有方法，仅在需要监听事件或修改行为时使用 Harmony Patch。
- 不得在网络通信线程中直接访问 Unity 游戏对象。
- 游戏暂停时，MOD 仍须能够接收并执行外部控制命令。
- 数据采集、命令执行、通信协议和 UI 必须相互解耦。
- 游戏操作应尽量复用原有玩家操作逻辑，不直接修改底层模拟数据。
- 所有外部操作命令必须进行参数验证，并返回明确的执行结果。
- 不得修改 references 目录中的文件。
- 不得将游戏程序集及反编译源码提交至 Git 仓库。
- 每个游戏 API 的封装应记录其对应的原始类、方法及版本兼容性风险。

## **七、建议你的第一个开发目标**

不必一开始就研究整个游戏的数据结构，也不必立即接入 LLM。先完成一个最小的双向通信闭环。

### **AI Bridge · MVP 开发清单**

0/9

创建 Hello World MOD，成功加载 DLL

读取当前游戏周期、地图尺寸和复制人数量

在 MOD 内建立本地 TCP Server

使用 Node.js 连接 MOD 并获取游戏状态

通过 Node.js 发送暂停与恢复指令

验证游戏暂停时仍能接收并执行命令

读取指定矩形区域内的元素、质量和温度

通过外部命令下达一个挖掘任务

接入 LLM，实现第一次自然语言游戏操作

**如果只打算先下载三份资料，我建议选择：**

| 优先级 | 资料                                                                                                         | 用途           |
| --- | ---------------------------------------------------------------------------------------------------------- | ------------ |
| 1   | [OniMods / OniMcp](https://github.com/LIghtJUNction/OniMods?utm_source=chatgpt.com)                        | 直接参考 AI 接入实现 |
| 2   | [Cairath Modding Wiki](https://github.com/Cairath/Oxygen-Not-Included-Modding/wiki?utm_source=chatgpt.com) | 学习 MOD 开发流程  |
| 3   | [Peter Han ONIMods](https://github.com/peterhaneve/ONIMods?utm_source=chatgpt.com)                         | 研究游戏内部 API   |

再配合 [Harmony 2 官方文档](https://harmony.pardeike.net/v2/articles/intro.html?utm_source=chatgpt.com) 和本地反编译代码，应该就足以支撑你开始整个项目。

我尤其建议先研究 OniMcp。你真正有价值的开发工作，很可能并不是重新实现一套游戏通信桥梁，而是建立一套能够理解《缺氧》复杂系统、具备长期战略规划和工程设计能力的 Agent 框架。底层已经有人探过路，你可以把更多精力投入到真正有趣的部分：让 AI 学会经营一颗小行星。
