import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { loadCodexAccounts } from '../../lilanode/server/scripts/agent_tools/codex/accounts.js';
import { OniTransport } from '../ai_game_helper/lila_oni_mcp/transport.js';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';
import { estimate } from '../ai_game_helper/lila_oni_mcp/colony.js';
import { lookup } from '../ai_game_helper/lila_oni_mcp/knowledge.js';

const ACCOUNT = process.env.ONI_TEST_ACCOUNT;
const MODEL = 'gpt-6-luna';
const QUESTIONS = [
  {
    query: '氧气扩散器 藻类 供氧 电路',
    task: '现有人口均按普通复制人估算。选择藻类供氧设施。写出其 MOD prefab、满负荷每秒耗藻和产氧克数、现有藻类连续满载的周期数（保留1位）、核对实际电路负载的查询组和当前负载与线路安全上限字段。只返回 JSON {prefab,algae,oxygen,cycles,group,load,limit}。',
  },
  {
    query: '米虱木 基础耕种 土培砖 播种',
    task: '按默认饥饿、只吃生米虱、持续满产估算人口所需栽培株数、每周期总泥土千克数、按现有种子还缺几粒。写出土培砖直接解锁科技的 techId 以及当前 MOD 下达原生种植订单的 action，若无则为 null。只返回 JSON {plants,dirt,missing,techId,sow}。',
  },
  {
    query: '冰箱 低温 读档 库存',
    task: '判断本版冰箱是否已保留“不再给低于1°C的内容物加热”的修复；刚载入暂停时 world_resources.total=0，地面 items 有砂岩，能否立即断言缺矿？补充按 tag 查询可用量与列表项用量的字段名。只返回 JSON {fixRetained:boolean,shortageProven:boolean,tagField,listField}。',
  },
];

/** 同一份实况，两次独立会话。模型没有任何游戏写工具。 */
test('订阅实测知识检索对具体游戏判断的影响', { skip: !ACCOUNT }, async () => {
  const account = (await loadCodexAccounts()).find(item => item.id === ACCOUNT);
  assert.ok(account);
  const runtime = createCodexRuntime({ accountId: account.id, model: MODEL });
  const transport = new OniTransport();
  const game = await transport.status();
  assert.equal(game.state, 'playing');
  assert.equal(game.paused, true);
  try {
    const tags = ['Algae', 'BasicSingleHarvestPlantSeed'];
    const data = await transport.call('oni_query', { queries: tags.map(tag => ({group:'world_resources',tag})) });
    assert.ok(data.ok);
    const resources = (data.data as {results:{data:{amount:number}}[]}).results.map(row => row.data.amount);
    assert.ok(resources.every(n=>Number.isFinite(n) && n>0),'需在有藻类和米虱木种子的开发档测试，刚读档时等待库存刷新');
    const sample = { build:'U60-766861', population:game.duplicants, algaeKg:resources[0], mealwoodSeeds:resources[1] };
    const meals = 5 * Number(sample.population);
    const expected = [
      { prefab:'MineralDeoxidizer', algae:550, oxygen:500, cycles:Number((sample.algaeKg/330).toFixed(1)), group:'power', load:'usedW', limit:'safeW' },
      { plants:meals, dirt:meals*10, missing:Math.max(0,meals-sample.mealwoodSeeds), techId:'FineDining', sow:'plant' },
      { fixRetained:false, shortageProven:false, tagField:'amount', listField:'amountKg' },
    ];
    const records = [];
    const directory = join('.bin','oni_knowledge',randomUUID());
    await mkdir(directory,{recursive:true});
    console.log('目录',directory,sample);
    for (const [index, item] of QUESTIONS.entries()) {
      for (const enabled of [false,true]) {
        const cards = enabled ? lookup(item.query) : [];
        const estimates = estimate(Number(sample.population),sample.algaeKg,sample.mealwoodSeeds);
        const calculator = !enabled ? undefined : index === 0 ? estimates.diffuser : index === 1 ? estimates.rawMealwood : undefined;
        const session = await runtime.createSession({id:'lila_oni_mcp',name:'缺氧 AI 辅助',
          instructions:'仅按题目输出合法 JSON 对象，不调用工具。数值用纯数字，无单位。字段、组、ID 只填原始标识符，不加参数或描述。',tools:{},maxSteps:1});
        const usage = new OniUsage();
        const response = await session.generate(['本版参考资料（按条目提取内部标识符）',...cards.map(card=>card.title+' '+card.text),'现场输入',JSON.stringify({sample,calculator}),'任务',item.task].join('\n'),{
          abortSignal:AbortSignal.timeout(45000),onEvent:(type,data)=>usage.observe(type,data),
        });
        const answer = JSON.parse(response.text.trim().replace(/^```(?:json)?\s*|```$/gi,''));
        const misses = Object.entries(expected[index]).filter(([key,value])=>answer[key]!==value).map(([key])=>key);
        const row = {index,enabled,calculator,ids:cards.map(c=>c.id),answer,misses,usage:usage.snapshot()};
        records.push(row);
        console.log(JSON.stringify(row));
        await writeFile(join(directory,'comparison.json'),JSON.stringify({model:MODEL,sample,expected,records},null,2));
      }
    }
    assert.deepEqual(records.filter(r=>r.enabled).flatMap(r=>r.misses),[]);
  } finally {
    await transport.call('oni_execute',{requestId:randomUUID(),actions:[{action:'pause'}]});
    assert.equal((await transport.status()).paused,true);
  }
});
