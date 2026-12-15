# AI 游戏助手

使用 Node.js 26 和 npm。本项目自带 [server/lilanode/](server/lilanode/README.md)，可独立部署。模型目录和订阅配置读取本项目副本。Windows 双击 `start.bat`，Linux 和 macOS 运行 `bash start.sh`。脚本检查本项目和公共库，首次缺包时联网安装。也可以打开 [VS Code 工作区](aigameassistant.code-workspace)，允许初始化任务后按 F5。运行 `bash start.sh --foreground` 或在依赖就绪后执行 `node server/scripts/main.js` 可在前台启动，按 Ctrl+C 停止。

从[首页](http://127.0.0.1:3100/)进入游戏。服务只监听本机 IPv4 回环地址，无需登录或启动主站。能访问服务的本机用户均可使用或修改配置，请勿代理到公网。

## 系统设置

1. 打开[系统设置](http://127.0.0.1:3100/html/settings.html)，选择 LLM 服务商并保存 API Key。密钥按服务商加密入库，页面只显示记录编号和时间。使用相同数据库的主站与助手共用密钥，删除会同时影响两端。
2. 在同页填写 Agent 名称、服务商和模型。回到缺氧管理页，为助手与图书馆管理员分别选择模型。选择保存在服务器，旧版浏览器本地选择需重新指定一次。
3. 在系统设置的「网络搜索」中新增或编辑连接。每条 GLM 连接单独保存密钥，编辑时留空可保留。新增后在「当前连接」中选择并应用，也可选择「关闭搜索」。删除启用中的连接会关闭搜索。训练的搜索次数上限在缺氧管理页设置。
4. 使用可选的 Codex 订阅时，在 `server/lilanode/server/config/agents/codex_accounts.json` 中开放对应的 `webEnabled`，在助手根目录执行 `node --require ./scripts/data_root.cjs --import tsx server/lilanode/server/scripts/agent_tools/codex/account_cli.ts login <账号ID>` 完成登录。

## 数据与迁移

与主站共用数据库时，请先备份数据库和配套加密密钥，并同步升级所有修改搜索设置的服务。首次成功修改搜索连接时，公共库会把旧配置与密钥转入加密连接列表。旧版服务无法读取新列表，回退时需恢复配套备份。

首次启动无需设置环境变量。缺氧的设置、文档、知识和训练记录共享，现场数据按存档保存。首次升级从已有模型路由导入不同的服务商与模型组合，后续直接维护 Agent 配置。迁移前请停止服务并备份完整数据目录。

独立部署时，数据默认保存在项目根目录的 `.bin/`。升级已有工作区时，若本项目尚无数据库且上级存在原数据库和缺氧记录，仍使用原数据目录。数据库 `aiparadise.sqlite` 和加密文件 `aiparadise.sqlite.model-key` 需配套保管。此目录还保存 Codex 登录与线程、`oni_helper/` 日志和草稿。服务日志与 Mastra 数据在 `aigameassistant/` 子目录中。请勿提交私有数据。需要单独部署时可以用 `AI_DATA_ROOT` 指定绝对路径，或用 `ASSISTANT_DATABASE_FILE` 单独指定数据库。端口默认由[服务配置](server/config/main.json)指定，可用 `PORT` 覆盖。

## 检查

本目录的 `npm test` 检查依赖边界、TypeScript、服务启动和离线测试。已在 Windows 构建 `fixture.exe` 时还会运行 MOD 桥接测试。离线历史计量用例优先读取本项目 `.bin/longrun/`，也可通过 `ONI_EVIDENCE_DIR` 指定历史证据目录，缺少私有样本时跳过对应案例。真实 MOD 和模型的验证另见[缺氧交接页](doc/oni/oni_handoff.md)与 [MOD 说明](mcp/oxygennotincluded/README.md)。

## 增加游戏

1. 在 `server/scripts/ai_game_helper/<游戏>/` 实现 [GamePlugin](server/scripts/platform/plugin_host.ts)。插件提供说明、首页插图、页面、静态资源清单、独立 API 前缀和创建方法。实例实现 `handle` 与 `stop`。游戏专属表通过公共 SQLite 扩展接口注册。
2. 将资源放在 `server/resources/`，私有配置放在 `server/config/`。浏览器与服务端共用的纯 JS 协议放在 `server/resources/scripts/common/<游戏>/`。
3. 只在[装配清单](server/scripts/platform/catalog.ts)登记插件。首页读取 `/api/assistants`。将插件 ID 加入 `disabledPlugins` 后重启可停用该游戏及其资源。参见[缺氧插件](server/scripts/ai_game_helper/lila_oni_mcp/plugin.ts)与[文档导航](doc/README.md)。
