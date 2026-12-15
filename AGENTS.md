# AI 游戏助手贡献指南

开始前查看工作区状态与差异，保护已有修改。阅读 [项目说明](README.md) 和 [文档导航](doc/README.md)。
只依赖本项目、内置于 `server/lilanode/` 的公共库和 npm 包。具体游戏从装配清单注册，公共宿主不得引用游戏业务实现。文件名用小写下划线，类型用 PascalCase，方法和字段用 camelCase。
使用 Node.js 26。在本目录执行 `node scripts/check_project.cjs`，包含类型检查和离线回归。每次启动的临时服务均须在结束前关闭并核验端口释放。

## lilanode 公共库修改原则

- `server/lilanode/` 只接受可供其他项目复用的通用修改。仅适用于本项目的业务逻辑、配置和兼容处理必须留在本项目的宿主或游戏插件中。涉及两者时，先拆分通用能力与项目适配，仅将通用部分写入公共库。
- 修改公共库前，在本项目根目录执行 `git -C server/lilanode rev-parse --short HEAD`，记录修改前公共库的最新提交哈希。不得用本项目的提交哈希代替。
- 每次修改公共库都必须同步更新 [lilanode 变更记录](server/lilanode/CHANGELOG.md)，在新条目中注明上述修改前的提交哈希，说明变更内容、对调用方的影响及必要的适配或迁移步骤。

## 《缺氧》MOD 与 AI 助理

- 接手缺氧任务先看 [新会话交接](doc/oni/oni_handoff.md) 与 [MOD 测试规则](mcp/oxygennotincluded/AGENTS.md)。阶段进度、待验收问题和各专题文档从交接页进入。[历史归档](doc/archive/oni/README.md)仅供追溯，日常检索排除 `doc/archive/`。
- 每轮执行[开发前检查](doc/oni/oni_handoff.md#每次开发前)与[测试收尾](doc/oni/oni_handoff.md#测试与收尾)。每次 Agent 测试复盘 Token、耗时、重复调用及实际效果，优化异常开销后同题复测。
- 参与训练时按[开发者收件流程](doc/oni/oni_helper.md#codex-开发者端)核对档位、任务号和未读评价。玩家通过后独立点评。按明确的开发者后续要求开发、验证并回报，收到总结退出要求时先回报再结束监听和本次训练参与。不得替玩家验收。
- 游戏插件在 `mcp/oxygennotincluded/`，服务器宿主在 `server/scripts/ai_game_helper/lila_oni_mcp/`，助手、审核与实验配置在 `server/config/agents/game_helper/`，独立助手页面入口为 `server/resources/html/oni_helper.html`。本机开发测试工具权限大于项目内游戏助手。
- 仅改文档无需启动游戏。实机测试先核对开发档，结束必须暂停并回读，保存并核验开发进度。不能代替玩家同意回退。`oni*.test.ts` 为离线回归，`*_live.*` 可能改变真实游戏或消耗模型额度。

## 子 Agent 分工

- 主 Agent 先判断能否划分独立、可验证的任务。范围明确的非前端编码和测试排查优先交给 GPT-6 Luna，写清目标、可修改文件和验收条件。
- 主 Agent 负责方案、协调、最终差异审查和亲自运行相关测试。简单问答、小改动、同段代码的反复联调、疑难排查和架构级工作由主 Agent 处理。
- 前端 HTML 和 CSS 由主 Agent 负责，关联的后端或逻辑工作达到一定规模时可单独委派。
