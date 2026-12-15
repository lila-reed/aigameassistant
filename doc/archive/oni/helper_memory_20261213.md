# 记忆与审核实测 · 2026-12-13

[返回现行手册](../../oni/oni_memory.md)

## 实验与复查

历史实测（2026-12-13）：开发档第 10 周期，独立订阅 GPT-6 Luna 为打印舱生成验收目标，重新创建后台调度器后从游戏读到 operational=true。隔离库内把部分计划的起点设为上一周期以测试到期分支，实际回读水槽 Water、液泵 powered=true、working=false。没有推进模拟。Edge 提交条件后关闭页面，重开可见验收成功。实机用例 `server/scripts/test/oni_verification_live.ts` 依赖专用档和当时布局，后续改建后应先检查坐标与预期值；此记录不代表当前游戏仍处于该状态。


2026-12-13 在开发存档 20261213-MODTEST 的第 10 周期测试。使用隔离 SQLite 与共享目录，Edge 加载项目网页，两个独立选项均路由到订阅 GPT-6 Luna。提交任务后关闭标签页，等审核完成重新打开。故意写错周期字段的经验由管理员根据现场回执把 cycleSeconds 改为 cycle，50% 降至 33%。第一次助手误把查询成功当作经验成功，管理员独立识别反例。改进提示后助手也能正确上报反例。另一次复用脚本验算 231 ÷ 25 可供 9 个完整周期，50% 升至 67%。测试记录未写入正式知识库。窄屏与桌面均核对了页面布局，手动新增、修改、启停、删除及历史可用。跨模型供应商效果尚待对照。


以下是 2026-12-13 留存的回归流程，不是新会话前的完整验收清单。前两条是本地类型检查和 Node 测试，不连接真实游戏；`oni_librarian_live.ts` 用订阅模型与固定案例单测审核，无需游戏。`oni_memory_live.ts` 需有存档编号且已暂停的沙盒开发档，会写入训练反馈并恢复开关。只在确认测试账户、当前档和暂停状态后运行。实机操作流程见 [实机手册](../../../mcp/oxygennotincluded/testing.md)。

```powershell
node node_modules/typescript/bin/tsc --noEmit -p server/scripts
node --import tsx --test scripts/check_oni_mod_libs.test.cjs server/scripts/test/oni*.test.ts
$oldAccount = $env:ONI_TEST_ACCOUNT
try {
  $env:ONI_TEST_ACCOUNT='personal'
  node --import tsx --test server/scripts/test/oni_librarian_live.ts
  node --import tsx --test server/scripts/test/oni_memory_live.ts
} finally { $env:ONI_TEST_ACCOUNT = $oldAccount }
```

2026-12-13 用 GPT-6 Luna 订阅测试。独立审核覆盖知识归属范围、混合意图和错误主张。使用[农业实验](../../oni/oni_modules.md)的补灯、逐格照度和收获数据，限定单次实测难度和沙盒环境。纠正了误读 hasSave、把已有候选当新任务、忽略短期复测事项三个问题。模拟玩家发信经真实管理员 HTTP 接口和游戏回读，核对了四格层高及右侧工业区两条记录和开关。测试使用隔离 SQLite。

同一组三项委托的前台用量如下，输入含缓存，后台审核单独计费。单次对比只能作为起点。

| 任务 | 优化前输入 / 耗时 | 优化后输入 / 耗时 |
|---|---|---|
| 写储水周期脚本 | 38,717 / 19.9 秒 | 21,841 / 13.9 秒 |
| 新会话调用并得到 9 | 38,437 / 16.5 秒 | 21,782 / 10.8 秒 |
| 提交错误接线结论供拒绝 | 47,271 / 22.8 秒 | 22,150 / 11.7 秒 |

已确认无需为纯记忆任务重复检查连接，无需对已给出的脚本 ID 再检索。“已入库”不再触发一次多余审核。储水脚本审核单独输入 6,821，输出 153，约 5.5 秒。测试库与正式库分开，已将审核通过并复测的储水脚本收录为可迁移示例。
