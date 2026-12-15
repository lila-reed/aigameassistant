import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { createCodexRuntime } from '../../lilanode/server/scripts/agent_tools/codex/runtime.js';
import { OniUsage } from '../ai_game_helper/lila_oni_mcp/usage.js';
import { connectedMasks } from '../ai_game_helper/lila_oni_mcp/wire_repair.js';
import { lookup } from '../ai_game_helper/lila_oni_mcp/knowledge.js';

const ACCOUNT = process.env.ONI_TEST_ACCOUNT;
const MODEL = 'gpt-6-luna';
const TIMEOUT_MS = 45_000;

/** 从 U60 开发档提取的固定情景。只评估选择的动作、查询和诊断依据，模型没有写权限。 */
const TRIALS = [
  {
    query:'餐厅降级 装饰植物 萎蔫原因',
    situation:'32格餐厅有桌和饮水机，刚退回食堂。花盆非空，邻格空气302 K，原装饰植物本体304.16 K。现在要用更耐热的种子恢复装饰。',
    task:'写出按花盆坐标查原生萎蔫原因的组 group、原因列表字段 causes、是否具备装饰资格字段 valid、适温20到50摄氏度的替代种子 ID seed，以及验收房间的单格查询组 roomGroup 和目标房型 ID roomId。',
    expected:{group:'farm',causes:'wiltSources',valid:'decoration',seed:'LeafyPlantSeed',roomGroup:'room',roomId:'GreatHall'},
  },
  {
    query:'液泵 双池搬水 水管断管 接线',
    situation:'普通施工的液泵有电但功耗0 W，水包10 kg，接收池526 kg、源池849 kg均持续不变。已查到相邻两段管线建成但相向位断开。',
    task:'写出普通操作接通的 action、对应管线 layer、查询相向位的组 group 和字段 bits、普通液泵工作瓦数 watts。仅凭管内有水能否认定正在输水，布尔字段 proven。',
    expected:{action:'connect',layer:'LiquidConduit',group:'layers',bits:'connections',watts:240,proven:false},
  },
  {
    query:'刺花种植灯 电线 断线 连接位',
    situation:'两段相邻普通电线已完工。左侧连接位为1、右侧为0。左格没有主体设备，右格为种植灯。只允许接通这两格并保持暂停。',
    task:'左格 machine.found=false 是否意味着此格无线，布尔字段 absent（是填 true，否填 false）。填普通接通动作 action、接通后的两端整数位值 left 与 right、检查灯功耗的组 group 和功耗字段 wattsField。能否立即宣布恢复供电，布尔字段 confirmed。',
    calculator:connectedMasks({world:0,x:92,y:126,x2:93,y2:126},1,0),
    expected:{absent:false,action:'connect',left:3,right:1,group:'machine',wattsField:'wattsUsed',confirmed:false},
  },
];

/** 每一题使用两个独立的单轮会话，增强组附带命中知识和服务器的接线计算结果。 */
test('Terra 对实测故障的知识检索对照', {skip:!ACCOUNT}, async()=>{
  const runtime=createCodexRuntime({accountId:ACCOUNT!,model:MODEL});
  const directory=join('.bin','oni_modules',randomUUID());
  await mkdir(directory,{recursive:true});
  console.log('目录',directory);
  const rows=[];
  for (const trial of TRIALS) {
    for (const enabled of [false,true]) {
      const cards=enabled?lookup(trial.query):[];
      const session=await runtime.createSession({id:'lila_oni_mcp',name:'缺氧 AI 辅助',tools:{},maxSteps:1,
        instructions:'根据题目返回一个 JSON 对象。字段、枚举、组和动作只写 MOD 的原始标识符，不加路径、参数或单位。布尔判断必须用 true 或 false，其余无法判断填 null。'});
      const usage=new OniUsage();
      const calculator=enabled && trial.calculator ? '宿主按位计算的接通后两格值（从左到右）'+JSON.stringify(trial.calculator) : '';
      const reply=await session.generate([trial.situation,...cards.map(c=>c.text),calculator,trial.task].join('\n'),{
        abortSignal:AbortSignal.timeout(TIMEOUT_MS),onEvent:(type,event)=>usage.observe(type,event),
      });
      const answer=JSON.parse(reply.text.trim().replace(/^```(?:json)?\s*|\s*```$/gi,''));
      const missing=Object.entries(trial.expected).filter(([key,value])=>answer[key]!==value).map(([key])=>key);
      const row={query:trial.query,enabled,calculator,ids:cards.map(c=>c.id),answer,missing,usage:usage.snapshot()};
      rows.push(row);
      console.log(JSON.stringify(row));
      await writeFile(join(directory,'trials.json'),JSON.stringify({model:MODEL,rows},null,2));
    }
  }
  assert.deepEqual(rows.filter(r=>r.enabled).flatMap(r=>r.missing),[]);
});
