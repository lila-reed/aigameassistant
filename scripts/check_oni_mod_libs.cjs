/** 检查本地 ONI MOD 编译引用，不安装依赖也不访问游戏进程。 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const PROJECT = path.join(ROOT, 'mcp', 'oxygennotincluded', 'oni_mcp.csproj');
const LIBRARY = path.join(ROOT, 'mcp', 'oxygennotincluded', 'lib');
const GAME_NAME = 'Oxygen Not Included';

/** 从实际 csproj 引用读取必须复制的游戏程序集。 */
function requiredLibraries(projectPath = PROJECT) {
  if (!fs.existsSync(projectPath)) return [];
  const xml = fs.readFileSync(projectPath, 'utf8');
  const references = [...xml.matchAll(/<Reference\s+Include="([^"]+\.dll(?:;[^"]+\.dll)*)"/gi)];
  return [...new Set(references.flatMap(match => match[1].split(';').map(value => path.basename(value.trim()))))];
}

/** 汇总缺失库和可执行的修复说明。 */
function checkLibraries(libraryDirectory = LIBRARY, projectPath = PROJECT) {
  const required = requiredLibraries(projectPath);
  const missing = required.filter(name => !fs.existsSync(path.join(libraryDirectory, name)));
  return { required, missing, libraryDirectory };
}

/** 缺少游戏 DLL 时说明如何在本机查找和复制。 */
function printLibraryStatus(result, output = console) {
  if (!result.required.length) {
    output.warn('[缺氧 MOD] 未找到 MOD 项目引用清单，请检查工作区文件。');
    return false;
  }
  if (!result.missing.length) {
    output.log('[缺氧 MOD] 编译所需游戏 DLL 已就绪。');
    return true;
  }
  output.warn('[缺氧 MOD] 缺少编译所需的游戏 DLL：' + result.missing.join(', '));
  output.warn('请让 AI 协助在本机 Steam 库中查找《缺氧》安装目录，从 OxygenNotIncluded_Data/Managed 复制上述 DLL 到：');
  output.warn(result.libraryDirectory);
  output.warn('只复制项目引用的文件，不要提交这些 DLL 到 Git。');
  return false;
}

if (require.main === module) {
  const status = checkLibraries();
  printLibraryStatus(status);
  if (status.missing.length || !status.required.length) process.exitCode = 1;
}

module.exports = { requiredLibraries, checkLibraries, printLibraryStatus };
