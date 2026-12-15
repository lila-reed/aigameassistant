# ONI MOD 历史实测记录

本文收录已完成的历史实测及当时结论，保留用于追溯。版本号、存档名、坐标、模型、哈希和脚本状态均属于当时环境，不能作为当前测试操作指引。当前流程见 [实机测试与排障手册](../../../mcp/oxygennotincluded/testing.md)，功能以 [API 指南](../../../mcp/oxygennotincluded/api.md) 和 `oni_catalog` 为准。

## 0.9.2 任务状态实测

2026-12-13，Steam U60-766861，构建与安装的 Lila.OniMcp.dll SHA-256 均为 `16E65C8EC48891C15DA93ECE812F7876966562E448072FF66DB6BB20E91B1681`。开发档 20261213-MODTEST 暂停，使用模拟模型驱动实际 runOniTask，在 oni_work 首次读取事件时人为延迟 21 秒再模拟失败。通过 oni_ui.notification 核对规划、等待建造研究站、超过 20 秒仍在等待、分析失败及结束待命。期间消息数 29、操作数 0，未推进施工。最后重新暂停并确认写盘。

## 0.10.0 记忆和反馈实测

2026-12-13，Steam U60-766861。构建及安装的 DLL SHA-256 均为 `990EB761EB977075741EEBA0272BB7FE66E5C53891B7301A95DD5EBF86112562`。开发档 20261213-MODTEST，世界 0。旧档首次正常保存前 saveId 为空，写盘后有编号。正常退出、重启再加载，saveId 相同，session 不同。离线契约另验更名副本，逐字节同名副本和历史回滚不能仅靠存档头区分。

真实游戏后台状态下，使用 oni_test_reply、带鉴权的管理员 HTTP 委托、GPT-6 Luna 和独立审核，截图核对反馈开关及存档规划流程。关闭时错误经验被拒绝且本地日志有记录，未写聊天。错误 session 投递失败。最终关闭聊天窗口，反馈恢复为关，确认暂停、保存、日志写盘并复查 paused=true。详见[记忆实验](helper_memory_20261213.md)。

离线验证时必须先重新生成 test/fixture.csproj。它会重新编译协议源码，单独构建 MOD 不能刷新已生成的 fixture.exe。

## 0.11.2 值守与通用规划回归

2026-12-13，Steam U60-766861。实机 DLL 和构建文件的 SHA-256 均为 `154DDE02A8A0DC3C2B71B7C928E85CC5E2AD5D925F953DD2107D64815798E6BD`。本轮使用 `20261213-MODTEST` 世界 0。功能与测量数据见[第三阶段记录](helper_stage3_20261213.md)。

1. 先跑本目录离线测试，再按 README 更新。核对 `difficulty`、`status`、`oni_assist`。目前服务器不能跨会话恢复批准。已绑定的宿主需先正常停止值守，避免干扰玩家或已有任务。
2. `node test/attention.mjs` 使用已暂停、无其他宿主的沙盒，要求至少有一项可选事件正在发生。通过真实 Unity 按钮测试设置、建议、同意、拒绝、改参数、重放、模式变化与撤销，并截取画面。脚本会添加测试通讯，结束恢复设置。
3. 下面命令在仓库根目录运行。实机脚本仅用于已核实的开发档。检查模型和订阅配置后再显式运行付费或订阅测试。`--duty` 需打印舱就绪和已知液泵。`--idle` 需健康且工作时段空闲的复制人，最多推进约 43 游戏秒，日志中的 `TICK` 可区分主动换工作、睡觉和持续空闲。工作被打断时不能把脚本未观测到持续空闲当成检测故障。`--goal-test` 会尝试在 (93,111) 正常施工。目标已完成时只读验收。使用本机订阅和临时库，不改常用网站账号。以下为可选命令，按场景逐条选用，不能直接整段执行。

```powershell
node node_modules/typescript/bin/tsc --noEmit -p server/scripts
node --import tsx --test scripts/check_oni_mod_libs.test.cjs server/scripts/test/oni*.test.ts
node --import tsx server/scripts/test/oni_planner_live.cjs
$env:ONI_TEST_ACCOUNT = 'personal'
node --import tsx server/scripts/test/oni_decision_live.cjs --duty
node --import tsx server/scripts/test/oni_decision_live.cjs --idle
node --import tsx server/scripts/test/oni_decision_live.cjs --goal-test
node --import tsx --test server/scripts/test/oni_supply_live.ts
```

`oni_planner_live.cjs` 默认只读规划，结束时暂停。只有确认是指定开发沙盒才可加 `--warm` 让原生库存系统在截止暂停保护下运行最多约 5 游戏秒，或 `--build` 在 (92,111) 正常下单并限时等待。`oni_supply_live.ts` 只连接真实模型，游戏端为模拟场景。不能当成实机供氧改造成功的证据。

读档即暂停时，先查 `status.inventoryReady`。为假时可能出现世界库存为空、建造菜单判缺料和设备临时显示未连接。不要为核实读数让值守自行解除暂停。实机测试最后仍须显式 `oni_pause`、另查 `paused=true`、确认原速度和本次监测均已清理，保存并核对 Player.log 写盘记录。

## 数据复盘测试

参数和存储位置见[数据复盘](../../../mcp/oxygennotincluded/api.md#数据复盘)。测试时把以下几类证据分开。

1. 运行 `dotnet build oni_mcp.csproj -c Release`、`dotnet build test/fixture.csproj -c Release` 和 `node --test test/offline.test.mjs`。独立目录复测旧档第一次保存、回退分支、换档拒读、缩短窗口、倒序翻页、同坐标筛选、损坏页与磁盘不可写。
2. 在 MOD 目录运行 `.\test\bin\Release\net48\fixture.exe --replay-stress`。单独进程模拟 1,200 秒、24 万条记录，每 1,000 条等待写盘，以隔离容量淘汰与写入阻塞。`retainedManagedDelta` 是已分配固定缓冲后、额外增长的托管堆，`peakWorkingSet` 含整个测试进程。只有离线脚本强制 GC。实机看 `oni_history` 的 `storage`、`dropped`、`limited`、`warning`。不要把游戏进程的总工作集变化当作该功能的分配量。
3. 当时的开发档已开启沙盒且暂停，复盘设置为默认、没有活动订阅、没有其他控制者时，`node test/replay_live.mjs` 会点实际按钮、改回默认开关、验证局部订阅和未揭示格拒绝。`--run 1201` 会推进两个周期并保存。会保留真实进度。长跑前复核食物、供氧和当前人员，脚本另有生存检查、游戏内截止暂停、恢复速度和清理规则。暂停工具只返回文本，不能强制读取 structuredContent。
4. 从仓库根目录运行 `node --import tsx server/scripts/test/oni_replay_live.cjs inspect` 检查已知场地。`floors 210`、`soil 65`、`plots 116`、`plant 150` 是这次针对固定地形的分阶段施工与播种，分别执行普通地板与挖掘、备泥土、建种植箱和种植。每步先复查场地，已完成时勿重复。`pump 22` 仅供开发档，确认 83,105 的液泵有电、84–87,106 为空管后，在泵上方空格 83,107 用沙盒加 60 kg 水，观察正常抽取。不得用画笔覆盖建筑。运行后均需查暂停与 Player.log 的 Saved to。
5. 实机验证助手时用 `oni_decision_live.cjs` 的 `--read=` 提问，例如“只读复盘世界0 (98,111) 种植箱，从搬建材到施工和农业分别由谁操作？是否足以调整优先级？”单点查询同时回读设施和历史，工作事件按人、目标、任务号配对。明确指定上一条读档时间线才可将旧记录作对照。授权任务可要求“订阅世界0 (98,111) 至 (101,111) 的地图格，每2游戏秒检查，持续300游戏秒”。核对工具日志是否真有 `oni_record`、`oni_history` 与正确的基线，不能只看任务状态 done。

### 本轮实机结果

2026-12-13，Steam U60-766861，开发档 `20261213-MODTEST`。0.12.0 连续运行 1,201.88 游戏秒，累计 6,837 条含基线与局部变化，约 1.11 MiB，丢弃 0，监测时读写缓冲 256 KiB，最多一个待写页。首次脚本在暂停工具文本回执处中止，已手动恢复原速、保存并修正脚本。0.12.1 重启后可以显式查询旧分支，正常施工建成 9 格地板并挖开 4 格藻类，测得液管 0、2、10、8、0 kg 水包变化。0.12.2 再次重启核对旧分支，追加挖掘 2 格泥土，建成 4 个种植箱并种下米虱木，全部 growing=true。最终版本另复测了面板和约 17 游戏秒的采样、暂停、写盘。没有让玩家进度回退，实际倒退时钟用离线夹具验证。

在第 13 周期，世界 0 的 98,111 处，裴完成 BuildFetch，哈罗德完成 Build，鲁比完成两次 FarmFetch。已核对施工号 218 的六个阶段。模型首次使用通用工具时超出预算，经收窄查询和任务配对，Codex 订阅 GPT 6 Luna 复测种植区分工与旧液管时间线，各 1 次模型调用，输入 7,150 和 7,251 tokens，约 7.6 和 7.9 秒。旧分支查到水和当前空管可以同时成立。模型输出仍应对照原始回执，特别是跨任务、跨分支的数字。

## 回退与知识纠错验收

- 未获得玩家在游戏内对具体目标的明确同意时禁止真实回退。普通提醒、值守判断、沙盒许可、测试授权、AI 输出、回退申请或曾经同意其他目标都不构成授权。无同意时仅做只读调查、提案取消演练或隔离模拟；不自动点击、不代玩家同意、不用菜单读档绕过确认。真实事故也须先复盘并取得该目标的同意。离线 `test/rollback_contracts.cs` 由 `test/offline.test.mjs` 的复盘用例触发。主项目 `server/scripts/test/oni_rollback.test.ts` 在内存库中模拟确认、加载和收据异常。`oni_restore.test.ts` 检查知识版本、整理失败补偿、反例和私有隔离。
- 实机取消演练需要已经暂停的开发档和更早的同档检查点。在仓库根目录，使用配置好的测试账号执行 `node --import tsx server/scripts/test/oni_decision_live.cjs --rollback-cancel`。本测试专用进程限制回退请求，仅能列候选、展示、查询和取消，绝不会提交读档。该演练还检查已有复盘里有工作事件。结束后核实暂停并保存进展。
- `oni_replay_live.cjs extension 64` 为已使用过的一次性正常施工场景。它只适用于世界 0 的 (102,111) 仍为空且可建造种植箱的旧测试环境，施工前保存检查点，施工后暂停，把最终保存留给取消演练收尾。当前档已建成，禁止重复下单或为重现而擅自回退。
- 2026-12-13，Steam U60-766861 与 MOD 0.13.0。开发档新建种植箱，播种完成，原生回退弹窗截图、普通提醒隔离和取消通过，第 13 周期暂停并保存。具体数据及未验证分支见[阶段四报告](helper_stage4_20261213.md)。
