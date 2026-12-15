import assert from 'node:assert/strict';
import { test } from 'node:test';
import { playerWording } from '../ai_game_helper/lila_oni_mcp/agent.js';
import config from '../../config/agents/game_helper/lila_oni_mcp.json' with { type: 'json' };

test('训练提示涵盖只读边界、讲解节奏和按授权执行', () => {
  const prompt = config.training;
  assert.match(prompt, /只读训练/);
  assert.match(prompt, /不得因此操作游戏/);
  assert.match(prompt, /严格按本轮授权/);
  assert.match(prompt, /玩家要求先讲解或等待时暂停/);
  assert.match(prompt, /理论题先用自己的话复述原理/);
  assert.match(prompt, /不自行宣布通过/);
});

test('普通、训练、开局与课后说明不再要求主动提交知识', () => {
  const prompt = config.instructions.join('\n');
  assert.match(prompt,/协作助手/);
  assert.match(prompt,/未经玩家主动要求不提交知识/);
  assert.match(prompt,/认真理解.*草稿.*玩家最终确认.*修正意见.*再次确认/);
  assert.match(config.training,/可复用的文档/);
  assert.match(config.reflection,/oni_document_draft.*玩家.*最终确认/);
  assert.match(config.beforeReflection,/禁止送审/);
  assert.match(config.reflection,/适用前提、因果机制.*反例/);
  assert.match(config.reflection,/等待玩家私聊回复/);
  assert.match(config.reflection,/答复后重新检验/);
  assert.doesNotMatch(JSON.stringify(config),/必须[^。]*oni_report|可主动提交|可直接送审/);
});

test('昵称按任务隔离，保留协议、特殊字符与原始文案', () => {
  const one = playerWording('小白$&');
  const two = playerWording('阿青');
  assert.equal(one.render('玩家 player-ai'), '"小白$&" player-ai');
  assert.ok(two.render(config.training).includes('阿青'));
  assert.ok(one.render(config.dispatchHelp).includes('小白$&'));
  assert.ok(!two.identity.includes('小白'));
  assert.equal(playerWording(' ').render('玩家'), '玩家');
  assert.match(config.training, /玩家/);
});
