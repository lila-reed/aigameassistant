# AI 游戏助手

请安装 Node.js 26 和 npm。Windows 双击 `start.bat`，Linux 和 macOS 执行 `bash start.sh`。首次启动会联网安装缺少的依赖。如果使用 Git 下载，请安装 Git 并用 `git clone --recurse-submodules` 克隆，启动脚本也会自动补齐缺失的公共库。未安装游戏插件时仍可打开首页和系统设置。

从[首页](http://127.0.0.1:3100/)进入游戏。服务只监听本机 IPv4 回环地址，无需登录或启动主站。能访问服务的本机用户均可使用或修改配置，请勿代理到公网。

## 系统设置

1. 打开[系统设置](http://127.0.0.1:3100/html/settings.html)，选择 LLM 服务商并保存 API Key。密钥按服务商加密入库，页面只显示记录编号和时间。使用相同数据库的主站与助手共用密钥，删除会同时影响两端。
2. 在同页填写 Agent 名称、服务商和模型。在各插件管理页选择所需模型。选择保存在服务器，旧版浏览器本地选择需重新指定一次。
3. 在「语音合成」中选择 ElevenLabs 或千问 Qwen TTS，保存或删除该服务商的 API Key。千问使用阿里云百炼密钥。语音密钥与模型密钥分开管理，默认使用该服务商最新添加的一条。保存时不会调用合成服务。
   - 点击千问密钥旁的「音色管理」，选择云端可用的 Qwen Audio TTS 自定义音色，填写显示名称并添加。在助手的语音设置中刷新列表并选择千问即可看到。再次保存同一音色可改名。
   - 导入的音色自动使用对应密钥和云端目标模型。同一音色由多条密钥导入时，优先使用编号较新的密钥。删除密钥会一并删除关联的本地记录，云端音色不受影响。
4. 在系统设置的「网络搜索」中新增或编辑连接。每条 GLM 连接单独保存密钥，编辑时留空可保留。新增后在「当前连接」中选择并应用，也可选择「关闭搜索」。删除启用中的连接会关闭搜索。
5. 使用可选的 Codex 订阅时，在 `server/lilanode/server/config/agents/codex_accounts.json` 中开放对应的 `webEnabled`，在助手根目录执行 `node --require ./scripts/data_root.cjs --import tsx server/lilanode/server/scripts/agent_tools/codex/account_cli.ts login <账号ID>` 完成登录。

## 数据与迁移

与主站共用数据库时，请先备份数据库和配套加密密钥，并同步升级所有修改搜索设置的服务。首次成功修改搜索连接时，公共库会把旧配置与密钥转入加密连接列表。旧版服务无法读取新列表，回退时需恢复配套备份。

首次启动无需设置环境变量。首次升级从已有模型路由导入不同的服务商与模型组合，后续直接维护 Agent 配置。迁移前请停止服务并备份完整数据目录。

独立部署时，数据默认保存在项目根目录的 `.bin/`。升级已有工作区时，若本项目尚无数据库且上级存在原数据库和 `aigameassistant/` 服务目录，仍使用原数据目录。数据库 `aiparadise.sqlite` 和加密文件 `aiparadise.sqlite.model-key` 需配套保管。此目录还保存 Codex 登录与线程及各插件的数据。服务日志与 Mastra 数据在 `aigameassistant/` 子目录中。请勿提交私有数据。需要单独部署时可以用 `AI_DATA_ROOT` 指定绝对路径，或用 `ASSISTANT_DATABASE_FILE` 单独指定数据库。端口默认由[服务配置](server/config/main.json)指定，可用 `PORT` 覆盖。

## 安装和停用助手

在平台目录运行 `npm install ./example-plugin-1.0.0.tgz`，把示例文件名换成已取得的可信插件包。打开[服务配置](server/config/main.json)，在 `plugins` 数组中加入插件提供的包名，保存并重启平台。要停用某款助手，请将其插件 ID 加入 `disabledPlugins` 后重启。停用后该助手的页面和 API 均不可用。

如需在终端运行，执行 `npm start`，按 Ctrl+C 停止服务。启动时会检查并补装缺少的依赖，包括 ElevenLabs SDK 和随平台提供的 `vendor/dashscope-sdk-nodejs-0.1.0.tgz`。请保留该本地安装包。
