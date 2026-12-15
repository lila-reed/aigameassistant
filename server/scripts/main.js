/** 本地助手独立入口。所有路径均相对本文件解析。 */
require('../../scripts/data_root.cjs');
require('tsx/cjs');
require('./platform/application.ts').start().catch(error => {
  console.error('游戏助手启动失败', error);
  process.exitCode = 1;
});
