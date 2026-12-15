/** 只运行独立助手的离线测试。测试进程始终使用临时数据目录。 */
const { spawnSync } = require('node:child_process');
const { existsSync, readdirSync, mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { checkShared, checkProject } = require('../server/lilanode/scripts/check_modules.cjs');

const root = path.resolve(__dirname, '..');
const shared = path.join(root, 'server/lilanode');
checkShared();
checkProject(root, [], (source, target, issue) => {
  const platform = 'server/scripts/platform/';
  const catalog = platform + 'catalog.ts';
  const plugins = 'server/scripts/ai_game_helper/';
  if (target.startsWith(plugins)) {
    if (source === catalog || source.startsWith('server/scripts/test/')) return;
    if (!source.startsWith(plugins) || source.split('/')[3] !== target.split('/')[3]) {
      issue('只有装配清单和本游戏可以引用游戏实现');
    }
  }
  if (source.startsWith(plugins) && (target === catalog || target === platform + 'application.ts')) {
    issue('游戏不得加载装配入口');
  }
});
// 仅历史计量测试读取既有样本。可写服务与测试数据一律隔离。
const evidence = process.env.ONI_EVIDENCE_DIR || path.join(require('./data_root.cjs'), 'longrun');
const data = mkdtempSync(path.join(tmpdir(), 'game-assistant-check-'));
function run(...args) {
  const result = spawnSync(process.execPath, args, {
    cwd: root, stdio: 'inherit', windowsHide: true,
    env: { ...process.env, AI_DATA_ROOT: data, ASSISTANT_DATABASE_FILE: '', ONI_EVIDENCE_DIR: evidence, ONI_SEARCH_LIVE: '0' },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('检查失败 ' + args[0]);
}
try {
  run(path.join(shared, 'scripts/check_doc_links.cjs'), root);
  for (const project of [shared, root]) {
    run(require.resolve('typescript/bin/tsc'), '--noEmit', '-p', path.join(project, 'server/scripts/tsconfig.json'));
  }
  const tests = readdirSync(path.join(root, 'server/scripts/test')).filter(name => /\.test\.[jt]s$/.test(name));
  const files = [...tests.map(name => 'server/scripts/test/' + name), 'scripts/check_oni_mod_libs.test.cjs'];
  const mod = 'mcp/oxygennotincluded/test/';
  if (process.platform === 'win32' && existsSync(path.join(root, mod, 'bin/Release/net48/fixture.exe'))) {
    files.push(mod + 'offline.test.mjs');
  } else {
    console.log('未找到 Windows MOD 测试程序，跳过 C# 桥接测试。构建方法见 mcp/oxygennotincluded/testing.md。');
  }
  run('--import', 'tsx', '--test', '--test-concurrency=4', ...files);
} finally {
  rmSync(data, { recursive: true, force: true });
}
