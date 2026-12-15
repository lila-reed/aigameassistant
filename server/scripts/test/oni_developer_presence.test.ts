import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DEVELOPER_PRESENCE_TTL_MS, DeveloperPresence } from '../ai_game_helper/lila_oni_mcp/developer_presence.js';
import { DeveloperCli } from '../ai_game_helper/lila_oni_mcp/developer_cli.js';

test('开发者在线状态只认存活进程、匹配档位和十秒内心跳，并清理失效文件', () => {
  const root = mkdtempSync(join(tmpdir(), 'oni-developer-presence-'));
  try {
    let now = 1_000_000;
    const presence = new DeveloperPresence(root, () => now);
    assert.equal(presence.online('save', 'session'), false);
    const lease = presence.start('save', 'session');
    assert.equal(presence.online('save', 'session'), true);
    assert.equal(presence.online('other-save', 'session'), false);
    assert.equal(presence.online('save', 'other-session'), false);
    now += DEVELOPER_PRESENCE_TTL_MS + 1;
    assert.equal(presence.online('save', 'session'), false);
    lease.refresh();
    assert.equal(presence.online('save', 'session'), true);
    lease.close();
    assert.equal(presence.online('save', 'session'), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('已退出进程的在线租约会被清理', () => {
  const root = mkdtempSync(join(tmpdir(), 'oni-developer-presence-dead-'));
  try {
    const presence = new DeveloperPresence(root);
    const deadPid = 2_147_483_647;
    writeFileSync(join(root, 'presence-dead0000-0000-4000-8000-000000000000.json'), JSON.stringify({
      id: 'dead0000-0000-4000-8000-000000000000', pid: deadPid, saveId: 'save', session: 'session', heartbeat: Date.now(),
    }));
    assert.equal(presence.online('save', 'session'), false);
    assert.deepEqual(readdirSync(root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('非 assist/training 模式只禁派发，不影响群聊', async () => {
  let sends = 0;
  const cli = new DeveloperCli({ async call(name,args) {
    if (name === 'oni_messages') return { ok: true, data: { saveId: 'save', session: 'session', mode: 'standby', messages: [] } };
    sends++;
    return {ok:true,data:{saveId:'save',session:'session',mode:'standby',messages:[{...args,utc:'now',source:'external'}]}};
  } });
  await assert.rejects(cli.send({ text:'test',channel:'dispatch',session:'session',taskId:'01234567-89ab-4def-b123-0123456789ab' }), /assist 或 training/);
  assert.equal(sends, 0);
  await cli.send({text:'test',channel:'group',session:'session'});
  assert.equal(sends,1);
});
