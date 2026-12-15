import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { atlasWarning, readManifest, spriteUrl } from '../../resources/scripts/common/oni_helper/oni_atlas.js';
import { indexSheet, category } from '../../resources/scripts/common/oni_helper/oni_blueprint_map.js';
import { exampleSheet } from '../ai_game_helper/lila_oni_mcp/blueprint_chat.js';

const atlas = readManifest(JSON.parse(readFileSync('server/resources/config/oni_atlas.json','utf8')));
const root='server/resources/image/oni';
test('内置图集引用与所有 PNG 一一匹配，连接图按位选择', () => {
  const seen = new Set<string>();
  for(const id of Object.keys(atlas.buildings)) {
    const building = atlas.buildings[id];
    if (building.tiles) assert.equal(building.tiles.length,16,id);
    for(const mask of [undefined,...(building.tiles??[]).keys()]) {
      if (!building.image && mask===undefined) continue;
      const url = spriteUrl(atlas,id,mask);
      const file=id+(mask===undefined?'':'/'+mask)+'.png';
      assert.equal(url,atlas.baseUrl+file+'?v='+atlas.revision);
      const data=readFileSync(join(root,file));
      assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      assert.ok(data.readUInt32BE(16)>0 && data.readUInt32BE(20)>0);
      seen.add(file);
    }
  }
  assert.ok(seen.size>0);
  const files=readdirSync(root,{recursive:true,withFileTypes:true}).filter(f=>f.name.endsWith('.png'))
    .map(f=>relative(root,join(f.parentPath,f.name)).replaceAll('\\','/'));
  assert.deepEqual(seen,new Set(files));
  assert.equal(spriteUrl(atlas,'../escape',0),null);
  assert.equal(spriteUrl(atlas,'constructor',0),null);
});
test('版本正常、未知、变更以及配置无效', () => {
  assert.equal(atlasWarning(atlas,atlas.gameBuild),'');
  assert.match(atlasWarning(atlas,null),/未能确认/);
  const mismatch=atlasWarning(atlas,'U99-999999');
  assert.ok(mismatch.includes(atlas.gameBuild) && mismatch.includes('U99-999999'));
  assert.throws(()=>readManifest({...atlas,baseUrl:'https://invalid.example/'}));
  assert.match(atlasWarning(undefined,'U99-999999'),/不可用/);
});
test('电解样例的实际占地、格内叠层和独立管网',async()=>{
  const bp=await exampleSheet(), index=indexSheet(bp);
  for(const item of bp.items) if(item.kind!=='matter') assert.ok(atlas.buildings[item.prefab],item.prefab);
  for(const x of [8,9,10]) assert.ok(index.at(x,7).some((e:{row:{prefab?:string}})=>e.row.prefab==='GasFilter'));
  assert.ok(index.at(9,7).some((e:{layer:string})=>e.layer==='gas'));
  for(const [layer,expected] of Object.entries({GasConduit:'gas',LiquidConduit:'liquid',SolidConduit:'solid',
    LogicWire:'logic',Wire:'power',TravelTube:'tube'}))
    assert.equal(category({kind:layer.includes('Wire')?'wire':'pipe',layer}),expected);
});
