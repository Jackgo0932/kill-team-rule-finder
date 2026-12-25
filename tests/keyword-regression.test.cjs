// Cross-page keyword regression checks. Run: node tests/keyword-regression.test.cjs
// Lightweight contract tests, not a replacement for actual browser E2E testing.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
let count=0;
function check(name,fn){fn();console.log('PASS',name);count++;}
function functionSource(name){
 const start=code.indexOf('function '+name+'(');
 assert(start>=0,'Missing function '+name);
 const brace=code.indexOf('{',start);
 let depth=0,quote=null,escape=false,template=false;
 // Locate next top-level function declaration instead of parsing JS braces in templates.
 const next=code.slice(start+9).search(/\nfunction [A-Za-z_$][\w$]*\(/);
 return next<0?code.slice(start):code.slice(start,start+9+next);
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KW={piercing:{name:'穿刺',en:'Piercing',text:'穿刺規則'},poison:{name:'毒素',en:'Poison',text:'毒素規則'}};
const ctx={KW,window:{KT_WEAPON_PROFILES:{}},esc,document:{createElement:()=>({className:'',innerHTML:'',remove(){this.removed=true}})},console};
vm.createContext(ctx);
for(const name of ['localizeBattleEquipmentKeywords','toggleBattleEquipmentKeyword','toggleDictionaryWeaponRule','toggleFlowKeyword','toggleReferenceKeyword'])
 vm.runInContext(functionSource(name),ctx);
function fakeButton(id,section,container){
 const b={dataset:{keywordId:id},attributes:{'aria-expanded':'false'},classList:{add(){},remove(){}},
 getAttribute(k){return this.attributes[k]},setAttribute(k,v){this.attributes[k]=v},
 closest(q){if(q.includes('battle-equipment-entry'))return container;if(q.includes('grenade-section-text'))return section;return null}};
 return b;
}
check('battle equipment converts dictionary keyword handler',()=>{
 const html='<button class="term-link" onclick="openRule(\'dictionary:piercing\')">穿刺</button>';
 const result=ctx.localizeBattleEquipmentKeywords(html);
 assert.match(result,/onclick="toggleBattleEquipmentKeyword\(this\)"/);
 assert.match(result,/data-keyword-id="piercing"/);
 assert.doesNotMatch(result,/onclick="openRule/);
});
check('unknown keyword does not become broken local handler',()=>{
 const html='<button onclick="openRule(\'dictionary:unknown\')">?</button>';
 assert.equal(ctx.localizeBattleEquipmentKeywords(html),html);
});
check('battle equipment explanation stays in grenade section',()=>{
 const section={children:[],append(p){this.children.push(p)}};
 const container={querySelector(){return null},querySelectorAll(){return [button]}};
 const button=fakeButton('piercing',section,container);
 ctx.toggleBattleEquipmentKeyword(button);
 assert.equal(section.children.length,1);
 assert.match(section.children[0].innerHTML,/穿刺/);
 assert.equal(button.getAttribute('aria-expanded'),'true');
});
check('battle equipment explanation closes on second click',()=>{
 const section={children:[],append(p){this.children.push(p)}};
 let panel=null;
 const container={querySelector(){return panel},querySelectorAll(){return [button]}};
 const button=fakeButton('piercing',section,container);
 ctx.toggleBattleEquipmentKeyword(button);
 panel=section.children[0];
 ctx.toggleBattleEquipmentKeyword(button);
 assert.equal(panel.removed,true);
 assert.equal(button.getAttribute('aria-expanded'),'false');
});
check('battle equipment click does not call full render',()=>{
 assert.doesNotMatch(functionSource('toggleBattleEquipmentKeyword'),/\brender\s*\(/);
 assert.doesNotMatch(functionSource('toggleBattleEquipmentKeyword'),/\bopenRule\s*\(/);
});
check('dictionary weapon chips use local handlers',()=>{
 assert.match(functionSource('chip'),/toggleDictionaryWeaponRule\(this\)/);
 assert.doesNotMatch(functionSource('toggleDictionaryWeaponRule'),/\brender\s*\(/);
});
check('dictionary weapon rule scope stays inside weapon',()=>{
 assert.match(functionSource('toggleDictionaryWeaponRule'),/closest\("\.weapon,/);
 assert.match(functionSource('toggleDictionaryWeaponRule'),/weapon\.append\(panel\)/);
});
check('reference keywords use local handlers',()=>{
 assert.match(functionSource('markedProse'),/toggleReferenceKeyword\(this\)/);
 assert.doesNotMatch(functionSource('toggleReferenceKeyword'),/\brender\s*\(/);
});
check('reference weapon profile supports nested rule explanation',()=>{
 const s=functionSource('toggleReferenceKeyword');
 assert.match(s,/reference-local-profile/);
 assert.match(s,/reference-local-rule-explanation/);
});
check('flow term and core rule links use local handlers',()=>{
 assert.match(functionSource('flowTerm'),/toggleFlowKeyword\(this\)/);
 assert.match(functionSource('flowRule'),/toggleFlowKeyword\(this\)/);
});
check('flow keyword explanation is placed after its paragraph',()=>{
 const s=functionSource('toggleFlowKeyword');
 assert.match(s,/target\.insertAdjacentElement\("afterend",panel\)/);
 assert.doesNotMatch(s,/\brender\s*\(/);
});
check('flow label spacing remains defined',()=>{
 const css=fs.readFileSync(path.join(__dirname,'..','styles.css'),'utf8');
 assert.match(css,/\.flow-step-explain[\s\S]*?\.term-source|\.flow-inline[\s\S]*?\.term-source/);
});
check('dictionary equipment is read-only',()=>{
 const section=code.slice(code.indexOf('function items(){'),code.indexOf('function ',code.indexOf('function items(){')+10));
 assert.doesNotMatch(section,/equipmentSelectButton\(/);
 assert.doesNotMatch(section,/equipmentSelectionBlock\(/);
 assert.match(section,/sharedEquipmentDescription\(/);
});
check('match equipment uses confirmed battle roster selections',()=>{
 const source=functionSource('matchEquipmentSide');
 assert.match(source,/battleRoster\?\.equipment\?\.\[side\]/);
 assert.doesNotMatch(source,/equipmentBucket\(/);
});
check('explosive grenade range is an interactive chip',()=>{
 assert.match(functionSource('explosiveGrenadeCards'),/data-keyword-id="range"/);
 assert.match(functionSource('toggleDictionaryWeaponRule'),/id==="range"/);
});
check('confirmed match equipment opens local details instead of navigating',()=>{
 const fn=functionSource('openMatchEquipment');
 assert.match(fn,/sharedEquipmentDescription\(/);
 assert.match(fn,/insertAdjacentElement\("afterend",panel\)/);
 assert.doesNotMatch(fn,/S\.view=|\brender\(/);
});
check('legacy equipment selection code is removed',()=>{
 for(const name of ['equipmentBucket','toggleEquipment','equipmentSelectButton','equipmentSummary',
   'removeEquipment','equipmentOptionPicker','setSingleEquipmentOption','equipmentSelectionBlock']){
  assert.doesNotMatch(code,new RegExp('function\\s+'+name+'\\s*\\('));
 }
 assert.doesNotMatch(code,/ktEquipmentSelections|ktEquipmentOptionSelections/);
});
check('match equipment configuration and totals remain available',()=>{
 assert.match(code,/const EQUIPMENT_SELECTION_CONFIG=/);
 assert.match(code,/function equipmentOptionTotal\(/);
 assert.match(code,/function equipmentNameByKey\(/);
 assert.match(code,/function matchEquipmentSide\(/);
});
check('global search scans all teams independently of selected team',()=>{
 const fn=functionSource('globalRuleItems');
 assert.match(fn,/Object\.keys\(TEAMS\)/);
 assert.match(fn,/finally\{S\.team=original\}/);
 assert.match(functionSource('renderGlobalRules'),/globalRuleItems\(\)/);
});
check('team picker is only visible on team rules view',()=>{
 assert.match(functionSource('render'),/S\.view!=="team"/);
 assert.match(functionSource('openGlobalRule'),/S\.view="team"/);
});
check('global search handles array, object, and missing descriptions',()=>{
 vm.runInContext(functionSource('ruleSearchSnippet'),ctx);
 assert.equal(ctx.ruleSearchSnippet(['A','B']),'A · B');
 assert.equal(ctx.ruleSearchSnippet({zh:'擊殺行動',title:'Kill Op'}),'擊殺行動 · Kill Op');
 assert.equal(ctx.ruleSearchSnippet(undefined),'');
});
check('global results reuse original two-column rule cards',()=>{
 const fn=functionSource('renderGlobalRules');
 assert.match(fn,/x\.html\.replace\(/);
 assert.match(fn,/class="grid"/);
 assert.match(fn,/data-global-team/);
 assert.doesNotMatch(fn,/global-rule-result"/);
});
check('global results paginate without removing original card interactions',()=>{
 assert.match(functionSource('renderGlobalRules'),/globalResultLimit\|\|20/);
 assert.match(functionSource('loadMoreGlobalRules'),/\+20/);
 assert.match(code,/globalCard\.dataset\.globalTeam/);
});
check('Angels of Death chapter tactics selection uses review step 4',()=>{
 const fn=functionSource('chooseChapterTactic');
 assert.match(fn,/battleDraft\.step!==4/);
 assert.match(fn,/battleChapterDraft\[side\]\[slot\]=value/);
 assert.match(functionSource('renderBattleSetup'),/chapterTacticsPicker\("my"\)/);
});
check('Goremongers appear in ordinary team selector',()=>{
 const html=require('fs').readFileSync(require('path').join(__dirname,'../index.html'),'utf8');
 assert.ok(html.includes('<option value="gm">灑血狂</option>'));
});
check('Goremongers roster and Tac Ops archetypes are configured',()=>{
 assert.ok(code.includes('"gm":{fixed:{"blood-herald":1},slots:7'));
 assert.ok(code.includes('"gm":["recon","seek"]'));
});
check('Goremongers operatives have offline local portraits',()=>{
 const fs=require('fs'),path=require('path');
 const data=fs.readFileSync(path.join(__dirname,'../data/goremongers.js'),'utf8');
 for(const id of ['blood-herald','aspirant','bloodtaker','impaler','inciter','skullclaimer','stalker']){
  const rel='assets/goremongers/'+id+'.webp';
  assert.ok(data.includes('"image": "'+rel+'"'),id);
  assert.ok(fs.statSync(path.join(__dirname,'..',rel)).size>1000,id);
 }
});
check('Goremongers UI is in Traditional Chinese',()=>{
 const fs=require('fs'),path=require('path');
 const data=fs.readFileSync(path.join(__dirname,'../data/goremongers.js'),'utf8');
 assert.ok(data.includes('灑血狂鮮血使者'));
 assert.ok(!data.includes('洒血狂'));
});
check('public info includes both strategic and firefight ploys',()=>{
 const fn=functionSource('trackerSidePanel');
 assert.ok(fn.includes('trackerPloyRows(side,"戰略計謀")'));
 assert.ok(fn.includes('trackerPloyRows(side,"交戰計謀")'));
});
check('public ploy effects expand locally and preserve choice options',()=>{
 const fn=functionSource('trackerPloyRows');
 assert.ok(fn.includes('markedProse(p[3]'));
 assert.ok(fn.includes('choiceOptionList(opts'));
 assert.ok(fn.includes('publicPloyDetail(this)'));
 const toggle=functionSource('publicPloyDetail');
 assert.ok(!toggle.includes('render('));
 assert.ok(toggle.includes('panel.hidden=!opening'));
});
check('firefight ploys use separate per-side tracking and toggle buttons',()=>{
 const fn=functionSource('toggleTrackerPloy');
 assert.match(fn,/usedFirefightPloys/);
 assert.match(fn,/usedPloys/);
 assert.match(functionSource('trackerPloyRows'),/toggleTrackerPloy/);
 assert.match(functionSource('trackerPloyRows'),/aria-pressed/);
});
check('next turning point clears both ploy types for both sides',()=>{
 const fn=functionSource('clearTurnMarks')+functionSource('nextTurningPoint');
 assert.match(fn,/usedFirefightPloys=\[\]/);
 assert.match(fn,/usedPloys=\[\]/);
 assert.match(fn,/\["my","enemy"\]/);
});
check('Celestian Benediction uses Traditional Chinese in both contexts',()=>{
 const fs=require('fs'),path=require('path');
 const ci=fs.readFileSync(path.join(__dirname,'../data/celestian_insidiants.js'),'utf8');
 assert.doesNotMatch(ci,/祷/);
 assert.equal((ci.match(/禱祝/g)||[]).length,2);
});
check('strategic gambits include team rules and operative abilities',()=>{
 const source=functionSource('teamStrategicGambits');
 assert.match(source,/team\?\.rules/);
 assert.match(source,/op\.abilities/);
 assert.match(source,/戰略計劃/);
});
check('strategic gambit panel shows effects and source',()=>{
 const source=functionSource('trackerStrategicGambitRows');
 assert.match(source,/publicPloyDetail/);
 assert.match(source,/markedProse\(g\.body/);
 assert.match(source,/g\.source/);
});
check('strategic gambit TP reset preserves battle-limited usage',()=>{
 const source=functionSource('clearTurnMarks')+functionSource('nextTurningPoint');
 assert.match(source,/usedStrategicGambits/);
 assert.match(source,/endsWith\(":battle"\)/);
});
check('public ploy and gambit keyword scopes stay local',()=>{
 const source=functionSource('markedProse');
 for(const prefix of ['public-ploy','public-ploy2','public-gambit']) assert.match(source,new RegExp(prefix));
 assert.match(functionSource('toggleReferenceKeyword'),/tracker-ploy-effect/);
});
check('public ploy keyword click does not re-render or collapse panel',()=>{
 const source=functionSource('toggleReferenceKeyword');
 assert.doesNotMatch(source,/\brender\s*\(/);
 assert.doesNotMatch(source,/\bopenRule\s*\(/);
 assert.doesNotMatch(source,/\bpublicPloyDetail\s*\(/);
});
check('strategic gambits filter operative and equipment sources by selected roster',()=>{
 const source=functionSource('teamStrategicGambits');
 assert.match(source,/selectedOps\.includes\(op\.id\)/);
 assert.match(source,/selectedEquipment\.includes\(`e:\$\{e\[0\]\}`\)/);
 assert.match(source,/team\?\.rules/);
});
check('public strategic gambits and usage toggles share the same side-aware filtering',()=>{
 assert.match(functionSource('trackerStrategicGambitRows'),/teamStrategicGambits\(trackerTeam\(side\),side\)/);
 assert.match(functionSource('toggleStrategicGambit'),/teamStrategicGambits\(trackerTeam\(side\),side\)/);
});
check('strategic gambit filtering works on real roster values',()=>{
 const f=functionSource('teamStrategicGambits');
 const mock={battleRoster:{my:['a'],equipment:{my:['e:flag']}},console};
 vm.createContext(mock);vm.runInContext(f,mock);
 const team={rules:[['r','Team','戰略計劃 team']],operatives:[{id:'a',name:'A',abilities:[['A','戰略計劃 A']]},{id:'b',name:'B',abilities:[['B','戰略計劃 B']]}],equipment:[['flag','Flag','戰略計劃 Flag'],['other','Other','戰略計劃 Other']]};
 const rows=mock.teamStrategicGambits(team,'my');
 assert.deepEqual(Array.from(rows,r=>r.name),['Team','A','Flag']);
});
check('Hearthkyn Salvagers team is registered in browse and roster',()=>{
 const index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 assert.match(index,/value="hs">爐心打撈者/);
 assert.match(index,/data\/hearthkyn_salvagers\.js/);
 assert.match(code,/hs: window\.KT_HEARTHKYN_SALVAGERS/);
 assert.match(code,/"hs":\{fixed:\{theyn:1\},slots:9/);
});
check('Hearthkyn English-source updates and full rule sections are present',()=>{
 const source=fs.readFileSync(path.join(__dirname,'..','data/hearthkyn_salvagers.js'),'utf8');
 const sandbox={window:{}};vm.runInNewContext(source,sandbox);
 const t=sandbox.window.KT_HEARTHKYN_SALVAGERS;
 assert.equal(t.ploys.length,8);assert.equal(t.equipment.length,4);
 assert.equal(t.operatives.length,11);
 const gunner=t.operatives.filter(x=>x.id==='gunner');assert.equal(gunner.length,1);assert.equal(gunner[0].weapons.length,8);assert.equal(t.operatives.find(x=>x.id==='jump-pack-warrior').stats.includes('8"'),true);
 assert.match(t.operatives.find(x=>x.id==='theyn').abilities[1][1],/普通傷害/);
 assert.match(t.operatives.find(x=>x.id==='kinlynk').abilities[0][1],/殺戮區內另一名/);
 assert.match(t.operatives.find(x=>x.id==='kognitaar').abilities[0][1],/平衡/);
 assert.match(t.operatives.find(x=>x.id==='lugger').abilities[0][1],/額外選擇一項裝備/);
 for(const op of t.operatives)assert.ok(fs.existsSync(path.join(__dirname,'..',op.image)));
});
check('extra equipment operatives unlock a fifth option, limited for the Spectre Guide',()=>{
 const box={};vm.createContext(box);
 vm.runInContext(code.match(/const EXTRA_EQUIPMENT=\{[\s\S]*?\n\};/)[0]
  +';var T,battleDraft,battleEquipmentDraft;function rosterTeam(){return T}function battleEquipmentConfig(){return null}function battleEquipmentEntries(){return battleEquipmentDraft.my.map(key=>({key}))}'
  +['extraEquipment','battleEquipmentLimit','battleEquipmentError'].map(n=>functionSource(n)).join('\n'),box);
 const limit=(team,...ops)=>{Object.assign(box,{t:team,o:ops});return vm.runInContext('T=t;battleDraft={my:Array.from(o),enemy:[],enemySkipped:true};battleEquipmentLimit("my")',box)};
 for(const [team,id] of [['hs','lugger'],['dw','watch-sergeant'],['spectre','guide']]){
  assert.equal(limit(team,id),5,team);assert.equal(limit(team,'other'),4,team);assert.equal(limit('pm',id),4,id);
 }
 const err=(team,id,list)=>{limit(team,id);box.l=list;return vm.runInContext('battleEquipmentDraft={my:Array.from(l)};battleEquipmentError()',box)};
 const four=['e:a','e:b','e:c','e:d'];
 assert.equal(err('spectre','guide',four),'');
 assert.notEqual(err('spectre','guide',[...four,'ue:mines']),'');
 for(const key of ['ammo-cache','razor-wire','light-barricades','heavy-barricade','ladders','portable-barricade'])assert.equal(err('spectre','guide',[...four,'ue:'+key]),'',key);
 assert.notEqual(err('spectre','other',[...four,'ue:ladders']),'');
 assert.equal(err('hs','lugger',[...four,'ue:mines']),'');
 // every key in the restricted list must exist in the universal equipment data
 const universal=fs.readFileSync(path.join(__dirname,'..','data/universal_equipment.js'),'utf8');
 for(const key of vm.runInContext('EXTRA_EQUIPMENT.spectre.only',box))assert.ok(universal.includes('"'+key.slice(3)+'"'),key);
});

check('Hearthkyn loadout picker persists selected weapon indices',()=>{
 assert.match(functionSource('confirmBattlePicker'),/hsConfiguredWeapons\(op,picker\.ranged,picker\.meleeHs\)/);
 assert.match(functionSource('battlePickerPreviewIndices'),/hsConfiguredWeapons\(op,picker\.ranged,picker\.meleeHs\)/);
 assert.match(functionSource('battleWeaponSelection'),/hsConfiguredWeapons/);
});
check('Hearthkyn chosen loadout appears in roster and summary',()=>{
 assert.match(functionSource('battlePickerPanel'),/hsPickerFields\(x.side,op,x\)/);
 assert.match(functionSource('battleSelectedList'),/hsWeaponSummary/);
 assert.match(functionSource('battleSetupSummarySide'),/hsWeaponSummary/);
});

check('Hearthkyn gunner single card supports three unique primary weapon choices',()=>{
 const src=fs.readFileSync(path.join(__dirname,'..','data/hearthkyn_salvagers.js'),'utf8');
 assert.match(src,/"id": "gunner"/);
 assert.doesNotMatch(src,/"id": "gunner-beamer"/);
 assert.match(code,/caps:\{gunner:3\}/);
 assert.match(functionSource('confirmBattlePicker'),/hsGunnerAvailable\(side,picker.gunnerHs,index\)/);
 assert.match(functionSource('battlePickerPreviewIndices'),/hsGunnerSelection\(op,picker.gunnerHs\)/);
 assert.match(functionSource('hsPickerFields'),/hsGunnerOptions\(op\)/);
});

check('Hearthkyn Lugger first Strategy phase CP award is roster-gated and once per match',()=>{
 const eligible=functionSource('hearthkynLuggerBonusEligible');
 assert.match(eligible,/battleRoster\[side\]\.includes\("lugger"\)/);
 const grant=functionSource('applyHearthkynLuggerCP');
 assert.match(grant,/m\.tp!==1/);
 assert.match(grant,/x\.hearthkynLuggerCPGranted/);
 assert.match(grant,/x\.cp\+=1/);
 assert.match(grant,/saveMatchTracker\(\)/);
});

check('Approved Ops 2026 cards and Kill Op table match the 2026 card pack',()=>{
 const sandbox={window:{}};vm.createContext(sandbox);
 for(const f of ['tac_ops','mission_ops','approved_ops'])
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..','data',f+'.js'),'utf8'),sandbox);
 const w=JSON.parse(JSON.stringify(sandbox.window));
 const byArchetype={};
 for(const x of w.KT_TAC_OPS){
  assert.equal(x.length,10,x[5]);
  for(const i of [6,7,8])assert.ok(x[i],x[5]+' field '+i);
  (byArchetype[x[0]]??=[]).push(x[5]);
 }
 assert.deepEqual(byArchetype,{
  recon:['Scout Ahead','Flare Signal','Scan Enemy Position'],
  security:['Seekers','Secure Perimeter','Ritual'],
  seek:['Targeted for Elimination','Blood Rites','Trophies'],
  infiltration:['Sabotage','Place Devices','Intercept Enemy Plans']
 });
 assert.equal(new Set(w.KT_TAC_OPS.map(x=>x[3])).size,12);
 for(const x of w.KT_CRIT_OPS)assert.equal(x.length,6,x[1]);
 assert.deepEqual(w.KT_CRIT_OPS.map(x=>x[1]),['Secure','Loot','Transmission','Align Data-Spirits','Sacred Ground','Key Extraction','Signal Pulse','Unlock Archeotech','Sequence Code']);
 assert.deepEqual(w.KT_KILL_OP.table,[[5,1,2,3,4,5],[6,1,2,3,5,6],[7,1,3,4,6,7],[8,2,3,5,6,8],[9,2,4,5,7,9],[10,2,4,6,8,10],[11,2,4,7,9,11],[12,2,5,7,10,12],[13,3,5,8,10,13],[14,3,6,8,11,14]]);
 assert.ok(!code.includes('Approved Ops 2025'));
});

check('global rules list each shared op once while keeping team rules per team',()=>{
 const mock={S:{team:'b'},TEAMS:{a:{name:'A'},b:{name:'B'}}};
 mock.items=()=>[{kind:'Tac Ops',id:'to:x'},{kind:'Crit Ops',id:'co:x'},{kind:'陣營規則',id:'r:x'}];
 vm.createContext(mock);vm.runInContext(functionSource('globalRuleItems'),mock);
 const kinds=Array.from(mock.globalRuleItems(),x=>x.kind);
 assert.deepEqual(kinds,['Tac Ops','Crit Ops','陣營規則','陣營規則']);
 assert.equal(mock.S.team,'b');
});

check('Approved Ops 2026 map schematics are complete and in bounds',()=>{
 const sandbox={window:{}};vm.createContext(sandbox);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..','data/ops_maps.js'),'utf8'),sandbox);
 const zones=JSON.parse(JSON.stringify(sandbox.window.KT_OPS_MAPS));
 assert.deepEqual(zones.map(z=>z.id),['armageddon','volkus','tomb-world','hivesprawl']);
 vm.runInContext('const esc=String;'+functionSource('opsMapSvg'),sandbox);
 const counts={armageddon:15,volkus:14,'tomb-world':7,hivesprawl:15};
 for(const z of zones){
  assert.equal(z.maps.length,6,z.id);
  z.maps.forEach((m,i)=>{
   assert.equal(m.obj.length,3,z.id+(i+1));
   assert.equal(m.pieces.length,counts[z.id],z.id+(i+1));
   for(const [name,x,y] of m.pieces){assert.ok(z.shapes[name],name);assert.ok(x>=0&&x<=z.w&&y>=0&&y<=z.h,z.id+(i+1)+name)}
   for(const [x,y] of m.obj)assert.ok(x>0&&x<z.w&&y>0&&y<z.h);
   assert.doesNotMatch(sandbox.opsMapSvg(z,i),/NaN|undefined/);
  });
 }
 const hive=zones.find(z=>z.id==='hivesprawl');
 const terrain=Object.fromEntries(hive.terrain.map(x=>[x[2],x[3].join('')]));
 assert.match(terrain.Electrified,/D3\+1/);
 assert.match(terrain.Obscuring,/遮擋/);
 assert.match(terrain['Shock Array'],/不能提供掩護/);
 for(const [code,zh] of hive.legend)assert.ok(hive.terrain.some(x=>x[0]===code&&x[1]===zh),zh);
 assert.ok(fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').includes('data/ops_maps.js'));
 assert.ok(fs.readFileSync(path.join(__dirname,'..','service-worker.js'),'utf8').includes('./data/ops_maps.js'));
});

check('service worker caches every script, stylesheet and team image',()=>{
 const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
 const shell=[...read('service-worker.js').split('];')[0].matchAll(/"\.\/([^"]*)"/g)].map(x=>x[1]).filter(Boolean);
 assert.equal(new Set(shell).size,shell.length,'duplicate entries make cache.addAll fail');
 for(const f of shell)assert.ok(fs.existsSync(path.join(root,f)),'missing file: '+f);
 const used=[...read('index.html').matchAll(/<script[^>]+src="(?:\.\/)?([^":]+)"/g)].map(x=>x[1]);
 assert.ok(used.includes('app.js'));
 used.push('styles.css');
 for(const f of fs.readdirSync(path.join(root,'data')).filter(x=>x.endsWith('.js'))){
  used.push('data/'+f);
  used.push(...[...read('data/'+f).matchAll(/assets\/[\w./-]+\.(?:webp|png|jpe?g|svg)/g)].map(x=>x[0]));
 }
 assert.deepEqual([...new Set(used)].filter(f=>!shell.includes(f)),[]);
});

check('terrain types used by maps and equipment have core rule entries',()=>{
 const sandbox={window:{}};vm.createContext(sandbox);
 for(const f of ['core_rules','ops_maps','universal_equipment'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..','data',f+'.js'),'utf8'),sandbox);
 const rules=sandbox.window.KT_CORE_RULES;
 assert.equal(new Set(rules.map(x=>x[0])).size,rules.length,'duplicate core rule id');
 const byId=Object.fromEntries(rules.map(x=>[x[0],x]));
 const types={heavy:'重型',light:'輕型',blocking:'封閉',accessible:'可穿越',insignificant:'不重要',exposed:'暴露',ceiling:'天花板',barred:'設柵'};
 for(const [id,zh] of Object.entries(types)){
  assert.equal(byId['terrain-'+id]?.[1],zh+'地形');
  assert.match(byId['terrain-'+id][2],/^地形類型：/);
 }
 const vantage=byId['vantage-shooting-down'][2];
 assert.match(vantage,/低 2"，遠程武器獲得精準 1；若至少低 4"，改為精準 2/);
 assert.match(vantage,/忽略與射手或目標所在制高地形相連的重型地形/);
 const known=[...Object.values(types),'制高','帶電','遮擋'];
 const hive=sandbox.window.KT_OPS_MAPS.find(z=>z.id==='hivesprawl');
 for(const [code,,,lines] of hive.terrain)if(code)for(const line of lines)assert.ok(known.some(x=>line.includes(x)),line);
 // Official Chinese terms: Blocking terrain is 封閉; razor wire's Obstructing is 阻擋.
 assert.match(sandbox.window.KT_UNIVERSAL_EQUIPMENT.find(x=>x[0]==='razor-wire').join(),/阻擋（Obstructing）/);
 assert.doesNotMatch(JSON.stringify(sandbox.window.KT_OPS_MAPS),/阻擋/);
});

check('December 2026 rules updates are reflected in team data',()=>{
 const read=f=>fs.readFileSync(path.join(__dirname,'..','data',f+'.js'),'utf8');
 assert.match(read('celestian_insidiants'),/每個轉折點最多忽略 1 枚攻擊骰；每場戰鬥最多 2 枚/);
 assert.match(read('deathwatch'),/破片砲（彈頭）[^\n]*"rending"/);
 assert.match(read('deathwatch'),/不具有帝國關鍵字的特工[^"]*ceaseless[^"]*不具有混沌關鍵字[^"]*relentless/);
 assert.match(read('murderwing'),/若在衝鋒行動中推進，該行動的移動上限不能高於 7/);
 assert.match(read('universal_equipment'),/有效目標，改為 2\+/);
 assert.doesNotMatch(read('angels_of_death'),/3 點或更多普通傷害/);
});

check('random match mission respects the chosen killzones and Crit Op group',()=>{
 const store={};
 const sandbox={window:{},Math:Object.create(Math),confirm:()=>true,localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v}}};
 vm.createContext(sandbox);
 for(const f of ['approved_ops','mission_ops','ops_maps'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..','data',f+'.js'),'utf8'),sandbox);
 vm.runInContext('var OPS_MAPS=window.KT_OPS_MAPS,CRIT_OPS=window.KT_CRIT_OPS,APPROVED_OPS=window.KT_APPROVED_OPS,MISSION_KEY="k",matchMission=null,battleDraft=null;function ensureMatchTracker(){return {tp:1,log:[]}}function refreshMatchMission(){}function syncPush(){}'+['ensureMatchMission','saveMatchMission','drawOther','missionSummary','confirmMissionChange','pickMatchMission','drawMatchMission','toggleMissionZone','setMissionGroup'].map(functionSource).join('\n'),sandbox);
 const run=code=>vm.runInContext(code,sandbox),state=()=>JSON.parse(store.k);
 const groups=JSON.parse(run('JSON.stringify(APPROVED_OPS.critGroups)'));
 assert.deepEqual(groups.flat().sort(),JSON.parse(run('JSON.stringify(CRIT_OPS.map(x=>x[0]))')).sort());
 const maps=new Set(),crits=new Set();
 for(let i=0;i<3000;i++){
  const before=i?state():{};
  run('drawMatchMission("all")');
  const now=state();
  assert.ok(now.zone!==before.zone||now.map!==before.map,'redraw must change the map');
  assert.notEqual(now.crit,before.crit);
  maps.add(now.zone+now.map);crits.add(now.crit);
 }
 assert.equal(maps.size,24);assert.equal(crits.size,9);
 for(const id of ['armageddon','tomb-world','hivesprawl'])run(`toggleMissionZone("${id}")`);
 run('toggleMissionZone("volkus")');
 assert.deepEqual(state().zones,['volkus'],'the last killzone cannot be switched off');
 run('setMissionGroup("2")');
 for(let i=0;i<50;i++){run('drawMatchMission("all")');assert.equal(state().zone,'volkus');assert.ok(groups[1].includes(state().crit))}
 const kept=state();
 run('drawMatchMission("crit")');assert.equal(state().map,kept.map);assert.notEqual(state().crit,kept.crit);
 const crit=state().crit;
 run('drawMatchMission("map")');assert.equal(state().crit,crit);assert.notEqual(state().map,kept.map);
 assert.match(run('missionSummary()'),/沃爾庫斯殺戮區 地圖 [1-6] · /);
 // Picking by hand ignores the draw limits (still Volkus / group 2 here) and changes one part at a time.
 run(`pickMatchMission("map","tomb-world:3")`);assert.deepEqual([state().zone,state().map,state().crit],['tomb-world',3,crit]);
 run(`pickMatchMission("crit","${groups[0][0]}")`);assert.deepEqual([state().zone,state().crit],['tomb-world',groups[0][0]]);
 run('var asked=0;ensureMatchTracker=()=>({tp:2,log:[1]});confirm=()=>{asked++;return false};pickMatchMission("map","volkus:0");pickMatchMission("crit","");drawMatchMission("all")');
 assert.deepEqual([run('asked'),state().zone,state().crit],[3,'tomb-world',groups[0][0]],'a refused change keeps the choice');
 run('confirm=()=>true;pickMatchMission("map","")');assert.deepEqual([state().zone,state().map,state().crit],[null,null,groups[0][0]]);
 run('pickMatchMission("map","nowhere:9");pickMatchMission("crit","nope")');assert.deepEqual([state().zone,state().crit],[null,null]);
 store.k='{"zones":["gone"],"zone":"gone","map":9,"crit":"gone","group":7}';run('matchMission=null');
 assert.equal(run('missionSummary()'),'','stale saved data is discarded');
});

check('full team audit: withdrawn effects are gone and restored conditions stay',()=>{
 const read=f=>fs.readFileSync(path.join(__dirname,'..','data',f+'.js'),'utf8');
 const gone={plague_marines:[/擲 2D6，若結果為 7\+/],choice_options:[/擲骰施毒/,/"toxic"/],legionary:[/進行近戰或反擊時，敵方特工近戰武器的命中屬性弱化/,/收割者機砲），則改為擁有/,/造成過關鍵傷害/],murderwing:[/此行動視為近戰行動/,/對距離超過 3\\" 的特工而言它處於遮擋/],kasrkin:[/對其可見、就緒且不在敵方控制範圍內/],angels_of_death:[/在本轉折點已執行衝鋒行動後/,/若擲出兩次失敗/],universal_equipment:[/特工可穿過爬梯/]};
 for(const [f,list] of Object.entries(gone))for(const re of list)assert.doesNotMatch(read(f),re,f);
 const kept={celestian_insidiants:/只有原目標處於掩護或遮擋，這名特工才有相同狀態/,canoptek_circle:/高度不影響/,hearthkyn_salvagers:/完全位於原位置水平距離等同移動屬性內/,xv26:/已放置在殺戮區/,plague_marines:/一名位於該特工 3\\" 內，或位於其 7\\" 內且對其可見的敵方特工/};
 for(const [f,re] of Object.entries(kept))assert.match(read(f),re,f);
});

check('every keyword link in the rule data points at a real rule',()=>{
 const sandbox={window:{}};vm.createContext(sandbox);
 const dir=path.join(__dirname,'..','data');
 for(const f of fs.readdirSync(dir))vm.runInContext(fs.readFileSync(path.join(dir,f),'utf8'),sandbox);
 const ids=new Set(sandbox.window.KT_WEAPON_RULES.map(x=>x[0])),profiles=sandbox.window.KT_WEAPON_PROFILES;
 const dead=[];
 for(const f of fs.readdirSync(dir))for(const m of fs.readFileSync(path.join(dir,f),'utf8').matchAll(/\[\[([a-z0-9:-]+)\|/g))if(!(m[1].startsWith('wp:')?profiles[m[1].slice(3)]:ids.has(m[1])))dead.push(f+':'+m[1]);
 assert.deepEqual(dead,[]);
});

check('Legion of the Damned is registered, complete and matches the official card values',()=>{
 const index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 assert.ok(index.includes('<option value="lotd">咒縛軍團</option>'));
 assert.ok(code.includes('lotd: window.KT_LEGION_OF_THE_DAMNED')&&code.includes('"lotd":["seek","security"]'));
 const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','data/legion_of_the_damned.js'),'utf8'),sandbox);
 const t=JSON.parse(JSON.stringify(sandbox.window.KT_LEGION_OF_THE_DAMNED));
 assert.deepEqual([t.rules.length,t.ploys.filter(x=>x[2]==='戰略計謀').length,t.ploys.filter(x=>x[2]==='交戰計謀').length,t.equipment.length],[2,4,4,4]);
 const stats=Object.fromEntries(t.operatives.map(o=>[o.id,o.stats.match(/\d+/g).join(' ')+' | '+o.weapons.map(w=>w.slice(2,5).join(' ')).join(', ')]));
 assert.deepEqual(stats,{
  sergeant:'2 6 3 13 | 4 3+ 3/4, 4 3+ 3/5, 4 3+ 4/5, 5 3+ 4/6, 5 3+ 4/5',
  gunner:'2 6 3 12 | 4 3+ 3/4, 4 3+ 6/3, 4 3+ 4/6, 4 3+ 5/6, 4 3+ 3/4',
  ancient:'2 6 3 12 | 4 3+ 3/4, 4 3+ 3/4',
  incinerator:'2 6 3 12 | 4 3+ 3/4, 5 2+ 3/3, 4 2+ 3/3, 4 3+ 3/4',
  spectral:'2 6 3 12 | 4 3+ 3/4, 4 3+ 3/4'});
 for(const o of t.operatives)assert.ok(fs.statSync(path.join(__dirname,'..',o.image)).size>1000,o.id);
});

check('Legion of the Damned roster limits and weapon options are enforced',()=>{
 const block=code.match(/const TEAM_ROSTER_RULES=\{[\s\S]*?\n\};/)[0];
 const box={};vm.createContext(box);
 vm.runInContext(block+'var battleDraft={my:[]};function rosterTeam(){return "lotd"}function rosterOps(){return ["sergeant","gunner","ancient","incinerator","spectral"].map(id=>({id}))}'
  +['rosterRule','selectedCount','rosterError','canDraftAdd','wkOptions'].map(n=>functionSource(n)).join('\n'),box);
 const err=list=>{box.list=list;return vm.runInContext('battleDraft.my=Array.from(list);rosterError("my")',box)};
 const spectral=n=>Array(n).fill('spectral');
 assert.equal(err(['sergeant','gunner','ancient','incinerator',...spectral(4)]),'');
 assert.equal(err(['sergeant',...spectral(7)]),'');
 assert.notEqual(err(['sergeant','gunner','gunner',...spectral(5)]),'');
 assert.notEqual(err(['sergeant',...spectral(6)]),'');
 assert.notEqual(err(['gunner',...spectral(7)]),'');
 const picks=id=>JSON.parse(vm.runInContext(`JSON.stringify(wkOptions("my",{id:"${id}"}))`,box));
 assert.deepEqual(picks('sergeant').map(o=>o.indices),[[0,3],[1,2,4]]);
 assert.deepEqual(picks('gunner').map(o=>o.indices),[[0,1,4],[0,2,3,4]]);
 assert.equal(picks('spectral'),null);
});

check('every weapon rule on every operative card can be displayed',()=>{
 const sandbox={window:{}};vm.createContext(sandbox);
 const dir=path.join(__dirname,'..','data');
 for(const f of fs.readdirSync(dir))vm.runInContext(fs.readFileSync(path.join(dir,f),'utf8'),sandbox);
 const ids=new Set(sandbox.window.KT_WEAPON_RULES.map(x=>x[0])),hidden=[];
 for(const [k,t] of Object.entries(sandbox.window))for(const o of t?.operatives||[])for(const w of o.weapons||[]){
  for(const r of w[5]||[])if(!ids.has(Array.isArray(r)?r[0]:r))hidden.push([k,w[0],Array.isArray(r)?r[0]:r].join(' '));
  for(const id of w[6]||[])if(!t.weaponRules?.[id]&&!t.weaponKeywords?.[id])hidden.push([k,w[0],id].join(' '));
 }
 assert.deepEqual(hidden,[]);
});

check('Nobz Mob is registered, complete and matches the official card values',()=>{
 const index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 assert.ok(index.includes('<option value="nobz">強蠻人暴群</option>'));
 assert.ok(code.includes('nobz: window.KT_NOBZ_MOB')&&code.includes('"nobz":["seek","security"]'));
 const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','data/nobz_mob.js'),'utf8'),sandbox);
 const t=JSON.parse(JSON.stringify(sandbox.window.KT_NOBZ_MOB));
 assert.deepEqual([t.rules.length,t.ploys.filter(x=>x[2]==='戰略計謀').length,t.ploys.filter(x=>x[2]==='交戰計謀').length,t.equipment.length],[2,4,4,4]);
 const stats=Object.fromEntries(t.operatives.map(o=>[o.id,o.stats.match(/\d+/g).join(' ')+' x'+o.weapons.length]));
 assert.deepEqual(stats,{'killa-boss':'3 6 5 16 x8','boss-nob':'3 6 5 15 x5','dakka-boss':'3 6 5 15 x4','hacka-boss':'3 6 5 15 x2','klaw-boss':'3 6 5 15 x1','klobber-boss':'3 6 5 15 x4','skorcha-boss':'3 6 5 15 x6','bomb-grot':'2 6 5 5 x3','gun-grot':'2 6 5 5 x3','knife-grot':'2 6 5 5 x2'});
 assert.match(t.ploys.find(x=>x[0]==='up-for-a-scrap')[3],/可見且位於其 2" 內/);
 for(const o of t.operatives)assert.ok(fs.statSync(path.join(__dirname,'..',o.image)).size>1000,o.id);
});

check('Nobz Mob roster limits and weapon options are enforced',()=>{
 const block=code.match(/const TEAM_ROSTER_RULES=\{[\s\S]*?\n\};/)[0];
 const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','data/nobz_mob.js'),'utf8'),sandbox);
 const box={ops:sandbox.window.KT_NOBZ_MOB.operatives};vm.createContext(box);
 vm.runInContext(block+'var battleDraft={my:[]};function rosterTeam(){return "nobz"}function rosterOps(){return ops}'
  +['rosterRule','selectedCount','rosterError','wkOptions'].map(n=>functionSource(n)).join('\n'),box);
 const err=list=>{box.list=list;return vm.runInContext('battleDraft.my=Array.from(list);rosterError("my")',box)};
 const base=['killa-boss','bomb-grot','gun-grot','knife-grot'],nob=n=>Array(n).fill('boss-nob');
 assert.equal(err([...base,...nob(4)]),'');
 assert.equal(err([...base,'dakka-boss','hacka-boss','klaw-boss','klobber-boss']),'');
 assert.notEqual(err([...base,'dakka-boss','dakka-boss',...nob(2)]),'');
 assert.notEqual(err([...base,...nob(3)]),'');
 assert.notEqual(err(['killa-boss','bomb-grot','gun-grot','gun-grot',...nob(4)]),'');
 const picks=id=>JSON.parse(vm.runInContext(`JSON.stringify((wkOptions("my",ops.find(o=>o.id==="${id}"))||[]).map(o=>[o.label,[...new Set(o.indices.map(i=>ops.find(x=>x.id==="${id}").weapons[i][0].split("（")[0]))].sort()]))`,box));
 // each option's label must name exactly the weapons it equips
 for(const [id,n] of [['killa-boss',5],['boss-nob',4],['klobber-boss',2]]){
  assert.equal(picks(id).length,n,id);
  for(const [label,names] of picks(id))assert.deepEqual(label.split('＋').sort(),names,id);
 }
 assert.deepEqual(picks('skorcha-boss'),[]);
});

check('Nobz Mob Kustom rule is required only when a Boss Nob carries a kustom choppa',()=>{
 const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','data/nobz_mob.js'),'utf8'),sandbox);
 const box={ops:sandbox.window.KT_NOBZ_MOB.operatives};vm.createContext(box);
 vm.runInContext(code.match(/const NOBZ_KUSTOM_RULES=.*\r?\nconst NOBZ_KUSTOM_WEAPON=.*/)[0]
  +';var T="nobz",W,battleDraft;function render(){}function rosterTeam(){return T}function rosterOps(){return ops}function battleWeaponSelection(s,i){return W[i]}'
  +['nobzKustomNeeded','nobzKustomError','chooseNobzKustom'].map(n=>functionSource(n)).join('\n'),box);
 const run=src=>vm.runInContext(src,box);
 run('battleDraft={my:["killa-boss","boss-nob"],enemy:[],step:4};W=[[4,6],[2,4]]');
 assert.equal(run('nobzKustomError("my")'),'','klaw only: nothing to choose');
 run('W=[[4,6],[2,3]]');
 assert.notEqual(run('nobzKustomError("my")'),'');
 run('chooseNobzKustom("my","shock")');assert.notEqual(run('nobzKustomError("my")'),'','only the three official rules');
 run('chooseNobzKustom("my","rending")');assert.equal(run('nobzKustomError("my")'),'');
 run('T="wk"');assert.equal(run('nobzKustomNeeded("my")'),false,'Wrecka Krew shares the boss-nob id');
 assert.match(functionSource('finishBattleSetup'),/nobzKustomError\(side\)/);
});

check('match operative cards resolve weapon rules through their own team',()=>{
 const fn=functionSource('showRosterSide');
 assert.match(fn,/S\.team=teamId/);
 assert.match(fn,/finally\{S\.team=referenceTeam\}/);
});

check('Spectre Squad is registered, complete and matches the official card values',()=>{
 const index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 assert.ok(index.includes('<option value="spectre">魅影小隊</option>'));
 assert.ok(code.includes('spectre: window.KT_SPECTRE_SQUAD')&&code.includes('"spectre":["infiltration","recon"]'));
 const sandbox={window:{}};vm.createContext(sandbox);
 for(const f of ['spectre_squad','choice_options'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..','data',f+'.js'),'utf8'),sandbox);
 const t=JSON.parse(JSON.stringify(sandbox.window.KT_SPECTRE_SQUAD));
 assert.deepEqual([t.rules.length,t.ploys.filter(x=>x[2]==='戰略計謀').length,t.ploys.filter(x=>x[2]==='交戰計謀').length,t.equipment.length,t.operatives.length],[2,4,4,4,12]);
 for(const o of t.operatives){
  const expected=o.id==='vox-relay-beacon'?'1 0 5 3':'2 6 5 '+(o.id==='veteran-sergeant'?9:8);
  assert.equal(o.stats.match(/\d+/g).join(' '),expected,o.id);
  assert.ok(fs.statSync(path.join(__dirname,'..',o.image)).size>1000,o.id);
 }
 assert.match(t.ploys.find(x=>x[0]==='ambushing-volley')[3],/直到該次激活結束/);
 const signal=t.operatives.find(o=>o.id==='vox-relay-beacon').abilities.find(a=>a[0]==='傳訊 1AP')[1];
 assert.ok(signal.includes('6"')&&!signal.includes('可見'),'the beacon needs range only, not visibility');
 assert.equal(sandbox.window.KT_WEAPON_PROFILES['spectre-sniper-overwatch'].dmg,'3/3');
});

check('Spectre Squad roster limits and weapon options are enforced',()=>{
 const block=code.match(/const TEAM_ROSTER_RULES=\{[\s\S]*?\n\};/)[0];
 const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','data/spectre_squad.js'),'utf8'),sandbox);
 const box={ops:sandbox.window.KT_SPECTRE_SQUAD.operatives};vm.createContext(box);
 vm.runInContext(block+'var battleDraft={my:[]};function rosterTeam(){return "spectre"}function rosterOps(){return ops}'
  +['rosterRule','selectedCount','rosterError','wkOptions'].map(n=>functionSource(n)).join('\n'),box);
 const err=list=>{box.list=list;return vm.runInContext('battleDraft.my=Array.from(list);rosterError("my")',box)};
 const base=['veteran-sergeant','vox-relay-beacon'],troop=n=>Array(n).fill('trooper');
 assert.equal(err([...base,...troop(9)]),'');
 assert.equal(err([...base,'field-medicae','grenadier','guide','gunner','heavy-gunner','loader','sharpshooter','stub-gunner','vox-operator']),'');
 assert.notEqual(err([...base,'gunner','gunner',...troop(7)]),'');
 assert.notEqual(err([...base,...troop(8)]),'');
 assert.notEqual(err(['veteran-sergeant',...troop(10)]),'');
 for(const o of box.ops){
  const names=JSON.parse(vm.runInContext(`JSON.stringify((wkOptions("my",ops.find(o=>o.id==="${o.id}"))||[]).map(x=>[x.label,[...new Set(x.indices.map(i=>ops.find(o=>o.id==="${o.id}").weapons[i][0].split("（")[0]))].sort()]))`,box));
  const rifles=o.weapons.some(w=>w[0]==='激光步槍');
  assert.equal(names.length,rifles||o.id==='gunner'?2:0,o.id);
  for(const [label,equipped] of names)assert.deepEqual(equipped,[label,'槍托'].sort(),o.id);
 }
});

check('Tempestus Aquilons are registered, complete and match the official card values',()=>{
 const index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 const worker=fs.readFileSync(path.join(__dirname,'..','service-worker.js'),'utf8');
 assert.ok(index.includes('<option value="aquilon">風暴飛鷹</option>')&&index.includes('data/tempestus_aquilons.js'));
 assert.ok(code.includes('aquilon: window.KT_TEMPESTUS_AQUILONS')&&code.includes('"aquilon":["recon","seek"]'));
 const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','data/tempestus_aquilons.js'),'utf8'),sandbox);
 const t=JSON.parse(JSON.stringify(sandbox.window.KT_TEMPESTUS_AQUILONS));
 assert.deepEqual([t.rules.length,t.ploys.filter(x=>x[2]==='戰略計謀').length,t.ploys.filter(x=>x[2]==='交戰計謀').length,t.equipment.length],[2,4,4,4]);
 const stats=Object.fromEntries(t.operatives.map(o=>[o.id,o.stats.match(/\d+/g).join(' ')+' x'+o.weapons.length]));
 assert.deepEqual(stats,{tempestor:'3 6 4 9 x6','servo-sentry':'2 4 3 10 x5',grenadier:'2 6 4 8 x3',gunfighter:'2 6 4 8 x3','gunner-melta':'2 6 4 8 x2','gunner-plasma':'2 6 4 8 x3',marksman:'2 6 4 8 x4',precursor:'2 6 4 8 x2',trooper:'2 6 4 8 x2'});
 for(const o of t.operatives){
  assert.ok(fs.statSync(path.join(__dirname,'..',o.image)).size>1000,o.id);
  assert.ok(worker.includes('./'+o.image),o.image+' must be cached offline');
 }
 const ability=(id,name)=>t.operatives.find(o=>o.id===id).abilities.find(a=>a[0]===name)[1];
 // August 2026 errata removed the remaining-Charge-distance limit.
 assert.ok(!/3"|剩餘/.test(ability('precursor','活躍')));
 assert.match(t.ploys.find(x=>x[0]==='progena')[3],/最多 2D3/);
 assert.equal(t.operatives.find(o=>o.id==='gunfighter').weapons[2][1],'近戰','the point-blank profile is a melee weapon');
 // Only the real strategic gambits may appear in the match tracker.
 const gambit=text=>/戰略計劃/.test(text);
 assert.deepEqual([...t.rules.map(x=>[x[1],x[2]]),...t.equipment.map(x=>[x[1],x[2]]),...t.operatives.flatMap(o=>o.abilities)].filter(x=>gambit(x[1])).map(x=>x[0]),['傘兵入侵','極速攻勢']);
});

check('Tempestus Aquilons roster limits and weapon options are enforced',()=>{
 const block=code.match(/const TEAM_ROSTER_RULES=\{[\s\S]*?\n\};/)[0];
 const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','data/tempestus_aquilons.js'),'utf8'),sandbox);
 const box={ops:sandbox.window.KT_TEMPESTUS_AQUILONS.operatives};vm.createContext(box);
 vm.runInContext(block+'var battleDraft={my:[]};function rosterTeam(){return "aquilon"}function rosterOps(){return ops}'
  +['rosterRule','selectedCount','rosterError','wkOptions'].map(n=>functionSource(n)).join('\n'),box);
 const err=list=>{box.list=list;return vm.runInContext('battleDraft.my=Array.from(list);rosterError("my")',box)};
 const base=['tempestor','servo-sentry'],troop=n=>Array(n).fill('trooper');
 assert.equal(err([...base,...troop(9)]),'');
 assert.equal(err([...base,'grenadier','gunfighter','gunner-melta','gunner-plasma','marksman','precursor',...troop(3)]),'');
 assert.notEqual(err([...base,'gunner-melta','gunner-melta',...troop(7)]),'');
 assert.notEqual(err([...base,...troop(8)]),'');
 assert.notEqual(err(['tempestor','servo-sentry','servo-sentry',...troop(8)]),'');
 assert.notEqual(err(['tempestor',...troop(10)]),'');
 const picks=id=>JSON.parse(vm.runInContext(`JSON.stringify((wkOptions("my",ops.find(o=>o.id==="${id}"))||[]).map(o=>[o.label,[...new Set(o.indices.map(i=>ops.find(x=>x.id==="${id}").weapons[i][0].split("（")[0]))].sort(),o.indices.length]))`,box));
 for(const o of box.ops){
  const options=picks(o.id);
  assert.equal(options.length,['tempestor','servo-sentry'].includes(o.id)?3:0,o.id);
  for(const [label,names] of options)assert.deepEqual(label.split('＋').sort(),names,o.id);
  // every weapon profile belongs to exactly one loadout
  if(options.length)assert.equal(options.reduce((n,x)=>n+x[2],0),o.weapons.length,o.id);
 }
});

check('Scout Squad is registered, complete and matches the official card values',()=>{
 const index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 const worker=fs.readFileSync(path.join(__dirname,'..','service-worker.js'),'utf8');
 assert.ok(index.includes('<option value="scout">偵查小隊</option>')&&index.includes('data/scout_squad.js'));
 assert.ok(code.includes('scout: window.KT_SCOUT_SQUAD')&&code.includes('"scout":["infiltration","recon"]'));
 const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','data/scout_squad.js'),'utf8'),sandbox);
 const t=JSON.parse(JSON.stringify(sandbox.window.KT_SCOUT_SQUAD));
 assert.deepEqual([t.rules.length,t.ploys.filter(x=>x[2]==='戰略計謀').length,t.ploys.filter(x=>x[2]==='交戰計謀').length,t.equipment.length],[10,4,4,4]);
 const stats=Object.fromEntries(t.operatives.map(o=>[o.id,o.stats.match(/\d+/g).join(' ')+' x'+o.weapons.length]));
 assert.deepEqual(stats,{sergeant:'3 6 4 11 x5','heavy-gunner-bolter':'2 6 4 10 x4','heavy-gunner-missile':'2 6 4 10 x4',hunter:'2 6 4 10 x2',sniper:'2 6 4 10 x4',tracker:'2 6 4 10 x2',warrior:'2 6 4 10 x5'});
 for(const o of t.operatives){
  assert.ok(fs.statSync(path.join(__dirname,'..',o.image)).size>1000,o.id);
  assert.ok(worker.includes('./'+o.image),o.image+' must be cached offline');
 }
 // the option list in the overview must name every option card with the same limit
 for(const r of t.rules.slice(1))assert.ok(t.rules[0][2].includes('• '+r[1].replace('偵查前鋒：','')),r[1]);
 const ability=(id,name)=>t.operatives.find(o=>o.id===id).abilities.find(a=>a[0]===name)[1];
 for(const id of ['heavy-gunner-bolter','heavy-gunner-missile'])assert.match(ability(id,'重武器兩腳架'),/資料卡上的武器/);
 // text struck through in the errata must not come back
 assert.ok(!ability('tracker','追蹤敵人 1AP').includes('待機'));
 const ploy=id=>t.ploys.find(x=>x[0]===id)[3];
 assert.ok(!ploy('stealth-relocation').includes('改變')&&ploy('stealth-relocation').includes('4"'));
 assert.ok(!ploy('ambush').includes('遠程'));
});

check('Scout Squad roster limits and weapon options are enforced',()=>{
 const block=code.match(/const TEAM_ROSTER_RULES=\{[\s\S]*?\n\};/)[0];
 const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','data/scout_squad.js'),'utf8'),sandbox);
 const box={ops:sandbox.window.KT_SCOUT_SQUAD.operatives};vm.createContext(box);
 vm.runInContext(block+'var battleDraft={my:[]};function rosterTeam(){return "scout"}function rosterOps(){return ops}'
  +['rosterRule','selectedCount','rosterError','wkOptions'].map(n=>functionSource(n)).join('\n'),box);
 const err=list=>{box.list=list;return vm.runInContext('battleDraft.my=Array.from(list);rosterError("my")',box)};
 const troop=n=>Array(n).fill('warrior');
 assert.equal(err(['sergeant',...troop(8)]),'');
 assert.equal(err(['sergeant','heavy-gunner-bolter','heavy-gunner-missile','hunter','sniper','tracker',...troop(3)]),'');
 assert.notEqual(err(['sergeant','heavy-gunner-bolter','heavy-gunner-bolter',...troop(6)]),'');
 assert.notEqual(err(['sergeant',...troop(7)]),'');
 assert.notEqual(err(['sergeant','sergeant',...troop(7)]),'');
 assert.notEqual(err(troop(9)),'');
 for(const o of box.ops){
  const options=JSON.parse(vm.runInContext(`JSON.stringify((wkOptions("my",ops.find(o=>o.id==="${o.id}"))||[]).map(x=>[x.label,x.indices.map(i=>ops.find(o=>o.id==="${o.id}").weapons[i][0])]))`,box));
  assert.equal(options.length,['sergeant','warrior'].includes(o.id)?3:0,o.id);
  for(const [label,names] of options)assert.deepEqual(label.split('＋'),names,o.id);
 }
});

check('twice-per-battle strategic gambits get two marks that persist for the battle',()=>{
 const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','data/scout_squad.js'),'utf8'),sandbox);
 const box={team:sandbox.window.KT_SCOUT_SQUAD,battleRoster:{my:['sergeant'],equipment:{my:[]}}};vm.createContext(box);
 vm.runInContext(functionSource('teamStrategicGambits'),box);
 const rows=JSON.parse(vm.runInContext('JSON.stringify(teamStrategicGambits(team,"my").map(x=>[x.id,x.onceBattle]))',box));
 assert.deepEqual(rows,[['rule:tactical-manoeuvre:use1',true],['rule:tactical-manoeuvre:use2',true],['rule:diversion',true]]);
});

check('Wolf Scouts are registered, complete and match the official card values',()=>{
 const index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 const worker=fs.readFileSync(path.join(__dirname,'..','service-worker.js'),'utf8');
 assert.ok(index.includes('<option value="wolf">狼偵查</option>')&&index.includes('data/wolf_scouts.js')&&worker.includes('./data/wolf_scouts.js'));
 assert.ok(code.includes('wolf: window.KT_WOLF_SCOUTS')&&code.includes('"wolf":["recon","seek"]'));
 const raw=fs.readFileSync(path.join(__dirname,'..','data/wolf_scouts.js'),'utf8');
 const sandbox={window:{}};vm.runInNewContext(raw,sandbox);
 const t=JSON.parse(JSON.stringify(sandbox.window.KT_WOLF_SCOUTS));
 assert.deepEqual([t.rules.length,t.ploys.filter(x=>x[2]==='戰略計謀').length,t.ploys.filter(x=>x[2]==='交戰計謀').length,t.equipment.length],[2,4,4,4]);
 const stats=Object.fromEntries(t.operatives.map(o=>[o.id,o.stats.match(/\d+/g).join(' ')+' x'+o.weapons.length]));
 assert.deepEqual(stats,{'fenrisian-wolf':'2 8 5 9 x1','pack-leader':'3 7 3 13 x3',fangbearer:'3 7 3 13 x2',frosteye:'3 7 3 13 x2',gunner:'3 7 3 13 x3',trapmaster:'3 7 3 13 x3','rune-priest-skjald':'3 7 3 13 x4',hunter:'3 7 3 13 x3'});
 for(const o of t.operatives){
  assert.ok(fs.statSync(path.join(__dirname,'..',o.image)).size>1000,o.id);
  assert.ok(worker.includes('./'+o.image),o.image+' must be cached offline');
 }
 const op=id=>t.operatives.find(o=>o.id===id);
 const blades=Object.fromEntries(t.operatives.flatMap(o=>o.weapons.filter(w=>w[0]==='格鬥刀').map(w=>[o.id,w[2]])));
 assert.deepEqual(blades,{fangbearer:5,frosteye:4,gunner:4,trapmaster:5,hunter:5});
 assert.deepEqual(op('rune-priest-skjald').weapons.map(w=>(w[6]||[]).join()),['','psychic','psychic','psychic']);
 // every mention of being inside the storm must say "wholly" (August 2026 errata)
 for(const m of raw.matchAll(/(.{0,2})位於己方風暴/g))assert.equal(m[1],'完全',raw.slice(m.index,m.index+20));
 // text struck through in the errata must not come back
 const frost=t.equipment.find(x=>x[0]==='frost-weapons')[2];
 assert.ok(frost.includes('格鬥刀')&&!frost.includes('動力武器'));
 assert.ok(!/震盪|暈眩|APL/.test(op('fangbearer').abilities.find(a=>a[0]==='精神醫術')[1]));
 assert.ok(!t.ploys.find(x=>x[0]==='savage-fighters')[3].includes('近戰'));
});

check('Wolf Scouts roster limits are enforced and only their two gambits are tracked',()=>{
 const block=code.match(/const TEAM_ROSTER_RULES=\{[\s\S]*?\n\};/)[0];
 const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','data/wolf_scouts.js'),'utf8'),sandbox);
 const team=sandbox.window.KT_WOLF_SCOUTS;
 const box={team,ops:team.operatives,battleRoster:{my:['fenrisian-wolf','hunter'],equipment:{my:[]}}};vm.createContext(box);
 vm.runInContext(block+'var battleDraft={my:[]};function rosterTeam(){return "wolf"}function rosterOps(){return ops}'
  +['rosterRule','selectedCount','rosterError','teamStrategicGambits'].map(n=>functionSource(n)).join('\n'),box);
 const err=list=>{box.list=list;return vm.runInContext('battleDraft.my=Array.from(list);rosterError("my")',box)};
 const hunters=n=>Array(n).fill('hunter');
 assert.equal(err(['fenrisian-wolf',...hunters(5)]),'');
 assert.equal(err(['fenrisian-wolf','pack-leader','fangbearer','frosteye','gunner','rune-priest-skjald']),'');
 assert.notEqual(err(['fenrisian-wolf','gunner','gunner',...hunters(3)]),'');
 assert.notEqual(err(['fenrisian-wolf',...hunters(4)]),'');
 assert.notEqual(err(['fenrisian-wolf','fenrisian-wolf',...hunters(4)]),'');
 assert.notEqual(err(['pack-leader',...hunters(5)]),'');
 const rows=JSON.parse(vm.runInContext('JSON.stringify(teamStrategicGambits(team,"my").map(x=>[x.name,x.onceBattle]))',box));
 assert.deepEqual(rows,[['元素風暴',false],['撲襲',true]]);
});

check('every kill team gets exactly the Tac Ops of its archetypes in the match setup',()=>{
 const decl=code.match(/const TAC_ARCHETYPES=\{.*\};/)[0];
 const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','data/tac_ops.js'),'utf8'),sandbox);
 const box={TAC_OPS:sandbox.window.KT_TAC_OPS,current:''};vm.createContext(box);
 vm.runInContext(decl.replace('const ','var ')+'function rosterTeam(){return current}'+functionSource('tacOpOptions'),box);
 const teams=[...code.match(/TEAMS = \{([\s\S]*?)\};/)[1].matchAll(/(\w+): window/g)].map(m=>m[1]);
 assert.ok(teams.length>=19);
 for(const id of teams){
  box.current=id;
  const rows=JSON.parse(vm.runInContext('JSON.stringify(tacOpOptions("my").map(x=>x[0]))',box));
  assert.equal(rows.length,6,id);assert.equal(new Set(rows).size,2,id);
 }
});

check('a Tac Op choice stays secret until revealed and is cleared by a new match',()=>{
 const sandbox={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','data/tac_ops.js'),'utf8'),sandbox);
 const box={TAC_OPS:sandbox.window.KT_TAC_OPS,TEAMS:{wolf:{name:'狼偵查'},scout:{name:'偵查小隊'}},S:{matchTracker:null},INITIATIVE_CARDS:['重擲'],
  battleDraft:null,localStorage:{setItem(){}},confirm:()=>true,renderMatchHub(){},esc:s=>String(s),syncPush(){},syncLocked:()=>false};
 vm.createContext(box);
 const run=src=>vm.runInContext(src,box);
 run(code.match(/const TAC_ARCHETYPES=\{.*\};/)[0].replace('const ','var ')+'function rosterTeam(side){return side==="my"?"wolf":"scout"}'
  +['ensureMatchTracker','saveMatchTracker','trackerSideName','trackerLog','tacOpContent','tacOpOptions','selectedTacOp','tacOpRevealed','setTacOp','chooseTacOp','clearTacOp','revealTacOp','refreshTacOps','tacOpTitle','publicTacOp'].map(n=>functionSource(n)).join('\n'));
 run('chooseTacOp("my","sabotage")');assert.equal(run('selectedTacOp("my")'),null,'another archetype must be refused');
 run('chooseTacOp("my","trophies")');
 assert.equal(run('selectedTacOp("my")[4]'),'戰利品');
 assert.equal(run('S.matchTracker.log.length'),0,'choosing must not be logged');
 assert.ok(!run('publicTacOp("my")').includes('戰利品'));
 run('revealTacOp("my");revealTacOp("my")');
 assert.equal(run('S.matchTracker.log.map(x=>x.text).join()'),'我方揭示 Tac Op：戰利品');
 assert.ok(run('publicTacOp("my")').includes('戰利品'));
 run('setTacOp("my","flare-signal")');assert.equal(run('tacOpRevealed("my")'),false,'a new choice starts secret');
 // choices made while preparing a match must not touch the running one
 run('battleDraft={tacOps:{my:"",enemy:""}};var document={querySelector:()=>null};chooseTacOp("my","trophies")');
 assert.equal(run('S.matchTracker.sides.my.tacOp'),'flare-signal');
 run('battleDraft=null');
 run(functionSource('startNewMatch').match(/S\.matchTracker=\{.*\};/)[0]+'ensureMatchTracker()');
 assert.equal(run('selectedTacOp("my")'),null);
 assert.match(functionSource('finishBattleSetup'),/commitBattle\(roster,tacOps\)/);
 assert.match(functionSource('commitBattle'),/S\.matchTracker=\{[\s\S]*sides\[side\]\.tacOp=tacOps\[side\]/);
});

check('version is the same in every place and updates wait for the player',()=>{
 const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
 const version=code.match(/const APP_VERSION="([\d.]+)"/)[1],worker=read('service-worker.js');
 assert.equal(read('VERSION.txt').trim(),version+'-local');
 assert.ok(worker.includes(`const CACHE = "kt-rule-finder-${version}-`));
 assert.match(worker,/cache: "reload"/,'a new version must not be filled from the HTTP cache');
 const legacy=vm.runInNewContext(worker.match(/const isLegacyCache = (.*);/)[1]);
 for(const v of ['2.9.1','2.14.0','2.18.0'])assert.ok(legacy(`kt-rule-finder-${v}-approved-ops-2026-local`),v);
 for(const v of ['2.19.0','2.20.0','2.100.0','3.1.0'])assert.ok(!legacy(`kt-rule-finder-${v}-approved-ops-2026-local`),v);
 assert.ok(!legacy(worker.match(/const CACHE = "([^"]+)"/)[1]));
});

// sync.js with real team data and the few app.js pieces it needs; `net` collects what would be sent.
function syncSandbox(role){
 const root=path.join(__dirname,'..'),window={};
 const data={window};vm.createContext(data);
 for(const f of fs.readdirSync(path.join(root,'data')))vm.runInContext(fs.readFileSync(path.join(root,'data',f),'utf8'),data);
 const store={},box={window,localStorage:{setItem:(k,v)=>{store[k]=v},removeItem:k=>{delete store[k]},getItem:k=>store[k]??null},store,crypto:globalThis.crypto,
  confirm:()=>true,render(){},renderMatchHub(){},renderMatchTracker(){},refreshMatchUI(){},setTimeout:()=>1,clearTimeout(){},document:{querySelector:()=>null},console,
  TEAMS:{wolf:window.KT_WOLF_SCOUTS,scout:window.KT_SCOUT_SQUAD,aod:window.KT_ANGELS_OF_DEATH},UNIVERSAL_EQUIPMENT:window.KT_UNIVERSAL_EQUIPMENT,TAC_OPS:window.KT_TAC_OPS,CRIT_OPS:window.KT_CRIT_OPS,OPS_MAPS:window.KT_OPS_MAPS,APPROVED_OPS:window.KT_APPROVED_OPS};
 vm.createContext(box);
 const names=['ensureMatchTracker','saveMatchTracker','trackerTeamId','trackerSideName','trackerTeam','trackerLog','changeTrackerVP','changeTrackerCP','changeInitiativeCard','setTrackerInitiative','clearTurnMarks','nextTurningPoint','ensureMatchMission','missionSummary','rosterTeam','tacOpOptions','selectedTacOp','tacOpRevealed','setTacOp','chooseTacOp','revealTacOp','refreshTacOps','commitBattle'];
 const line=re=>code.match(re)[0].replace(/^(const|let) /,'var ');
 vm.runInContext([line(/const INITIATIVE_CARDS=.*;/),line(/const TAC_ARCHETYPES=.*;/),line(/const LEG_MARKS=.*;/),line(/const AOD_CHAPTER_TACTICS=.*;/),line(/const NOBZ_KUSTOM_RULES=.*;/)].join('\n')
  +'\nvar S={view:"match",myTeam:"wolf",enemyTeam:"aod",matchTracker:null},APP_VERSION="t",MISSION_KEY="m",ROSTER_KEY="r",matchMission=null,battleRoster=null,battleDraft=null,battleDraftTeams=null,battlePicker=null,battleEquipmentDraft=null,battleEquipmentOptionsDraft=null;\n'
  +names.map(n=>functionSource(n).replace(/^let /gm,'var ')).join('\n')+'\n'+fs.readFileSync(path.join(root,'sync.js'),'utf8').replace(/^(let|const) /gm,'var '),box);
 const run=src=>vm.runInContext(src,box);
 run(`syncRefresh=()=>{};syncSession={role:"${role}",code:"123456",token:"a",peerToken:"b",readyNo:0,playingNo:0,pending:null,peer:null,rev:${role==='host'?'{mission:1,turn:1}':'{mission:0,turn:0}'},shared:{mission:JSON.stringify(syncMissionState()),turn:""}}`);
 return {run,box,store,out:()=>{run('syncTrackShared()');return run('JSON.stringify(syncSnapshot())')},get:text=>{box.text=text;run('syncApplyState(JSON.parse(text))')}};
}
function syncExchange(a,b){for(let i=0;i<4;i++){b.get(a.out());a.get(b.out())}}
const syncRosterSource=(team,ops)=>`{myTeam:"${team}",enemyTeam:"aod",my:${JSON.stringify(ops)},enemy:null,weapons:{my:{"${ops[0]}#0":[0]},enemy:{}},marks:{my:{},enemy:{}},chapterTactics:{my:{},enemy:{}},kustom:{my:"",enemy:""},equipment:{my:["e:frost-weapons","ue:ladders"],enemy:[]},equipmentOptions:{my:{},enemy:{}}}`;

check('match sync reveals both rosters together and mirrors each side',()=>{
 const h=syncSandbox('host'),g=syncSandbox('guest');
 h.run('matchMission={zones:[OPS_MAPS[0].id],group:1,zone:OPS_MAPS[0].id,map:1,crit:CRIT_OPS[2][0]}');
 h.run(`syncSetReady(${syncRosterSource('wolf',['fenrisian-wolf','hunter'])},"trophies")`);
 assert.ok(!h.out().includes('fenrisian-wolf'),'a roster must stay secret until the opponent is ready');
 syncExchange(h,g);
 assert.equal(g.run('battleRoster'),null);assert.equal(g.run('syncSession.peer.readyNo'),1);
 assert.equal(g.run('missionSummary()'),h.run('missionSummary()'),'map and Crit Op are shared');
 g.run(`syncSetReady(${syncRosterSource('scout',['sergeant','warrior','warrior'])},"")`);
 syncExchange(h,g);
 for(const x of [h,g])assert.equal(x.run('syncSession.playingNo'),1);
 assert.equal(h.run('battleRoster.enemyTeam+battleRoster.enemy.join()'),'scoutsergeant,warrior,warrior');
 assert.equal(g.run('battleRoster.enemyTeam+battleRoster.enemy.join()'),'wolffenrisian-wolf,hunter');
 assert.equal(JSON.stringify(g.run('battleRoster.equipment')),'{"my":["ue:ladders"],"enemy":["e:frost-weapons","ue:ladders"]}'.replace('"my":["ue:ladders"]','"my":["e:frost-weapons","ue:ladders"]'));
 // each player writes only their own side
 h.run('changeTrackerVP("my",1);changeTrackerVP("my",1);changeTrackerVP("enemy",5)');g.run('changeTrackerCP("my",1);changeTrackerCP("enemy",1)');
 syncExchange(h,g);
 assert.deepEqual([h,g].map(x=>x.run('JSON.stringify(["my","enemy"].map(s=>[S.matchTracker.sides[s].vp,S.matchTracker.sides[s].cp]))')),['[[2,0],[0,1]]','[[0,1],[2,0]]']);
 assert.ok(g.run('S.matchTracker.log.some(e=>e.remote&&e.text==="敵方 VP +1 → 2")'));
 assert.equal(h.run('S.matchTracker.log.length'),g.run('S.matchTracker.log.length'));
 // shared turn state, seen from both sides; the guest's own once-per-turn marks are cleared too
 assert.deepEqual([h.run('S.matchTracker.initiative'),g.run('S.matchTracker.initiative')],['my','enemy']);
 g.run('S.matchTracker.sides.my.usedPloys=["x"];saveMatchTracker()');h.run('nextTurningPoint()');syncExchange(h,g);
 g.run('setTrackerInitiative("my")');syncExchange(h,g);
 assert.deepEqual([g.run('S.matchTracker.tp'),g.run('S.matchTracker.sides.my.usedPloys.length'),h.run('S.matchTracker.initiative')],[2,0,'enemy']);
 // nothing left to send: the phones must not keep answering each other
 const quiet=[h.out(),g.out()];syncExchange(h,g);assert.deepEqual([h.out(),g.out()],quiet);
});

check('match sync never sends the name of an unrevealed Tac Op',()=>{
 const h=syncSandbox('host'),g=syncSandbox('guest'),sent=[];
 const step=()=>{for(let i=0;i<3;i++){const a=h.out();sent.push(a);g.get(a);h.get(g.out())}};
 h.run(`syncSetReady(${syncRosterSource('wolf',['fenrisian-wolf'])},"trophies")`);step();
 g.run(`syncSetReady(${syncRosterSource('scout',['sergeant'])},"")`);step();
 assert.equal(h.run('S.matchTracker.sides.my.tacOp'),'trophies');
 assert.ok(sent.every(x=>!x.includes('trophies')&&!x.includes('戰利品')));
 assert.equal(g.run('S.matchTracker.sides.enemy.tacOpHidden'),true);
 g.run('chooseTacOp("enemy","flare-signal")');assert.equal(g.run('S.matchTracker.sides.enemy.tacOp'),'','only the owner may choose');
 h.run('revealTacOp("my")');step();
 assert.equal(g.run('tacOpRevealed("enemy")&&selectedTacOp("enemy")[4]'),'戰利品');
});

check('match sync ignores unknown or hostile values from the other phone',()=>{
 const h=syncSandbox('host'),g=syncSandbox('guest'),evil="x');alert(1);('";
 h.run(`syncSetReady(${syncRosterSource('wolf',['fenrisian-wolf'])},"")`);g.run(`syncSetReady(${syncRosterSource('scout',['sergeant'])},"")`);syncExchange(h,g);
 const msg=JSON.parse(g.out());
 Object.assign(msg.side,{vp:1e9,cp:-4,cards:{'重擲':'<b>'},usedPloys:[{},5],tacOp:evil});
 msg.log=[{id:evil,tp:1,text:'a'},{id:'1700000000000-abc',tp:'9',text:'<img src=x>',at:{}},null];
 msg.rosters[1].equipment=[evil,'ue:ladders'];msg.rosters[1].weapons={'sergeant#0':[0,99,evil],__proto__x:[1]};
 msg.mission={rev:99,zones:[evil],zone:'constructor',map:'length',crit:evil,group:9};msg.turn={rev:99,tp:77,initiative:evil};
 h.get(JSON.stringify(msg));
 const all=h.run('JSON.stringify([battleRoster,S.matchTracker,matchMission])');
 assert.ok(!all.includes('alert'),all.slice(0,300));
 assert.deepEqual(JSON.parse(h.run('JSON.stringify([S.matchTracker.sides.enemy.vp,S.matchTracker.sides.enemy.cp,S.matchTracker.tp,battleRoster.weapons.enemy,battleRoster.equipment.enemy])')),[99,0,1,{'sergeant#0':[0]},['ue:ladders']]);
 for(const team of ['constructor','__proto__','nobody',5])assert.equal(h.run(`syncCleanRoster({team:${JSON.stringify(team)},ops:["sergeant"]})`),null);
 assert.equal(h.run('syncCleanRoster({team:"scout",ops:["sergeant","ghost"]})'),null);
 for(const bad of ['{"type":"state"}','{"type":"state","side":null,"log":5,"rosters":[],"mission":[],"turn":"x"}'])h.get(bad);
});

check('sync scripts are cached offline and the service worker leaves other sites alone',()=>{
 const worker=fs.readFileSync(path.join(__dirname,'..','service-worker.js'),'utf8'),index=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
 for(const f of ['./sync.js','./vendor/peerjs.min.js'])assert.ok(worker.includes(`"${f}"`),f);
 assert.ok(index.indexOf('sync.js')<index.indexOf('src="app.js"'));
 assert.match(worker,/origin !== self\.location\.origin\) return/);
});

check('an abandoned sync room expires so the opponent side unlocks',()=>{
 for(const [hours,kept] of [[1,true],[13,false]]){
  const h=syncSandbox('host');
  h.run(`syncSession.playingNo=1;syncSession.usedAt=Date.now()-${hours}*3600000;syncSave();syncSession=null;syncConnect=()=>{};var location={hash:""},setInterval=()=>{};document.addEventListener=()=>{};window.addEventListener=()=>{};syncInit()`);
  assert.equal(h.run('syncLocked("enemy")'),kept,hours+'h');
  assert.equal(Boolean(h.store.ktSyncSession),kept);
 }
 assert.doesNotMatch(fs.readFileSync(path.join(__dirname,'..','sync.js'),'utf8').match(/SYNC_ID_PREFIX="([^"]*)"/)[1],/rule|finder|team|kt/i);
});

console.log(`\n${count} keyword regression checks passed`);
