# 本地知识检索与资料维护

[区域蓝图库](oni_blueprint.md#脚本和知识库)单独保存结构化 JSON。用 `oni_blueprint` 搜索、读取或投影，普通 `oni_knowledge` 不展开蓝图。

[协作指引](../../server/config/agents/game_helper/oni_library/guide.md) · [文档索引](../../server/config/agents/game_helper/oni_library/index.json) · [文档库维护](../../server/config/agents/game_helper/oni_library/README.md) · [数据归属与审核](oni_memory.md) · [值守和规划](oni_stage3.md) · [历史对照](../archive/oni/knowledge.md)

## 如何使用

- 每个缺氧 Agent 的会话指令先给出同一篇 `guide.md`。索引和文档全文不会自动加入任务上下文。文档库优先于普通知识库，实时状态以当前游戏回读为准。
- 资料不足时先用 `oni_documents` 传 `{"op":"search","query":"液泵 供电"}`，按标题、关键字和摘要检索，一次最多返回八条。根据摘要选篇后用 `{"op":"read","id":"检索返回的 UUID"}` 读取 Markdown 原文。检索不扫描正文，不向模型返回本机文件路径。未命中可换关键词，禁止据此推断游戏机制。
- 用户可在「文档库」页签维护文档，也可在[训练与评价](oni_helper.md#完成后的学习问答)确认助手拟定的文档。图书馆管理员可以检索和阅读，不能修改指引、索引或正文。普通卡片仍通过 `oni_knowledge` 查询。两库分别维护，不重复计数。
- 在本机管理台提交委托，或在已连接的玩家信道提问。可问“按当前人口估算米虱木种子缺口”，也可限定“只查知识库，解释抽水马桶回流堵塞，不要入库”。两种任务都需通过游戏连接预检。
- [运行时索引](../../server/scripts/ai_game_helper/lila_oni_mcp/memory_store.ts)合并人工稿、审核覆盖、当前存档可见条目。按实际难度和沙盒资格筛选，其他环境条件由助手核实。自动注入要求完整标题、标签、编号或有效工程词命中，最多两条，含换行共 520 个 UTF-16 代码单元。超长时尝试合并同值难度项，保留字段、正文、边界和验收条件，仍放不下则跳过。
- 用 `oni_knowledge` 传 `query` 和可选 `layer` 主动查编号、中文双字或英文标识。每次选一个主题的 2–4 个具体术语，先查实体名、症状或 ID。`keywords-4` 主动检索将“初始选人”“开局人选”按“开局选人”查找。标题、标签和工程字段优先，正文至少命中两个不同词元，常见词降权。短主题可匹配较长的标题或标签。可按[工程维度和引用](oni_memory.md#工程知识与引用)检索。自动上下文只提示工程字段名或存在标记，按编号查完整参数。分层查“列表”最多返回五条摘要。检索由宿主本地执行，不联网、不开放文件路径或游戏写权限。单步任务由宿主预查。
- 主服务打不开记忆库时，本轮禁用知识和脚本。未接入记忆服务的独立测试可用[人工稿短语匹配](../../server/scripts/ai_game_helper/lila_oni_mcp/knowledge.ts)。漏检排查见[问题 05](oni_issues.md#05-关键词漏检误召回与上下文开销)。

## 估算与维护

* [决策和估算](../../server/scripts/ai_game_helper/lila_oni_mcp/colony.ts)使用当前数据。单步预算任务取人口和当前世界可用量，有需要时另查扩散器材料。用已探索的原点读取材料定义，不把此格当作选址。食物按完整 duplicants 名单剔除仿生复制人并结合 difficulty 的饥饿倍率，供氧仍按 status 总人口粗估，多个星球时不能据此断言当地供需。种子缺口假设从零种起，未扣已种植作物。
* 只保留能改变操作或验收的知识。实测错误先区分游戏机制、数据契约和计算失误。前两类优先加短条目或修正字段，固定算式交给代码。更新游戏后先核对官方变更、当前存档的 `oni_catalog`、`building_defs`、`technologies` 及本机配置，再更新版本范围。旧攻略中的个人建设顺序、固定周期目标和漏洞依赖设计均未收录。

## 模块验收与维修

[模块速查](oni_modules.md)记录了普通施工对照、故障及修理过程。选址、建造、接通、实际出力和产物分别验收。已给出世界和一对相邻坐标且明确授权的电线维修可走单次判断，模型只做同意或拒绝决策，服务器负责重复核实两端和提交。其余操作仍经原工具门禁。

## 工具对应关系

下表和「资料取舍」记录清库前的样例及验证背景。旧条目已移除，实际可查内容以当前索引和后台目录为准。

下表为核对范围，未完成所有设施的全流程施工。技能用法和命令上限见 [MOD API](../../mcp/oxygennotincluded/api.md)。

| 条目 | 先看什么 | 允许的操作与验收边界 |
|---|---|---|
| inventory、orders、route | world_resources、items、survey、build_check、layers | build、dig_area、build_line、cancel_build。检查 facility 与整条路径，单格完工不代表通道完成 |
| crew | crew 的真实时段、可用类别及属性 | rename、schedule、work_priority。检查每个时段和优先级 |
| water、sanitation、beds、base-rooms | survey、cells、storages、room | 可建泵、户外厕所、洗手盆、床。按室内坐标验收 roomTypeId。床位分配、洗手方向和实际使用须另查 |
| oxygen、crops、plots、prickle、terrarium | difficulty、world_resources、farm、cells、machine、food | plant 给已建种植设施下单。跨模拟时间核对生长、停滞、收获和产物 |
| research | technologies 的直接解锁项与 research 现有队列 | research_target 会替换队列。单步任务核对权限和目标，提交前重查队列，提交后核对 active 与 queued |
| power、connections、electrolysis、plumbing、transfer、compost | power、pipes、layers、machine、cells、technologies | 逐格 build 后用 connect 接通同层相邻段，运行后查功耗、库存及输出。未验证阀门控制 |
| fridge | 当前补丁、food.temperatureK、power | 按实物温度、菌量和保鲜比例验收。见[冷餐实测](oni_longrun_progress.md#验收结论) |

## 资料取舍

下列资料核对环境为 U60-766861。难度、特质、仿生复制人和跨星球运输都会改变供需。后续新增资料需注明来源、核对时间、构建与 DLC、现场证据和失效条件。

* [2026-12-07 开局指南](https://gamefoundry.games/blog/oxygen-not-included-beginner-guide-first-10-cycles)限定基础版 Terra。采用先核对通路和供给的原则，建筑尺寸与材料以实机定义为准。[2022 年 Steam 入门攻略](https://steamcommunity.com/sharedfiles/filedetails/?id=2686859308)只作为旧版线索。重新核实基础耕种、食物制备的前置关系，以及从藻类过渡到电解的资源条件。
* [米虱木](https://wiki.biligame.com/oni/米虱木)对照本机构建中作物的生长秒数、施肥和温度范围，再用 [米虱](https://wiki.biligame.com/oni/米虱)核对能量。[氧气供应](https://wiki.biligame.com/oni/教程/氧气供应)对照扩散器、电解器配置和普通复制人的耗氧率。[变压器](https://wiki.biligame.com/oni/功率转换器)对照电线额定值和 MOD 回路字段。
* [房间](https://wiki.biligame.com/oni/房间)、[洗手盆](https://wiki.biligame.com/oni/洗手盆)、[水](https://wiki.biligame.com/oni/水)和[净水器](https://wiki.biligame.com/oni/净水器)用于核对房间、洗手路径、循环净增量和过滤边界。厕所用水净增量以本机 FlushToiletConfig 的进出量与标准排泄量复核。
* [Klei 766861 热修复](https://kleiforums.com/game-updates/oni-alpha/766861-r2859/)明确撤回冰箱的一项温度修正。该提示只适用于已核对构建。每份资料的发布日期、更新时间或本机核对日期见索引 sources。

## 联网攻略

在助手聊天或训练任务中可要求“联网搜索缺氧电解器过压机制，附来源和适用限制”。常规多步会话也可主动调用独立工具 `oni_search`，传 `{"query":"Electrolyzer overpressure"}`。说“不要联网”可关闭本轮检索。固定流程、值守、验收后的学习问答和图书馆管理员不启用。

按[模型与搜索](../../README.md#系统设置)配置服务，保存后下个任务生效。Codex 默认用缓存，可改为实时，优先使用筛选模型的订阅，其次使用游戏助手的订阅。GLM 使用单独配置的密钥和结果条数，可能产生费用。两种服务之间不会自动切换。搜索只传公开关键词，不附加主会话历史。网页无操作权限，版本、DLC 和工况需核实，来源链接未逐一验证。

在缺氧助手页从已配置的模型中选择「搜索结果筛选模型」，再连接助手。已读档时助手及筛选模型绑定本档，断开后才能更换。新建游戏会话空闲时可更换筛选器和搜索次数上限，助手及图书馆管理员仍锁定。未选时双端提醒并直接返回有长度限制的资料。已选时，筛选模型先整理编号和摘要，助手再用 `oni_search_read` 传 ids 数组读取本轮 1–3 条供应商摘录，不抓取网页全文。筛选失败不绕过筛选。筛选模型只接收公开关键词和搜索资料，没有游戏工具。

「网络搜索」中每轮调用上限默认 2 次。实际发出检索就计一次，含失败；重复拒绝和读取已有摘录不计。派发报告显示本轮搜索次数。独立搜索与筛选的用量单列在 searchUsage，不计入主模型的调用数或 Token 报表。筛选助理只输出编号及每条最多 80 字的事实摘要，不提供评价或建议，不设累计 Token 上限。主模型读到的摘要和摘录仍属于其输入。

真实订阅测试需显式设置 ONI_SEARCH_LIVE=1 后运行 node --import tsx --test server/scripts/test/oni_search.test.ts，使用 personal 的 Terra 和 Luna，游戏为模拟数据。

### 平台检索验收

从仓库根目录设置环境变量 ONI_GUIDE_LIVE=1，运行 node --import tsx --test server/scripts/test/oni_guide_live.ts。此测试使用真实 personal 订阅和已保存的 GLM 基础版搜索密钥，可能产生费用。用 ONI_GUIDE_CASES 指定逗号分隔的 codex、glm、failure，默认全跑。glm 使用唯一的 GLM 连接，有多条时使用当前启用的 GLM 连接，也可用 ONI_GUIDE_GLM_ENTRY_ID 指定连接 ID。failure 仅模拟搜索服务返回 503。任务通过隔离的助手 HTTP 服务执行，游戏状态为固定题设，不连接真实存档。

对照 EVIDENCE（筛选输入）、SCREENED（摘要）、OUTCOME（选读和答案）、BLIND（无工具会话仅看摘要和题设）。人工复核单位、物质方向、工况和版本限定。Codex 返回的摘录已经过模型转述，重要数据仍须回查原网页。不要把网页宣称的版本当成当前存档已经实测的版本。
