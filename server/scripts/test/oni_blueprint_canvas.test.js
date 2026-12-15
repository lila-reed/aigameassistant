import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blueprintCanvas } from '../../resources/scripts/browser/oni_helper/oni_blueprint_canvas.js';
import { parseBlueprint } from '../../resources/scripts/common/oni_helper/oni_blueprint.js';
import { indexSheet } from '../../resources/scripts/common/oni_helper/oni_blueprint_map.js';
import { readManifest } from '../../resources/scripts/common/oni_helper/oni_atlas.js';
import { readFileSync } from 'node:fs';

/** Isolate the canvas command stream to check each layer without requiring a physical display. */
test('导入自定义文本，背景建筑、固体轨道及自动化信号共格独立绘制', t=>{
  const atlas = readManifest(JSON.parse(readFileSync('server/resources/config/oni_atlas.json','utf8')));
  const rows = [['wall','Backwall','ExteriorWall'],['wire','LogicWire','LogicWire'],['pipe','SolidConduit','SolidConduit']];
  const sheet = parseBlueprint(JSON.stringify({
    format:'oni.blueprint.v1',size:[2,1],notes:{title:'叠层',function:'',construction:'',startup:'',remarks:''},markers:[],
    items:rows.flatMap(([kind,layer,prefab])=>[0,1].map(x=>({
      kind,layer,prefab,x,y:0,materials:['Iron'],orientation:'Neutral',footprint:[[0,0]],
      ...(kind==='wall'?{}:{connections:x===0?2:1}),
    }))),
  }));
  const index=indexSheet(sheet);
  assert.deepEqual(index.at(0,0).map(e=>e.layer),['wall','logic','solid']);
  const commands=[];
  const graphics=new Proxy({},{
    get(target,key){return target[key]??((...args)=>commands.push([key,...args]));},
  });
  let paint;
  const globals={
    devicePixelRatio:1, requestAnimationFrame(fn){paint=fn;return 1;},
    ResizeObserver:class { observe(){} },
    Image:class { width=100; height=100; naturalWidth=100; },
  };
  for(const [key,value] of Object.entries(globals)) {
    const original=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>original?Object.defineProperty(globalThis,key,original):delete globalThis[key]);
  }
  const map={clientWidth:400,clientHeight:240,getContext:()=>graphics,setPointerCapture(){}};
  const enabled=new Set(['wall','solid','logic']);
  let selected;
  const view=blueprintCanvas(id=>id==='bp-canvas'?map:{},(x,y)=>{selected=[x,y];});
  view.show({sheet,index,enabled,atlas});
  paint();
  const draws=commands.filter(([op])=>op==='drawImage');
  assert.equal(draws.length,2);
  assert.match(draws[0][1].src,/^\/image\/oni\/ExteriorWall\.png\?v=/);
  const segments=()=>commands.filter(([op])=>op==='lineTo').length;
  const both=segments();
  assert.ok(both>0);
  for(const layer of ['solid','logic']) {
    commands.length=0;
    enabled.delete(layer);
    view.repaint();paint();
    assert.equal(segments(),layer==='solid'?both/2:0);
  }
  // With no explicit connections, adjacency alone must not add a segment.
  for(const item of sheet.items) if(item.kind!=='wall') item.connections=0;
  enabled.add('solid');
  view.repaint();paint();
  assert.equal(segments(),0);
  const click={button:0,clientX:125,clientY:120,offsetX:125,offsetY:120};
  map.onpointerdown(click);map.onpointerup(click);
  assert.deepEqual(selected,[0,0]);
});
