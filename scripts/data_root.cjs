const { existsSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { databaseFileName } = require('../server/config/main.json');

// 已有安装继续使用同一套数据库、加密文件、线程和草稿。独立安装默认使用本项目目录。
const local = resolve(__dirname, '../.bin');
const previous = resolve(__dirname, '../../.bin');
if (!process.env.AI_DATA_ROOT && !process.env.ASSISTANT_DATABASE_FILE &&
    !existsSync(join(local, databaseFileName)) && existsSync(join(previous, databaseFileName)) &&
    existsSync(join(previous, 'aigameassistant'))) {
  process.env.AI_DATA_ROOT = previous;
}
module.exports = process.env.AI_DATA_ROOT || local;
