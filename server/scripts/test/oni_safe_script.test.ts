import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runSafeScript, verifyScript } from '../ai_game_helper/lila_oni_mcp/safe_script.js';

test('执行纯计算并允许通过至少两个输入样例核验', async () => {
  const source = 'function solve(input: any) { return Math.max(0, input.oxygen - input.demand); }';
  assert.equal(await runSafeScript(source, { oxygen: 9, demand: 4 }), 5);
  await verifyScript(source, [
    { input: { oxygen: 9, demand: 4 }, expected: 5 },
    { input: { oxygen: 2, demand: 7 }, expected: 0 },
  ]);
});

test('拒绝宿主访问、任意调用、循环耗尽和不足两个核验样例', async () => {
  await assert.rejects(runSafeScript('function solve(input) { return process.env; }', {}));
  await assert.rejects(runSafeScript('function solve(input) { return input.constructor; }', {}));
  await assert.rejects(runSafeScript('function solve(input) { while (true) {} return 0; }', {}));
  await assert.rejects(verifyScript('function solve(input) { return input; }', [{ input: 1, expected: 1 }]));
});

test('静态拒绝不可达分支中的越权语法并阻止隐式对象数值转换', async () => {
  await assert.rejects(runSafeScript('function solve(input) { if (false) { return process.env; } return 1; }', {}));
  await assert.rejects(runSafeScript('function solve(input) { return Math["constructor"](1); }', {}));
  await assert.rejects(runSafeScript('function solve(input) { return input + 1; }', { value: 2 }));
  await assert.rejects(runSafeScript('function solve(input) { return Math.constructor(1); }', {}));
});

test('执行条件分支及有限局部循环', async () => {
  assert.equal(
    await runSafeScript(
      'function solve(input) { let total = 0; for (let i = 0; i < input.count; i++) { total = total + i; } if (total > 3) return total; return 0; }',
      { count: 4 },
    ),
    6,
  );
});

test('脚本限制重复引用展开、隐式转换和非有限结果', async () => {
  for (const body of [
    'let x = 1; for(let i=0;i<60;i++){x=[x,x];} return x;',
    'return Math.max(input);',
    'return 1/0;',
    'return input[[1]];',
    'if(false) return input["constructor"]; return 1;',
  ])
    await assert.rejects(runSafeScript('function solve(input){' + body + '}', [1]));
});
