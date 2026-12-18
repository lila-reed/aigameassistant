/** 仅在用户显式安装画面识别功能时运行。平台日常启动不需要 Python 或联网。 */
const { execFileSync, spawnSync } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const { createReadStream, createWriteStream, existsSync } = require('node:fs');
const { mkdir, rename, rm } = require('node:fs/promises');
const { join, resolve } = require('node:path');
const { pipeline } = require('node:stream/promises');
const model = require('../server/config/dinov3.json');

const root = resolve(__dirname, '..');
const runtime = join(root, '.bin/dinov3');
const models = join(root, 'models/dinov3');
const venv = join(runtime, 'venv');
const windows = process.platform === 'win32';
const python = join(venv, windows ? 'Scripts/python.exe' : 'bin/python');
const options = { cwd: root, stdio: 'inherit', windowsHide: true };

function createEnvironment() {
  const candidates = process.env.DINOV3_PYTHON ? [[process.env.DINOV3_PYTHON]]
    : windows ? [['py', '-3.12'], ['py', '-3.13'], ['py', '-3.14'], ['python']]
      : [['python3.12'], ['python3.13'], ['python3.14'], ['python3']];
  for (const [command, ...args] of candidates) {
    const check = spawnSync(command, [...args, '-c',
      'import sys; sys.exit(not ((3, 12) <= sys.version_info < (3, 15) and sys.maxsize > 2**32))'],
    { windowsHide: true, stdio: 'ignore' });
    if (check.status !== 0) continue;
    execFileSync(command, [...args, '-m', 'venv', venv], options);
    return;
  }
  const url = windows ? 'https://www.python.org/downloads/windows/' : 'https://www.python.org/downloads/';
  throw new Error('未找到兼容的 Python。请点击官方链接安装 64 位 Python 3.12–3.14，或设置 DINOV3_PYTHON 后重试。\n' + url);
}

async function matches(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex') === model.sha256;
}

async function download() {
  await mkdir(models, { recursive: true });
  const target = join(models, model.file);
  if (existsSync(target) && await matches(target)) return;
  const temporary = target + '.' + randomUUID() + '.part';
  console.log('下载 DINOv3 ViT-S/16（timm，约 86 MB），许可见 models/dinov3/LICENSE.md');
  try {
    const response = await fetch(model.url, { signal: AbortSignal.timeout(600000) });
    if (!response.ok || !response.body) throw new Error('模型下载失败，HTTP ' + response.status);
    let bytes = 0;
    await pipeline(response.body, async function* (source) {
      for await (const chunk of source) {
        bytes += chunk.length;
        if (bytes > model.bytes) throw new Error('模型大小超出预期');
        yield chunk;
      }
    }, createWriteStream(temporary, { flags: 'wx' }));
    if (bytes !== model.bytes || !await matches(temporary)) throw new Error('模型文件不完整或 SHA-256 不匹配');
    await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function setup() {
  if (!existsSync(join(root, 'dinov3/hubconf.py'))) {
    execFileSync('git', ['submodule', 'update', '--init', '--', 'dinov3'], options);
  }
  await mkdir(runtime, { recursive: true });
  if (!existsSync(python)) createEnvironment();
  const pip = ['-m', 'pip', '--disable-pip-version-check', 'install', '--only-binary=:all:'];
  const cpu = process.platform === 'darwin' ? [] : ['--index-url', 'https://download.pytorch.org/whl/cpu'];
  execFileSync(python, [...pip, 'torch==2.14.1', ...cpu], options);
  execFileSync(python, [...pip, 'numpy==2.5.5', 'pillow==13.0.0', 'safetensors==0.8.0'], options);
  await download();
  execFileSync(python, ['-I', '-B', 'server/scripts/platform/dinov3/encoder.py', '--check'], options);
  console.log('DINOv3 已就绪。启动平台后，从首页进入「画面识别」。');
}

setup().catch(error => {
  console.error('DINOv3 安装失败', error.message);
  process.exitCode = 1;
});
