import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import config from '../../../config/dinov3.json' with { type: 'json' };

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const runtime = join(root, '.bin/dinov3');
export const python = join(runtime, 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const script = fileURLToPath(new URL('./encoder.py', import.meta.url));

export class InvalidImage extends Error {}

export type Region = { x: number; y: number; width: number; height: number };

export interface Encoder {
  readonly installed: boolean;
  readonly running: boolean;
  start(): Promise<void>;
  prepare(image: string): Promise<Buffer>;
  feature(image: string, region?: Region): Promise<number[]>;
  stop(): Promise<void>;
}

/** 单进程、单请求。启动时校验权重并预热，关闭输入管道即可回收进程。 */
export class PythonEncoder implements Encoder {
  private child?: ChildProcessWithoutNullStreams;
  private lines?: AsyncIterator<string>;
  private closed?: Promise<void>;

  get installed() {
    return existsSync(python) && existsSync(join(root, 'models/dinov3', config.file)) && existsSync(join(root, 'dinov3/hubconf.py'));
  }

  get running() {
    return Boolean(this.child);
  }

  async start() {
    const child = spawn(python, ['-I', '-B', '-u', script], {
      cwd: runtime,
      windowsHide: true,
      // 间歇取帧时让计算线程尽早休眠，减少与游戏争用 CPU 的时间。
      env: { ...process.env, OMP_NUM_THREADS: '2', MKL_NUM_THREADS: '2', OMP_WAIT_POLICY: 'PASSIVE', KMP_BLOCKTIME: '1' },
    });
    this.child = child;
    this.lines = createInterface({ input: child.stdout, crlfDelay: Infinity })[Symbol.asyncIterator]();
    // 进程错误由管道关闭统一上报，不向页面传递文件路径、环境或 Python 回溯。
    child.on('error', () => child.stdin.destroy());
    child.stdin.on('error', () => child.kill());
    child.stderr.resume();
    this.closed = new Promise<void>(resolve => child.once('close', () => {
      this.child = undefined;
      resolve();
    }));
    if ((await this.reply()).ready !== true) throw new Error('DINOv3 预热失败');
  }

  private async reply(request?: { action: 'prepare' | 'feature'; image: string; region?: Region }) {
    const child = this.child;
    if (!child || !this.lines) throw new Error('DINOv3 进程已退出');
    const timer = setTimeout(() => child.kill(), request ? 30000 : 90000);
    try {
      if (request) child.stdin.write(JSON.stringify(request) + '\n');
      const line = await this.lines.next();
      if (line.done || line.value.length > 2 * 1024 * 1024) throw new Error('DINOv3 进程未正常响应');
      const data = JSON.parse(line.value);
      if (data.error === 'image') throw new InvalidImage('请使用有效的 JPG、PNG 或 WebP 静态截图。');
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  async prepare(image: string) {
    const data = await this.reply({ action: 'prepare', image });
    if (typeof data.image !== 'string' || !data.image.startsWith('/9j/')) throw new Error('截图处理失败');
    return Buffer.from(data.image, 'base64');
  }

  async feature(image: string, region?: Region) {
    const { feature } = await this.reply({ action: 'feature', image, region });
    if (!Array.isArray(feature) || feature.length !== 384 || !feature.every(Number.isFinite)) {
      throw new Error('画面特征无效');
    }
    return feature as number[];
  }

  async stop() {
    const child = this.child;
    if (!child) return;
    child.stdin.end();
    const timer = setTimeout(() => child.kill(), 5000);
    try { await this.closed; }
    finally { clearTimeout(timer); }
  }
}
