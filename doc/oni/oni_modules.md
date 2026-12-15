# 工程模块验证速查

[规划与固定模板](oni_stage3.md#通用规划如何组合) · [知识检索](oni_knowledge.md) · [2026-12-13 实测全文](../archive/oni/modules.md)

本文是[知识库](../../server/config/agents/game_helper/oni_knowledge.json)中 `modules` 的来源入口。以下对照来自 Steam U60-766861、眼冒金星、MOD 0.8.0–0.9.1。开发档提供了沙盒场地和补给，普通组由复制人完成施工。坐标和数量仅用于复查当次证据。

## 验证顺序

1. 查世界、地形、支撑、可达性、材料、科技和施工技能。单建筑 `blueprint` 用于核对资格，`oni_plan` 的 `module` 根据[固定模板](../../server/config/agents/game_helper/oni_modules.json)生成候选。两者都不能从指定区域提取完整布局、物质和标记。
2. 区分瞬建和普通施工。用 `build_check` 预检，核对订单、运料人和施工人，再查 `layers`、`facility`。接线或接管后检查相邻段的层、方向和实测负载。
3. 跨模拟时间验证投入、出力、产物与积压。故障对照先留正常样本，只改一个变量，维修后用原指标复测。缺失的历史和外部补给单列。操作保护见[实机手册](../../mcp/oxygennotincluded/testing.md)。

## 农业

- 米虱木分别用种植箱、土培砖验证，首收每株观察到 600 kcal。土培砖在本格查 `farm`，上方查植株与掉落物。用新食物实体、热量和进度重置交叉验证。
- 普通组 x=94/95 刺花补光前为 500/0 lux，补光后为 1500/1000 lux。四株各收 1600 kcal。`canGrow=true` 时仍可能停长，须查逐株照度、萎蔫、灯功耗和生长变化。[布局与采样](../archive/oni/modules.md#农业)

## 工业

- 扩散器实测 120 W、0.5 kg/s，长期供氧还要核对压力、原料、电力和实际呼吸。藻类箱另有搬水与污染水负担。堆肥要查原料实际投向、翻堆工作和温度。[工业组](../archive/oni/modules.md#工业)
- 双池搬水中，泵有电但 0 W、上游残留 10 kg 水包，接收池连续 38 次采样无增长。修复断管后恢复 240 W。源池排空也会停机，须同时查水源、背压和两池变化。[故障对照](../archive/oni/modules.md#故障与维修)
- 正常生存条件下的电解产耗与五口分气见[首轮长测](oni_longrun_progress.md#验收结论)。

## 基地和房型

从室内查房型、面积和实际使用者。房间突然扩大并变成 Neutral 时，检查门顶和梯井。餐厅降级时核实植物本体温度、萎蔫来源和装饰资格。空花盆或室温正常都不能证明满足房型条件。[房型对照](../archive/oni/modules.md#基地和房型) · [过热案例](../archive/oni/modules.md#装饰植物过热导致房型降级)

## 故障与维修

- 负载 `connected=true` 仍可能断电。核对两端电线连接位、供电和设备功耗，再确认下游功能。[单段接线](../archive/oni/modules.md#普通助手的维修复测)
- 梯子 `operational=true` 时仍可能被沙掩埋。联查 `cells`、`layers` 和支撑，清沙后复核路径及邻近设备。[落沙案例](../archive/oni/modules.md#落沙埋住梯子和储物箱)

[新档难度对照](../archive/oni/modules.md#新档难度对照)只验证预设、存档隔离和权限。重跑固定场景前先查[脚本前提](../archive/oni/modules.md#复查)，禁止直接套用旧坐标。
