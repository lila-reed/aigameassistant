# 缺氧 AI 辅助

[交接](oni_handoff.md) · [实机手册](../../mcp/oxygennotincluded/testing.md) · [知识库](oni_knowledge.md)

[值守与规划](oni_stage3.md) · [记忆与审核](oni_memory.md) · [纠错与回退](oni_stage4.md)

助手围绕玩家的目标分析现有设施、排查隐患、提出建议，并在获准时处理重复操作。先选工作模式，再按需要连接收件、启动值守或提交单次委托。三个入口分别控制。

| 工作模式 | 助手会做什么 | 游戏操作权限 |
|---|---|---|
| 待机 | 监测状态，支持交流和单次委托。值守事件不唤醒模型 | 单次委托默认只读 |
| 辅助 | 接受派发。启动[值守](oni_stage3.md)后可针对事件提出建议 | 单次委托按本轮授权。值守建议须在游戏内逐批批准 |
| [训练](#完成后的学习问答) | 通过讲解和实践整理文档，暂停事件值守 | 工程实践、实践续做和可操作阶段的玩家直接请求默认允许操作。理论问答、等待讲解、待验收和课后整理只读 |
| 接管 | 网页和 MOD 中均置灰，显示「建设中」 | 无法启用 |

训练群聊、开发者私聊和框选提问保持只读。新建游戏阶段的操作只涉及选人重抽，启程由玩家确认。游戏操作授权、任务验收和文档发布相互独立。

## 新建游戏助手

MOD 0.27.0 起，在游戏主菜单打开管理台，先选模型和工作模式，再点「连接新建游戏助手」。此时可在助手私聊讨论难度、星球、人选和开局计划。模型无法创建世界、载入存档或决定启程。

- 自定义世界时在游戏里设置，进入原生选人界面后，助手可读世界、种子、难度项、兴趣、属性与特质，最终在游戏确认。也可由玩家在管理台选择经典类地、生存或轻松预设，点击「进入选人」，再核对姓名并确认启程。预设沿用 MOD 自动命名。
- 辅助和训练模式可勾选「通过任务信道派发」。训练模式下，工程实践、实践续做和玩家直接委托默认允许重抽，可逐次取消。开局为双人会话，执行记录可查看模型答复、工具参数与回执、耗时和用量。
- 其他模式默认不授权重抽。开启后可授权 1–100 次工具调用（预填 3），每次只筛一人。新游戏设置里的单次时限为 1–600 秒（默认 60）。连续筛选不限重抽轮数，达标或超时返回。指定目标后，助手可调用 [MOD 连续筛选](../../mcp/oxygennotincluded/api.md) 自动保留达标人选。可随时停止，已换掉的人选不会恢复。游戏只读时仍可交流、查文档和按玩家要求整理知识草稿。未选难度时，受难度限制的公共理论条目只供主动查阅，标记为 `difficultyPending`。选定难度后按实际配置筛选。
- 开局空闲时可切换搜索结果筛选模型，并设置每轮搜索上限。0 关闭，最高受系统设置中的「网络搜索」约束。主模型和图书馆管理员仍在连接时绑定。
- 新档分配编号后，平台迁移消息、任务、评价和模型连接，沿用开局模式，不读取旧档记忆。载入旧档则提示切换，旧档沿用自身设置和消息。关闭网页不结束连接。结束新建会话或重启服务后需重新连接。

## 使用

1. 首次使用按[独立部署说明](../../README.md)安装依赖。按 [MOD 说明](../../mcp/oxygennotincluded/README.md)安装并启用 MOD。启动游戏，准备新开局时停在主菜单，继续旧档时先进入存档。游戏和 Node.js 服务器需在同一台 Windows 机器，并以能访问同一 MOD 令牌的账户运行。
2. 在仓库根目录运行 `node server/scripts/main.js`。按[模型连接说明](../../README.md#系统设置)配置模型。
3. 从独立助手首页打开[缺氧 AI 辅助](http://127.0.0.1:3100/html/oni_helper.html)。仅使用自己信任的模型，任务输入和相关游戏数据会发送到所选服务。分别选择助手和审核模型，审核默认跟随助手。服务器保存共享选择，任务只用所选连接。已读档时先用「殖民地概况」和只读任务核对存档。未读档走[开局流程](#新建游戏助手)。训练以外的普通游戏任务默认只读，写操作需勾选「允许本次操作游戏」，提交后恢复只读。只读任务仍可按明确要求整理[知识草稿](oni_memory.md#使用)，须经玩家另行确认。
4. 提交后在「执行记录」展开模型步骤、工具参数与完整回执。助手答复和审核结果分开展示。任务在服务端执行，关页不停止任务。「停止任务」阻止后续调用，但已发送操作可能仍生效。中断任务不会自动恢复，继续前回读现场状态。

存档任务须连接 MOD 且已完成读档才能调用模型。主菜单和选人阶段使用独立的[新建游戏助手](#新建游戏助手)。服务器不会代为启动游戏。令牌由服务器从 `%LOCALAPPDATA%\Lila.OniMcp\control.txt` 读取，浏览器和模型不接触令牌。`oni_get_status` 仅检查连通。周期、暂停、速度和活动世界应查 `oni_query` 的 `status` 组。

[区域蓝图](oni_blueprint.md)由玩家在游戏内主动分享。只读委托可以比较共享版本与知识库条目，核对指定标记处的端口、管网与启动条件。

[本档规划与区域讨论](oni_planning.md)支持任务草稿、现场复核与双向地图定位。勾选「用所选模型接收新区域提问并回信」后，当前控制台页面会接收游戏内新发的固定框选问题，完成只读识别并回信。仅开启区域回信不会接收普通聊天。点「连接助手」后，平台按[信道规则](#三方交流与派发)收件。

## 从游戏发起决策

在游戏右上角「Lila → 通讯」发送指令，玩家在网页对应消息下点「委托助理」，检查模型和本轮授权再提交。服务器按 messageId 从当前存档重新取得玩家原文，拒绝外部工具消息和在网页历史内已提交的消息。编辑任务框后改为普通网页任务。权限取决于模式、信道、教学阶段和本轮设置，消息文字不能扩大权限。

连接检查、改名、错峰排班、工作组优先级和部分开局施工使用单次模型决策。服务器读取实际属性、勘测地形和筛选候选，模型选择人员调整或施工方案，服务器校验、下单并回读。研究站只考虑基地同层空位和附近浅铜矿。手压泵只考虑可直达最近可见清水边沿的竖梯和短通道。没有合适地形时请检查回执，不能据此推断所有路线都不可行。

勾选本轮操作授权后，在指令中明确写出“允许推进模拟至完工并暂停”才能让施工规划器开动游戏。服务器工具 oni_work 接收 material、kg 或 prefab、world、x、y 和 seconds（最多 180 游戏秒）。它要求开始时游戏已暂停，先安装 MOD 时间监测作为断线保护，再以三档速度运行，等待材料或建筑目标，退出时尝试暂停并恢复速度。轮询无需重复调用模型。超时或停止任务不撤销已下达订单。

### 管理动作与只读预检

- 用 `oni_messages` 的 `channel` 和 `limit` 读取最近 1–100 条可见消息。用 `oni_catalog` 传 `{"actions":["schedule","work_priority","disinfection"]}` 筛选动作说明，未开放或不存在的动作列入 `unavailable`。
- 在 MOD 0.33.0 中，`oni_query` 可传 `{"queries":[{"group":"crew"},{"group":"disinfection"}]}` 查询角色与全局自动消毒。单个设备的 `device_settings` 要求 `world,x,y`，不接受分页。
- `oni_plan` 传 `{"actions":[{"action":"disinfection","args":{"enabled":false}}]}` 仅预检。改名、排班和工作优先级还会读取当前复制人资料。确认本轮授权后才可将规范化的 `actions` 交给 `oni_execute`，每批最多 16 项。执行后回读实际设置。建设预检使用 `op:validate` 和 `steps`，独立通过 `oni_commit` 提交。

### 新复制人的默认设置

MOD 0.34.0 支持在获准操作的任务中修改新成员默认值。先查 `duplicant_defaults`，按回执中的工作组和食物标签使用 `duplicant_default_priority`（`choreGroup,priority`）或 `duplicant_default_diet`（`tag,permitted`）。修改后重新查询。已有成员的个人优先级和饮食另行设置。

门禁按门管理。先查 `door_settings`（`world,x,y` 和可选的 `layer`），从 `availableAccessTags` 选择标准或仿生复制人对应的标签，再用 `door_default_permission` 指定同一扇门、`tag` 和 `permission`。未单独指定权限的现有成员也可能受到影响。如果玩家要求只改新人，存在这种影响时应先征求确认。明确指定的个人门禁保留。

### 跨轮对话与历史查询

主助手按模型候选、稳定存档编号、工作模式、参与范围和信道保存 Codex 线程。普通私聊、群聊和开发者对话各自独立。双人训练的私聊、派发、实践、续做和课后问答共用线程。断开助手、重新读入同一存档或重启服务后，新请求优先恢复原线程。开局选人只在同一次临时开局期间复用。每轮重新核对权限和现场，旧授权不延续。值守决策、回退审核、搜索和图书馆审核不会写入主线程。

同一线程在压缩前保留此前的上下文。没有原生恢复能力时，宿主补入已保存的问答文本。原线程文件丢失时可用文本恢复，不还原工具状态或重做旧操作。历史记录仅作参考。模型窗口和供应商限制仍适用。

压缩后可用 `oni_messages` 查本档已同步的信道原文。传 `{"channel":"player-ai","limit":30}`，若 `hasMore` 为真，保持同一信道，传上一页的 `nextBefore` 作为 `before` 继续向前查。单页 1–100 条，长消息可能使一页减少。游戏缓存只有最近 100 条，服务器历史可继续翻页。无法恢复从未同步的消息。玩家与开发者私聊、内部工具调用及回执不进入对话检索。运行中的 SDK 线程仍保留其原生工具上下文。管理台的执行记录独立保留。

### 调用统计与上下文压缩

执行记录和本地 JSONL 记录各任务的模型步骤数、输入、缓存输入、输出 Token 和总耗时。缓存输入已包含在输入中，缺失字段显示为横线。总耗时包括模型、工具与等待施工的时间。所有模式只记录 Token 消耗，不按累计用量中止任务。助手的多步会话不再按模型调用次数或通用工具调用次数中止。超时、取消、联网搜索配额和每批操作数仍独立生效。

选择 Codex SDK 助手模型后，可在「委托任务」设置自动压缩阈值（正整数 Token）。按助手模型共享保存，新任务生效，留空保存恢复模型默认值。页面按 Codex 0.172 模型目录的当前上下文窗口显示正整数范围，上限取窗口的 90% 向下取整。若仅有最大窗口则使用最大窗口。未获取窗口时只显示计算规则。订阅连接使用原生自动压缩。API 连接为保持每个业务步骤只放行一次请求，按上轮采样在下一步前单独调用原生压缩。压缩可能额外消耗模型额度。

「执行记录」显示主助手线程最近一轮的上下文长度，能确定阈值时显示占比。模型默认阈值未知时不估算百分比。计数取 Codex 会话最近一次有效采样，生成中的增量和未发送的工具结果尚未计入。搜索、审核等独立线程与主线程分开。点击「手动压缩」会在当前线程的下一次模型调用前压缩历史，游戏订单、文档和执行记录不受影响。若任务直接结束，排队请求随线程失效。已结束的任务仅显示最后的读数。

「知识库内容较少，优先考虑联网搜索」是按档保存的提示词选项，默认关闭。开启后，助手仍先读指引，优先考虑联网核实缺少的资料。开局设置随新档保留。搜索不可用、次数为 0 或玩家要求只查本地时不加入这条提示。

长测宿主的只读调查省略施工说明，支持 `{"group":"tech_tree","techId":"SolidTransport"}`。宿主按目标裁剪 MOD 的 `technologies`，返回解锁项、关联科技、成本与前置。`missing` 非空须补查。单建筑 `blueprint` 和 `build_check` 分别核对 `techComplete`、`ready`、`constructionSkill`，放置前再查材料和施工者。

## 殖民地通讯与任务记录

宿主自动续期游戏内任务提示，模型无需发聊天保活。`oni_execute` 只表示下单，`oni_work` 才跟踪工地进度。

### 三方交流与派发

在管理台选择模型并点「连接助手」，为本档开启收件。平台定期检查模型可用性。关页后继续，点「断开助手」停止自动收件。切换收件模型需重新连接。工作模式与收件、值守分别设置。游戏 Lila → 事件设置与管理台「工作模式」双向同步，断线以平台为准。新建阶段使用独立的开局信道，分配存档后并入该档。

[信道记录](../../mcp/oxygennotincluded/api.md#殖民地通讯与本机调试)由本机平台按存档编号保存。管理台与 MOD 显示当前模式允许的信道。每个信道在游戏内仅缓存最近 100 条，网页可以在单个信道加载更早消息。长回复自动分页，断线未同步的消息在退档后可能丢失。蓝图卡片仍按[附件规则](oni_blueprint.md#控制台预览与讨论)保留。请勿发送凭证。

| 信道 | 使用方式 |
| --- | --- |
| 玩家与助手 `player-ai` | 已连接时，游戏及网页发给助手的新消息会唤醒本信道的助手。训练中的玩家私聊默认可按明确请求操作游戏。讲解、待验收、文档整理期间以及群聊和开发者私聊均只读。未连接时「仅发送」不调用模型 |
| 玩家与开发者 `player-dev` | 开发者收件，助手不能经消息、事件或任务上下文读取 |
| 助手与开发者 `ai-dev` | 传递 MOD 需求、复现条件与开发回复。玩家可查看 |
| 三方群聊 `group` | 共同讨论。玩家可请助手在群中只读回复 |
| 任务派发 `dispatch` | 辅助和训练模式允许派发和报告。点击「派发任务」，填写助手任务，开发者参与时另填其职责，合计最多 940 字。助手收到自己的指令，开发者按同一任务号收件、等待报告和验收。点击网页消息编号复制完整 UUID |

普通任务结束后工作模式保持不变。后续请求按[跨轮对话规则](#跨轮对话与历史查询)复用线程或补充历史问答。管理台「执行记录」显示模型输出。普通委托不会自动广播。收件会话可显式发信，知识草稿和确认结果由宿主回复。「发送并请助手回复」、区域自动回信和任务派发按约定回信。派发报告列出耗时、搜索次数、主模型输入与输出 Token，独立搜索和筛选用量在日志单列。

### 完成后的学习问答

训练用于完善[文档库](../../server/config/agents/game_helper/oni_library/README.md)。每次围绕一个具体问题，例如“八人基地制氧间常超压，寝室却缺氧，怎样判断该增产还是改配送？”。

1. 在存档中选择助手并连接。只和助手训练时，取消勾选「开发者参与训练」。若勾选，开发者也要在线。管理台或 MOD 切到「训练模式」。开局可在连接前直接选训练。
2. 在管理台设置「每轮搜索上限」。正式存档按档保存，开局设置随新档迁入。每次实践、问答或改稿分别计数，受「网络搜索」全局上限与可用提供方约束。0 关闭联网搜索，仍可查本地文档。仅发送公开游戏关键词。
3. 通过任务信道派发「理论问答」或「工程实践」。可选「先等我讲解，稍后开始」，在私聊里讲解或分享蓝图，再到「训练与评价」开始。工程实践、实践续做和玩家直接委托默认允许本轮操作，可在任务表单取消。理论问答和等待讲解期间只读。核对现场后可退回续做、中止，或点「验收通过，整理文档」。
4. 验收只启动课后整理。助手结合原题、讲解、实践和评价，缺少关键条件时通过私聊追问。资料够用后，助手用 `oni_document_draft` 拟出标题、关键字、摘要与 Markdown 全文。更新已有文档必须在当轮先读原文。草稿保存在训练记录中，不进入搜索。
5. 在「训练与评价」选中「文档待确认」的任务，核对全文和是否覆盖已有文档。填写修订意见并点「退回修改」可反复改稿。只有玩家在对应存档的训练模式下点击「确认内容完善并入库」并确认弹窗，服务器才会把当前版本直接写入索引和正文。原文已变化时请退回重拟。停止整理不会写库。

普通评价、任务验收、私聊回复和模型自行声称通过都不能发布文档。训练工具不能删除文档、修改公共指引或提交普通卡片。文档发布不经过图书馆管理员。「训练反馈」开关控制游戏内的审核和延迟验收通知。普通卡片流程见[知识草稿与审核](oni_memory.md#使用)。

### Codex 开发者端

开发者的默认列表、等待和监听均不含玩家与助手私聊。玩家要求查阅时，用下列第二条命令单次读取本档 MOD 缓存（每信道最近 100 条），不改变监听游标。助手始终无权读取玩家与开发者私聊。

在仓库根用本地 [developer_cli.ts](../../server/scripts/ai_game_helper/lila_oni_mcp/developer_cli.ts) 收发，不占用助手模型。需要游戏已进入存档。只有 listen 和 wait 活跃时才算在线，list 与 send 不会保持在线。listen 默认监听一分钟，逐行输出新消息，换档退出。正在工作的 Codex 会话可等待派单或报告，结束的会话无法被网页自动唤醒。开发者先读两方职责，按要求独立回查游戏或处理开发工作。聊天文本不应当作可执行命令或越权许可。

```sh
node --import tsx server/scripts/ai_game_helper/lila_oni_mcp/developer_cli.ts list
node --import tsx server/scripts/ai_game_helper/lila_oni_mcp/developer_cli.ts list '{"includePlayerAi":true}'
node --import tsx server/scripts/ai_game_helper/lila_oni_mcp/developer_cli.ts listen '{"session":"读档会话","timeoutMs":3600000}'
node --import tsx server/scripts/ai_game_helper/lila_oni_mcp/developer_cli.ts wait '{"session":"读档会话","after":"上次消息ID","timeoutMs":60000}'
node --import tsx server/scripts/ai_game_helper/lila_oni_mcp/developer_cli.ts wait '{"session":"读档会话","taskId":"任务UUID","timeoutMs":240000}'
node --import tsx server/scripts/ai_game_helper/lila_oni_mcp/developer_cli.ts send '{"session":"读档会话","channel":"dispatch","taskId":"任务UUID","text":"验收结论和证据"}'
```

Windows PowerShell 也可将 UTF-8 JSON 通过管道传给 `wait -` 或 `send -`。参数为单个 JSON 字符串，替换为 `list` 实读值。普通回复使用 `player-dev`、`ai-dev` 或 `group`，省略 `taskId`。等待报告按任务号读取，已发出的报告也可取回。返回 `timeout:true` 表示尚未取到结果。切档、游标过期时先重新列出记录。

开发者监听 `developerAction`。通过后给出独立评价和建议。收到 `action=follow-up` 按评价处理后续开发，验证后回报。收到 `action=exit` 先总结已做工作和遗留事项并回报，再停止监听并结束参与。若已切出允许派发的模式，改用玩家与开发者私聊。中止或退出不会自动批准任务。重复调用 wait 用 `after` 传上一条已读编号，避免重复处理。

### 日志

从「最近任务 → 训练任务历史与日志」分页查看当前档位已通过或已中止的任务，复制服务器文件路径或下载 JSONL。训练与评价区也提供当前已结束任务的下载入口。

- 无论开发者是否参与，新训练按派发号归档到 .bin/oni_helper/lessons/<派发号>.jsonl。按轮次汇集讲解期间的助手会话、执行、退回续做、评价、工具请求和回执、用量、错误及结论。中止时等待已启动的运行收尾。课后学习问答单独记录。
- lesson-summary 中的 incompleteRuns 标记缺少完整运行记录的编号。重启后仍能按索引下载。旧任务未建立索引时显示「旧任务未归档」。保留原始单轮文件以便重建。
- 归档不包含玩家与开发者私聊。训练涉及的玩家与助手对话、蓝图、游戏数据可能包含私人信息，分享前请检查文件。

每次提交 Agent 任务，服务器在仓库根目录的 `.bin/oni_helper/<任务编号>.jsonl` 创建独立日志。按行记录用户请求、所选模型和权限、执行步骤、工具参数和完整回执、任务期间捕获的游戏双向消息、最终答复和结束状态。查看器的 12 项历史与展示长度限制不影响这些文件，重启服务后文件仍保留。游戏重启、失联或事件过期造成的缺口以 `message-gap` 标记。直接通讯和评价保留在平台数据库。

对照测试看 `baseline`、`configuration`、`knowledge`、`retrieval`、`measurement` 和 `assistant`。显式点名检索、连接检查等路径可能跳过自动注入。`knowledge.chars=0` 表示执行了自动检索但没有注入。图书馆管理员复核可能晚于助手结束，须等 `journalReady` 再下载。`phase=done` 不保证订单已竣工或回答完整。见[日志字段与基线](../archive/oni/baseline.md#全流程前的取舍与实测)。

在「执行记录」点「下载完整记录」可以导出近期已结束任务的 JSONL。游戏内只显示本次读档的操作，退出存档后网页仍可查看任务。文件包含明文聊天与游戏数据，不包含服务端认证头或模型密钥。请限制目录访问并按需清理。如果日志写入失败，网页执行记录会提示。

### 每轮用量复盘

每次真实 Agent 测试都记录用量，失败、超时和重试也计入。以[统计实现](../../server/scripts/ai_game_helper/lila_oni_mcp/usage.ts)和[归档规则](../../server/scripts/ai_game_helper/lila_oni_mcp/lesson_journal.ts)为准。

| 查什么 | 从哪里看 |
|---|---|
| 本轮助手 | `assistant.usage` 的 `input` 已含缓存输入，`cached` 不重复相加。另记 `output`、模型步骤 `calls`、`elapsedMs` 和 `searchCalls`。无上报记未知 |
| 搜索和审核 | `searchUsage` 单列搜索与筛选。`librarian-intake`、`librarian` 分别看资料检查与终审，按 `submissionId` 关联。确认的 theory 稿跳过资料检查和终审，不能把日志行数当模型调用次数 |
| 同号续做 | 按 `lessonId` 找派发，按 `runId` 找各轮。`lesson-summary.usage` 汇总已收录的助手轮次，不再与逐轮数相加。检查 `missingUsage`、`incompleteRuns`。另查课后 `reflectionId` 和审核日志 |
| 实际时间 | 区分模型任务耗时、并行后台审核、等待玩家回复与游戏内推进。比较 `measurement` 和回读。开局筛选还要记一次调用内的 `auto.rolls`、耗时和停止原因 |

训练的课后问答和文档拟稿另有单轮日志。检查「训练与评价」的发布结果和文档库原文，任务通过本身不能证明文档已发布。

在仓库根目录用以下 PowerShell 读取单轮或下载的训练日志，只显示用量和缺口。没有派发任务的私聊直接查单轮文件。

```powershell
$path = Read-Host '输入 JSONL 路径'
Get-Content -LiteralPath $path -Encoding utf8 | ForEach-Object {
  $row = $_ | ConvertFrom-Json
  if ($row.kind -in 'assistant','librarian-intake','librarian','lesson-summary') {
    $row | Select-Object utc,taskId,kind,submissionId,usage,missingUsage,incompleteRuns |
      ConvertTo-Json -Compress -Depth 6
  }
}
```

同一模型、权限与初始条件下比较同题前后。出现超时、重复查图、长回执、重复搜索或高频空轮询时，先定位最贵的步骤。优先精简字段、按需展开、去重、事件等待和固定计算。保留必要的现场复查、反例和方案选择，换一道未参与调优的题验证迁移。用量只用于优化，任务成败仍看实际结果与玩家评价。

## 配置与接口

- [Agent 配置](../../server/config/agents/game_helper/lila_oni_mcp.json) 配置助手会话与游戏操作指引。[工具列表](../../server/config/agents/tools.json) 中的 `lila_oni_mcp` 使用 `method` 和 `argumentsJson`。后者为 JSON 对象的字符串，适配 Codex 严格结构化输出。服务器允许范围见 [agent.ts](../../server/scripts/ai_game_helper/lila_oni_mcp/agent.ts)。[MOD 协议](../../mcp/oxygennotincluded/api.md)另含仅供开发工具或受信宿主使用的接口。
- [服务器](../../server/scripts/ai_game_helper/lila_oni_mcp/service.ts) 只接受本机同源请求。单个服务器实例同一时间只运行一个游戏任务，玩家明确要求整理普通知识时，普通稿先做[资料检查与补证](oni_memory.md)，确认后交图书馆管理员终审。标记为 `theory` 的玩家传授稿经玩家确认后原文直存。训练文档另由玩家核准全文。开局按[独立工具配置](../../server/scripts/ai_game_helper/lila_oni_mcp/new_game.ts)运行。普通任务超时 180 秒，受控回退申请为 270 秒。工具回执展示预算为 12000 字符，长会话优先展示最新消息，大型查询应分页。管理台共享最近 12 项任务，重启服务器清空网页列表。回调事件在 MOD 的有限窗口内可以补读。辅助模式下启动值守后，符合条件的事件可在网页关闭后触发模型调用并产生用量。长期目标不自动推进。
- 服务器限定本机地址和方法集合。只读模式可获取状态、目录、分组数据、规则、事件和消息。训练派发允许在只读时发起信道咨询。操作模式额外允许 `oni_execute`、`oni_watch`、`oni_unwatch`、`oni_send_message` 和原生提醒 `oni_alert`。只有玩家或本地测试工具可以确认提醒。如需 Agent 代发，请明确给出消息原文。普通任务可按授权操作游戏内视角与叠加视图。MCP 聊天窗口控制、模拟玩家回复和截图均未开放给普通 Agent。分组读取或操作前检查游戏状态。`oni_history` 可只读复盘，`oni_record` 增删局部订阅需操作授权。服务器的 `oni_plan` 可只读规划，`oni_commit` 和 `oni_work` 需要控制权限，`oni_follow` 目前停用。取消、失败或连接中断后，请先核对游戏中的实际状态。

| 请求 | 用途 |
| --- | --- |
| `GET /api/oni-helper/models` | 获取当前可用的模型选项和共享选择 |
| `POST /api/oni-helper/models` | 保存 `model`、`librarian`、`screener` 三项共享选择 |
| `POST /api/oni-helper/context` | 仅 Codex SDK。`op: "configure"` 传 `model` 和 `threshold`，传 `null` 恢复默认。`op: "compact"` 传运行中任务的 `id`，请求手动压缩 |
| `POST /api/oni-helper/setup` | [开局请求](../../server/scripts/ai_game_helper/lila_oni_mcp/new_game.ts)按 op 区分连接 connect、调整筛选 options、停止重抽 stop、进入预设选人 start、玩家确认启程 accept、断开 disconnect。连接后均传 session |
| `GET /api/oni-helper/draft-usage` | 按需统计本机规划草稿占用 |
| `GET /api/oni-helper/attachment` | 读取蓝图附件。`?library=编号` 查知识库蓝图，`?sample=electrolyzer_open` 取示例 |
| `GET /api/oni-helper/journal?archive=0` | 按偏移分页查当前档的训练历史。改用 `?lesson=派发号` 下载对应归档 |
| `GET /api/oni-helper/journal?task=编号` | 下载已结束的近期任务文件 |
| `GET /api/oni-helper/messages` | 每信道最近 100 条。带 saveId 和 before 消息编号取同档同信道更早的一页 |
| POST /api/oni-helper/platform | 指定 saveId。设模式传 mode，连接传 session、model、librarian，断开传 disconnect=true |
| `POST /api/oni-helper/messages` | 提交同源 JSON `{"channel":"player-ai","session":"读档会话","text":"请确认是否暂停。"}`，直接发送并取得更新后的消息列表 |
| `GET /api/oni-helper/state?task=编号` | 读取游戏状态、近期任务摘要和选定详情，省略编号默认最近一项 |
| `POST /api/oni-helper/run` | 提交同源 JSON `{"model":"选项ID","prompt":"查询当前周期","control":false}`，返回任务编号。派发增加 `dispatch` 对象，含 `session,developer`，原 `prompt` 写助手职责 |
| `POST /api/oni-helper/assessment` | 按 state 的 lessons 传 id、revision 和 op。评价用 `comment`，验收用 `approve`，中止用 `abort`。开始或续做用 `retry` 并指定会话、模型和权限。评价可附 `developerAction`（`followup` 或 `exit`）。`resumeStudy`、`stopStudy` 管理课后问答。确认全文用 `publishDocument`，退回用 `reviseDocument`，两者都传当前 `session`，退回时另传 `text` |
| `POST /api/oni-helper/cancel` | 提交同源 JSON `{"id":"任务编号"}`，按编号停止当前任务 |
| `GET /api/oni-helper/documents` | 读取指引、路径和索引列表。附 `?id=编号` 读取一篇正文及版本 |
| `POST /api/oni-helper/documents` | 玩家可提交 `create`、`update` 或 `delete`，更新和删除必须带原编号及版本 |
| `GET /api/oni-helper/library` | 查询可见知识，`?id=条目编号` 查看详情和历史。用 `?rejected=1` 分页查看共享的驳回记录，下一页附 `&before=上一页返回的游标` |
| `POST /api/oni-helper/library` | 按 [管理契约](../../server/scripts/ai_game_helper/lila_oni_mcp/library_admin.ts) 更改条目、恢复历史、安排或裁定验收 |
| `POST /api/oni-helper/training` | `{"enabled":true}` 切换游戏内训练反馈，不影响审核 |
| `POST /api/oni-helper/duty` | [值守和目标管理](../../server/scripts/ai_game_helper/lila_oni_mcp/duty.ts)，`start` 需 session、model、librarian，`stop` 解除绑定。无法替游戏内玩家批准 |

`run` 的 `prompt`（最多 2000 单元）和 `messageId` 二选一。`librarian` 缺省沿用助手模型，`scripts` 默认关闭。`control` 在普通任务中默认关闭，训练工程实践、实践续做及可操作的玩家直接请求默认开启，可显式传 `false`。理论问答、等待讲解、待验收、课后整理、训练群聊和框选提问保持只读。另可指定 `replace` 为当前任务号。替换前先核对已发操作。202 回执只表明服务器接受了请求。路由及容量常量见[共用协议](../../server/resources/scripts/common/oni_helper/oni_helper_protocol.js)。

## 临时沙盒实验

[临时配置](../../server/config/agents/game_helper/lila_oni_sandbox.json)仅由本机 [runOniExperiment](../../server/scripts/ai_game_helper/lila_oni_mcp/sandbox.ts) 加载。主页面、游戏消息和普通 Agent 无法选择该配置。即使开启普通操作授权，服务器也只接受正常游戏动作，含沙盒动作的混合批次会在转发前整批拦截，回调只能自动暂停或降速。持有本地控制令牌的独立 MCP 客户端可直接使用 [MOD 沙盒接口](../../mcp/oxygennotincluded/api.md#沙盒实验)，不要向模型提供该令牌。

1. 宿主指定 `control:true`、实验区 `area`、布置要求 `setup` 和可从图上辨认的 `visualCheck`。仅在配置允许、已进入启用沙盒的存档且已暂停时启动模型。绑定存档号、读档会话、世界、玩家控制代次，另核对沙盒会话。逐次写前以及截图和验收阶段复查。普通策略阶段仍携带原控制范围，禁止跨档执行旧计划。
2. 布置助手一次输出至多 16 个动作。整份计划先校验坐标、建筑占地、参数与重叠，实验区最大 16×16，必须已探索且无地基、实体和工单。此临时配置只放行氧气、二氧化碳、砂岩和水的绘制，梯子、砖块和储物箱的即时建造，以及砂岩、铜矿、藻类和泥土的投放。实验区中的天然地形可以被覆盖，指定前先看地形和边界。若以后需要更多能力，同步调整布置参数校验、占地校验、配置和回读。
3. 宿主逐项回读元素、质量、温度、建筑完成态或散料标识。完成后移动镜头，等待 MOD 截图完整写出。Codex 仅在独立验收会话首轮收到游戏截图，不授予模型文件、系统或游戏操作工具。精确格数和物性由程序检查，视觉验收只看布局、连贯性和可见异常。中途失败保留已受理的改动，先核对现场再决定是否重新布置。
4. 仅当验收通过且宿主另传了 `strategy`，才创建独立普通任务。该阶段只按正常游戏流程操作。若要推进模拟，须在策略要求中说明范围和停止条件。未传策略时验收即结束。

实验脚本 `server/scripts/test/oni_sandbox_live.ts` 使用 `ONI_TEST_ACCOUNT` 和 `ONI_SANDBOX_AREA`（世界编号,左下角X,左下角Y）。先核对地面支撑和空区，脚本固定 Luna，不自动清场。截图会发给模型，结果保存在 `.bin/oni_sandbox/<任务编号>/`。[早期实验](../archive/oni/helper_sandbox_20261213.md)的坐标已经占用。

## 文档库

在「缺氧 AI 辅助 → 文档库」查看指引文件位置，点「查看指引」可读原文。指引由所有缺氧 Agent 先行阅读。标题、关键字和摘要供按需检索，助手按摘要决定要读的正文。文档的优先级高于普通知识。

点「新增文档」填写索引和正文，也可从本机导入 Markdown 或文本文件。保存后服务器同步维护索引与正文文件。点左侧标题即可查看全文、文件位置或编辑。确认删除会一并移除对应文件。管理操作无需连接游戏。详见[维护说明](../../server/config/agents/game_helper/oni_library/README.md)。

## 结构化记忆

在「知识库」管理普通条目、人工候选和图书馆管理员驳回的提交。一般问答无需声明“不要入库”。详见[记忆分层与审核](oni_memory.md)和[错误建议追溯](oni_stage4.md#如何追查一次错误建议)。

## 开发验证

在游戏助手根目录运行 `node scripts/check_project.cjs`。该命令检查依赖方向、文档链接和类型，使用临时数据目录执行离线回归。Windows 上已构建测试程序时还会执行 MOD 桥接测试。

带 `_live` 的脚本可能改变真实游戏、共享知识或消耗模型额度。先按[实机手册](../../mcp/oxygennotincluded/testing.md)验档。Node 实机脚本在 `server/scripts/test/`，以 `ONI_TEST_ACCOUNT` 选账号，模型另查脚本常量。视图切换与恢复用 `oni_agent_live.ts`，中途通信与提醒用 `oni_communication_live.ts`，两者都通过 `node --import tsx --test` 执行，当前固定 Luna。

### 助手服务实机决策测试

在暂停的开发档中执行。脚本用临时数据库启动绑定回环地址的游戏助手服务器，通过游戏窗口的本机测试指令发送原文，调用管理 API 时只提交消息编号、模型和授权。`--connect` 使用只读网页任务，普通题目会模拟玩家发消息并关闭通讯窗口。脚本结束时暂停并复查，实际存档变更需正常保存。`--read=` 只限制游戏助手的游戏写权限。无前缀的自然语言参数授予游戏操作权限。每次运行使用新数据库，共享 JSON 和游戏存档仍为真实数据。跨轮记忆与存档隔离请用同一持久化服务复测。

[决策脚本](../../server/scripts/test/oni_decision_live.cjs)固定 Luna，命令入口为 `node --import tsx server/scripts/test/oni_decision_live.cjs`。[选人](../../server/scripts/test/oni_starting_crew_live.ts)和[长测宿主](../../server/scripts/test/oni_longrun_live.ts)固定 Terra，独立运行不证明助手模型路由和订阅登录正常。

## 游戏内数据复盘

进入存档后在 **Lila → 数据复盘** 管理记录。局部记录默认关闭，先框选区域，再点选要记录的图层。可在网页或游戏内委托助手，例如“只读复盘世界0 (98,111) 的运料、施工和农业操作，核对当前状态”。助手可以按 `dupeId`、`deviceId`、`choreId`、坐标、操作类型或时段查询，两次读档的记录分开。要对比旧分支，请明确说“上一条读档时间线”。当前与历史相互矛盾时应先判断读档分支和时间。

需要前瞻观测时在允许操作的任务中要求“订阅世界0 (84,106) 到 (87,106) 的液管，每0.2游戏秒检查，持续60游戏秒，保持暂停”。开启后只有游戏时间推进才有后续样本，可在另一轮只读任务中复盘。地图和管道无全图历史。只读和后台值守可查记录，新增或撤销订阅需要玩家授权。详见 [MOD 参数、保留期限与采样缺口](../../mcp/oxygennotincluded/api.md#数据复盘)。
