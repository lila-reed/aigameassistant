/** 独立打开平台时也能从尚未初始化的 Git 克隆启动。 */
const { existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { execFileSync } = require('node:child_process');
const root = resolve(__dirname, '..');
if (!existsSync(resolve(root, 'server/lilanode/scripts/initialize_workspace.cjs'))) {
  execFileSync('git', ['submodule', 'update', '--init', '--recursive', '--', 'server/lilanode'],
    { cwd: root, stdio: 'inherit', windowsHide: true });
}
require('../server/lilanode/scripts/initialize_workspace.cjs').initialize(root);
