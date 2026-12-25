let KEYWORDS=[], QUICK=[], TEAMS={}, UNIVERSAL_EQUIPMENT=[], TAC_OPS=[], CRIT_OPS=[], KILL_OP=null, APPROVED_OPS={flow:[],mapNote:""}, OPS_MAPS=[];
let KW={};
let TERM_INDEX={};

const LEGACY_TEAM=localStorage.getItem("ktTeam")||"pm";
const SAVED_MY_TEAM=localStorage.getItem("ktMyTeam")||LEGACY_TEAM;
const SAVED_ENEMY_TEAM=localStorage.getItem("ktEnemyTeam")||(SAVED_MY_TEAM==="aod"?"pm":"aod");
const SAVED_SIDE=localStorage.getItem("ktSide")==="enemy"?"enemy":"my";

const S={
  myTeam:SAVED_MY_TEAM,
  enemyTeam:SAVED_ENEMY_TEAM,
  side:SAVED_SIDE,
  team:LEGACY_TEAM,
  tab:"全部",
  view:"all",
  matchTab:"roster",
  globalFocusId:null,
  q:"",
  subtab:"全部",
  open:new Set(),
  flowOpen:new Set(),
  fav:new Set(JSON.parse(localStorage.getItem("ktFav")||"[]")),
  recentViewed:JSON.parse(localStorage.getItem("ktRecentViewed")||"[]"),
  matchTracker:JSON.parse(localStorage.getItem("ktMatchTracker")||'null')||{
    tp:1, initiative:"my",
    sides:{
      my:{cp:0,cards:{"重擲":0,"+1/-1":0,"+2/-2":0,"+3/-3":0},usedPloys:[],usedFirefightPloys:[],usedStrategicGambits:[]},
      enemy:{cp:0,cards:{"重擲":0,"+1/-1":0,"+2/-2":0,"+3/-3":0},usedPloys:[],usedFirefightPloys:[],usedStrategicGambits:[]}
    }, log:[]
  }
};


function equipmentNameByKey(teamId,key){
  const [kind,id]=key.split(":");
  if(kind==="ue"){
    const x=UNIVERSAL_EQUIPMENT.find(x=>x[0]===id);
    return x?x[1]:id;
  }
  const t=TEAMS[teamId];
  const x=(t?.equipment||[]).find(x=>x[0]===id);
  return x?x[1]:id;
}
function equipmentOptionTotal(counts){
  return Object.values(counts||{}).reduce((sum,n)=>sum+(Number(n)||0),0);
}
const EQUIPMENT_SELECTION_CONFIG={
  "ue:utility-grenades":{
    maxTotal:2,
    options:["煙霧手雷","震盪手雷"]
  },
  "ue:explosive-grenades":{
    maxTotal:2,
    options:["破片手雷","穿甲手雷"]
  },
  "wk:e:glyphs":{
    maxTotal:1,
    options:["WAAAGH!","毀滅"]
  }
};
const INITIATIVE_CARDS=["重擲","+1/-1","+2/-2","+3/-3"];
function ensureMatchTracker(){
  const m=S.matchTracker||(S.matchTracker={});
  m.tp=Math.min(4,Math.max(1,Number(m.tp)||1));
  if(!["my","enemy"].includes(m.initiative))m.initiative="my";
  if(!m.sides)m.sides={};
  ["my","enemy"].forEach(side=>{
    const x=m.sides[side]||(m.sides[side]={});
    x.cp=Math.max(0,Number(x.cp)||0);
    x.vp=Math.max(0,Number(x.vp)||0);
    if(!x.cards)x.cards={};
    INITIATIVE_CARDS.forEach(c=>x.cards[c]=Math.max(0,Number(x.cards[c])||0));
    if(!Array.isArray(x.usedPloys))x.usedPloys=[];
    if(!Array.isArray(x.usedFirefightPloys))x.usedFirefightPloys=[];
    if(!Array.isArray(x.usedStrategicGambits))x.usedStrategicGambits=[];
    if(typeof x.tacOp!=="string")x.tacOp="";
    x.tacOpRevealed=Boolean(x.tacOp&&x.tacOpRevealed);
    x.tacOpHidden=x.tacOpHidden===true;
  });
  if(!Array.isArray(m.log))m.log=[];
  m.log.forEach((e,i)=>{if(!e.id)e.id=`legacy-${i}-${e.tp||1}-${e.at||""}`});
  return m;
}
function saveMatchTracker(){ensureMatchTracker();localStorage.setItem("ktMatchTracker",JSON.stringify(S.matchTracker));syncPush()}
function trackerTeamId(side){return battleRoster?.[side+"Team"]||(side==="my"?S.myTeam:S.enemyTeam)}
function trackerSideName(side){return side==="my"?"我方":"敵方"}
function trackerTeam(side){return TEAMS[trackerTeamId(side)]}
function trackerLog(text){
  const m=ensureMatchTracker();
  m.log.unshift({id:`${Date.now()}-${Math.random().toString(36).slice(2,8)}`,tp:m.tp,text,at:new Date().toLocaleTimeString("zh-TW",{hour:"2-digit",minute:"2-digit"})});
}
function refreshMatchUI(){
  if(S.view==="match")renderMatchHub();
  else renderMatchTracker();
}
function removeMatchLog(id){
  const m=ensureMatchTracker();
  const index=m.log.findIndex(e=>e.id===id);
  if(index<0)return;
  const entry=m.log[index];
  if(entry.remote&&syncPlaying())return;
  if(!confirm(`移除這筆戰鬥紀錄？\n\nTP${entry.tp} · ${entry.text}`))return;
  m.log.splice(index,1);
  saveMatchTracker();refreshMatchUI();
}
function changeTrackerVP(side,delta){
  if(syncLocked(side))return;
  const m=ensureMatchTracker(),x=m.sides[side],old=x.vp;
  x.vp=Math.max(0,x.vp+delta);
  if(x.vp!==old)trackerLog(`${trackerSideName(side)} VP ${delta>0?"+":""}${delta} → ${x.vp}`);
  saveMatchTracker();refreshMatchUI();
}
function addManualMatchLog(){
  const input=document.querySelector("#manualMatchLog");
  const text=(input?.value||"").trim();
  if(!text)return;
  trackerLog(text);saveMatchTracker();renderMatchHub();
}
function changeTrackerCP(side,delta){
  if(syncLocked(side))return;
  const m=ensureMatchTracker(),x=m.sides[side],old=x.cp;
  x.cp=Math.max(0,x.cp+delta);
  if(x.cp!==old)trackerLog(`${trackerSideName(side)} CP ${delta>0?"+":""}${delta} → ${x.cp}`);
  saveMatchTracker();refreshMatchUI();
}
function hearthkynLuggerBonusEligible(side){
 return !!(battleRoster&&trackerTeamId(side)==="hs"&&Array.isArray(battleRoster[side])&&battleRoster[side].includes("lugger"));
}
function applyHearthkynLuggerCP(side){
 if(syncLocked(side))return;
 const m=ensureMatchTracker(),x=m.sides[side];
 if(m.tp!==1||!hearthkynLuggerBonusEligible(side)||x.hearthkynLuggerCPGranted)return;
 x.hearthkynLuggerCPGranted=true;
 x.cp+=1;
 trackerLog(`${trackerSideName(side)}爐心搬運士「裝備齊全」：首個戰略階段就緒步驟 +1 CP → ${x.cp}`);
 saveMatchTracker();refreshMatchUI();
}
function setTrackerInitiative(side){
  const m=ensureMatchTracker();
  if(m.initiative!==side){m.initiative=side;trackerLog(`${trackerSideName(side)}取得先手`)}
  saveMatchTracker();refreshMatchUI();
}
function changeInitiativeCard(side,card,delta){
  if(syncLocked(side))return;
  const m=ensureMatchTracker(),x=m.sides[side],old=x.cards[card]||0,next=Math.max(0,old+delta);
  if(next===old)return;
  x.cards[card]=next;
  trackerLog(delta>0?`${trackerSideName(side)}獲得先手卡：${card}`:`${trackerSideName(side)}使用先手卡：${card}`);
  saveMatchTracker();refreshMatchUI();
}
function toggleTrackerPloy(side,id,kind="戰略計謀"){
  if(syncLocked(side))return;
  const m=ensureMatchTracker(),x=m.sides[side],t=trackerTeam(side);
  if(!["戰略計謀","交戰計謀"].includes(kind))return;
  const ploy=[...(t?.ploys||[]),...(t?.ploys2||[])].find(p=>p[0]===id&&p[2]===kind);
  if(!ploy)return;
  const bucket=kind==="交戰計謀"?x.usedFirefightPloys:x.usedPloys;
  const at=bucket.indexOf(id);
  if(at>=0)bucket.splice(at,1);
  else{bucket.push(id);trackerLog(`${trackerSideName(side)}使用${kind}：${ploy[1]}`)}
  saveMatchTracker();refreshMatchUI();
}
function clearTurnMarks(x){
  x.usedPloys=[];x.usedFirefightPloys=[];x.usedStrategicGambits=x.usedStrategicGambits.filter(id=>id.endsWith(":battle"));
}
function nextTurningPoint(){
  const m=ensureMatchTracker();if(m.tp>=4)return;
  m.tp++;["my","enemy"].forEach(side=>clearTurnMarks(m.sides[side]));
  trackerLog(`進入 TP${m.tp}（已清除上一 TP 的戰略、交戰計謀及每 TP 戰略計劃使用標記）`);
  saveMatchTracker();refreshMatchUI();
}
function startNewMatch(){
  if(battleRoster||syncActive()){beginBattleSetup();return}
  if(!confirm("開始新對戰？將清除目前 TP、VP、CP、先手、先手卡、戰略計謀與戰鬥紀錄；雙方目前選擇的裝備會保留。"))return;
  S.matchTracker={tp:1,initiative:"my",sides:{my:{cp:0,vp:0,cards:{"重擲":0,"+1/-1":0,"+2/-2":0,"+3/-3":0},usedPloys:[],usedFirefightPloys:[],usedStrategicGambits:[]},enemy:{cp:0,vp:0,cards:{"重擲":0,"+1/-1":0,"+2/-2":0,"+3/-3":0},usedPloys:[],usedFirefightPloys:[],usedStrategicGambits:[]}},log:[]};
  saveMatchTracker();render();
}
function maybeStartNewMatchForTeamChange(){
  const m=ensureMatchTracker();
  const active=m.log.length||m.tp!==1||m.sides.my.cp||m.sides.enemy.cp||m.sides.my.vp||m.sides.enemy.vp;
  if(active&&confirm("已更換對戰小隊。要同時開始新對戰並清除上一局的 TP、VP、CP 與紀錄嗎？")){
    S.matchTracker={tp:1,initiative:"my",sides:{my:{cp:0,vp:0,cards:{"重擲":0,"+1/-1":0,"+2/-2":0,"+3/-3":0},usedPloys:[],usedFirefightPloys:[],usedStrategicGambits:[]},enemy:{cp:0,vp:0,cards:{"重擲":0,"+1/-1":0,"+2/-2":0,"+3/-3":0},usedPloys:[],usedFirefightPloys:[],usedStrategicGambits:[]}},log:[]};
    saveMatchTracker();
  }
}
function publicPloyDetail(button){
 const host=button.closest(".tracker-ploy-entry");
 if(!host)return;
 const panel=host.querySelector(".tracker-ploy-effect");
 const opening=panel.hidden;
 panel.hidden=!opening;
 button.setAttribute("aria-expanded",String(opening));
 button.textContent=opening?"收起效果":"查看效果";
}
function trackerPloyRows(side,kind){
 const t=trackerTeam(side),x=ensureMatchTracker().sides[side];
 const all=[...(t?.ploys||[]),...(t?.ploys2||[])];
 const rows=all.filter(p=>p[2]===kind);
 return rows.map(p=>{
  const strategic=kind==="戰略計謀";
  const used=(strategic?x.usedPloys:x.usedFirefightPloys).includes(p[0]);
  const opts=kind==="交戰計謀"?choiceOptionsFor(trackerTeamId(side),"ploy2",p[0]):null;
  const body=opts
   ? `<div class="body">在一名己方瘟疫戰士特工的激活或反應期間、其執行一次行動之前或之後使用。選擇一個效果：</div>${choiceOptionList(opts,`public-ploy2:${side}:${p[0]}`)}`
   :markedProse(p[3],`public-ploy:${side}:${p[0]}`);
  return `<div class="tracker-ploy-entry">
   <div class="tracker-ploy-line">
    <button type="button" class="tracker-ploy ${used?"used":""}" aria-pressed="${used}" onclick="toggleTrackerPloy('${side}','${esc(p[0])}','${kind}')">${used?"✓ ":""}${esc(p[1])}</button>
    <button type="button" class="tracker-ploy-view" aria-expanded="false" onclick="publicPloyDetail(this)">查看效果</button>
   </div>
   <div class="tracker-ploy-effect" hidden>${body}</div>
  </div>`;
 }).join("")||'<span class="tracker-empty">此小隊沒有相關計謀資料</span>';
}
function teamStrategicGambits(team,side){
 const selectedOps=battleRoster?.[side];
 const selectedEquipment=battleRoster?.equipment?.[side];
 const rows=[];
 const isGambit=text=>/戰略計劃|戰略賭注|Strategic Gambit/i.test(text||"");
 const add=(id,name,body,source)=>{
  if(!isGambit(body))return;
  const onceBattle=/每場戰鬥限一次|每場限一次|每局限一次/.test(body);
  // "Twice per battle" gambits get two marks that both persist for the whole battle.
  if(/每場戰鬥限兩次/.test(body))for(const n of [1,2])rows.push({id:`${id}:use${n}`,name:`${name}・第 ${n} 次`,body,source,onceBattle:true});
  else rows.push({id,name,body,source,onceBattle});
 };
 (team?.rules||[]).forEach(r=>add(`rule:${r[0]}`,r[1],r[2],"小隊規則"));
 (team?.operatives||[]).filter(op=>Array.isArray(selectedOps)&&selectedOps.includes(op.id)).forEach(op=>(op.abilities||[]).forEach((a,i)=>add(`operative:${op.id}:${i}`,a[0],a[1],op.name)));
 (team?.equipment||[]).filter(e=>Array.isArray(selectedEquipment)&&selectedEquipment.includes(`e:${e[0]}`)).forEach(e=>add(`equipment:${e[0]}`,e[1],e[2],"小隊裝備"));
 return rows;
}
function toggleStrategicGambit(side,id){
 if(syncLocked(side))return;
 const m=ensureMatchTracker(),x=m.sides[side];
 const gambit=teamStrategicGambits(trackerTeam(side),side).find(g=>g.id===id);
 if(!gambit)return;
 const key=id+(gambit.onceBattle?":battle":":tp");
 const index=x.usedStrategicGambits.indexOf(key);
 if(index>=0)x.usedStrategicGambits.splice(index,1);
 else{x.usedStrategicGambits.push(key);trackerLog(`${trackerSideName(side)}使用戰略計劃：${gambit.name}`)}
 saveMatchTracker();refreshMatchUI();
}
function trackerStrategicGambitRows(side){
 const x=ensureMatchTracker().sides[side];
 const gambits=teamStrategicGambits(trackerTeam(side),side);
 if(!gambits.length)return '<span class="tracker-empty">此小隊沒有已收錄的專屬戰略計劃</span>';
 return gambits.map(g=>{
  const key=g.id+(g.onceBattle?":battle":":tp");
  const used=x.usedStrategicGambits.includes(key);
  return `<div class="tracker-ploy-entry"><div class="tracker-ploy-line">
   <button type="button" class="tracker-ploy ${used?"used":""}" aria-pressed="${used}" onclick="toggleStrategicGambit('${side}','${esc(g.id)}')">${used?"✓ ":""}${esc(g.name)}</button>
   <button type="button" class="tracker-ploy-view" aria-expanded="false" onclick="publicPloyDetail(this)">查看效果</button>
   </div><small class="tracker-gambit-source">${esc(g.source)} · ${g.onceBattle?"每場戰鬥使用標記":"本 TP 使用標記"}</small>
   <div class="tracker-ploy-effect" hidden>${markedProse(g.body,`public-gambit:${side}:${g.id}`)}</div></div>`;
 }).join("");
}
function trackerSidePanel(side){
  const m=ensureMatchTracker(),x=m.sides[side],t=trackerTeam(side);
  const cards=INITIATIVE_CARDS.map(c=>`<div class="tracker-card-row"><span>${esc(c)}</span><div class="tracker-stepper"><button onclick="changeInitiativeCard('${side}','${c}',-1)" ${x.cards[c]?"":"disabled"}>−</button><b>${x.cards[c]}</b><button onclick="changeInitiativeCard('${side}','${c}',1)">＋</button></div></div>`).join("");
  return `<section class="tracker-side ${m.initiative===side?"initiative":""}" data-side="${side}">
    <div class="tracker-side-head"><div><b>${trackerSideName(side)} · ${esc(t?.name||"")}</b><small>${m.initiative===side?"先手":"非先手"}${syncLocked(side)?" · 由對手更新":""}</small></div><button class="tracker-init" onclick="setTrackerInitiative('${side}')">設為先手</button></div>
    <div class="tracker-cp tracker-vp"><span>VP</span><button onclick="changeTrackerVP('${side}',-1)" ${x.vp?"":"disabled"}>−</button><b>${x.vp}</b><button onclick="changeTrackerVP('${side}',1)">＋</button></div>
    <div class="tracker-cp"><span>CP</span><button onclick="changeTrackerCP('${side}',-1)" ${x.cp?"":"disabled"}>−</button><b>${x.cp}</b><button onclick="changeTrackerCP('${side}',1)">＋</button></div>
    ${hearthkynLuggerBonusEligible(side)?`<div class="tracker-lugger-bonus"><span>搬運士 · 裝備齊全（首個戰略階段就緒步驟）</span><button type="button" onclick="applyHearthkynLuggerCP('${side}')" ${m.tp!==1||x.hearthkynLuggerCPGranted?"disabled":""}>${x.hearthkynLuggerCPGranted?"✓ 已領取 +1 CP":m.tp!==1?"已過 TP1，無法補領":"領取 +1 CP"}</button></div>`:""}
    <details class="tracker-detail" open><summary>Tac Op</summary>${publicTacOp(side)}</details>
    <details class="tracker-detail" open><summary>先手卡</summary>${cards}</details>
    <details class="tracker-detail" open><summary>本 TP 戰略計謀</summary><div class="tracker-ploys">${trackerPloyRows(side,"戰略計謀")}</div></details>
    <details class="tracker-detail" open><summary>小隊專屬戰略計劃</summary><div class="tracker-ploys">${trackerStrategicGambitRows(side)}</div></details>
    <details class="tracker-detail" open><summary>交戰計謀</summary><div class="tracker-ploys">${trackerPloyRows(side,"交戰計謀")}</div></details>
  </section>`;
}
function renderMatchTracker(){
  const root=document.querySelector("#matchTracker");if(!root)return;
  const panelWasOpen=root.querySelector(".match-tracker-panel")?.open??false;
  const historyWasOpen=root.querySelector(".tracker-history")?.open??false;
  const m=ensureMatchTracker();
  const logs=m.log.slice(0,20).map(e=>`<div class="tracker-log-row"><span>TP${e.tp}</span><div>${esc(e.text)}</div><small>${esc(e.at||"")}</small></div>`).join("");
  root.innerHTML=`<details class="match-tracker-panel" ${panelWasOpen?"open":""}>
    <summary><span><b>對戰公開資訊</b><small>TP${m.tp} · ${trackerSideName(m.initiative)}先手</small></span><span class="tracker-summary-cp">我 ${m.sides.my.cp}CP ／ 敵 ${m.sides.enemy.cp}CP</span></summary>
    <div class="tracker-toolbar"><div class="tracker-tp"><b>TP ${m.tp}</b><button onclick="nextTurningPoint()" ${m.tp>=4?"disabled":""}>下一轉折點 →</button></div><button class="tracker-reset" onclick="startNewMatch()">開始新對戰</button></div>
    <div class="tracker-sides">${trackerSidePanel("my")}${trackerSidePanel("enemy")}</div>
    <details class="tracker-history" ${historyWasOpen?"open":""}><summary>本局紀錄 <span>${m.log.length}</span></summary><div class="tracker-log">${logs||'<div class="tracker-empty">尚無紀錄</div>'}</div></details>
  </details>`;
  syncLockControls(root);
}

const NAV_GROUPS={
  all:{
    "全部":[],
    "核心規則":["核心","武器規則"],
    "Approved Ops 2026":["對戰流程","Crit Ops","Kill Op","Tac Ops","地圖"],
    "裝備":["通用裝備","陣營裝備"],
    "小隊":["小隊資訊","陣營規則","戰略計謀","交戰計謀","特工"]
  },
  team:{
    "全部":[],
    "規則":["小隊資訊","陣營規則"],
    "計謀":["戰略計謀","交戰計謀"],
    "Tac Ops":["Tac Ops"],
    "裝備":["通用裝備","陣營裝備"],
    "特工":["特工"]
  }
};
const esc=s=>String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));
const match=(o,q)=>!q||JSON.stringify(o).toLowerCase().includes(q.toLowerCase().trim());
const team=()=>TEAMS[S.team];
const normalizeSearch=s=>String(s??"").toLowerCase().trim().replace(/\s+/g," ");
function itemTitle(item){
  const m=String(item.html||"").match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
  return m?m[1].replace(/<[^>]+>/g," ").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g," ").trim():item.kind;
}
function itemSource(item){
  const factionKinds=new Set(["小隊資訊","陣營規則","戰略計謀","交戰計謀","Tac Ops","陣營裝備","特工"]);
  return factionKinds.has(item.kind)?`${team().name} · ${item.kind}`:item.kind;
}
function searchRank(item,q){
  const needle=normalizeSearch(q); if(!needle)return 0;
  const title=normalizeSearch(itemTitle(item));
  const source=normalizeSearch(item._teamName?`${item._teamName} · ${item.kind}`:itemSource(item));
  const raw=normalizeSearch(JSON.stringify(item.s));
  if(title===needle)return 400;
  if(title.startsWith(needle))return 320;
  if(title.includes(needle))return 260;
  if(source.includes(needle))return 190;
  // Array data usually keeps English name / keywords near the front, so reward early matches.
  const early=normalizeSearch(Array.isArray(item.s)?item.s.slice(0,3).join(" "):"");
  if(early.includes(needle))return 160;
  if(raw.includes(needle))return 100;
  return -1;
}
function rememberViewed(id,title,source){
  if(!id||!title)return;
  const entry={id,title,source,team:S.team,side:S.side};
  S.recentViewed=[entry,...S.recentViewed.filter(x=>!(x.id===id&&x.team===S.team))].slice(0,6);
  localStorage.setItem("ktRecentViewed",JSON.stringify(S.recentViewed));
  renderRecentViewed();
}
function renderRecentViewed(){
  const root=document.querySelector("#recentViewed"); if(!root)return;
  if(!S.recentViewed.length){root.innerHTML="";root.classList.add("empty-recent");return;}
  root.classList.remove("empty-recent");
  root.innerHTML=`<span>最近查看</span>${S.recentViewed.map((x,i)=>`<button onclick="openRecentViewed(${i})" title="${esc(x.source||'')}">${esc(x.title)}</button>`).join("")}`;
}
function openRecentViewed(index){
  const x=S.recentViewed[index]; if(!x)return;
  if(x.side==="enemy"||x.side==="my") setActiveSide(x.side,{resetOpen:false});
  S.view="all"; S.tab="全部"; S.subtab="全部"; S.q=x.title;
  document.querySelector("#q").value=S.q;
  document.querySelectorAll(".nav").forEach(b=>b.classList.toggle("on",b.dataset.view==="all"));
  render();
}

function loadData(){
  QUICK = window.KT_CORE_RULES || [];
  KEYWORDS = window.KT_WEAPON_RULES || [];
  UNIVERSAL_EQUIPMENT = window.KT_UNIVERSAL_EQUIPMENT || [];
  TAC_OPS = window.KT_TAC_OPS || [];
  CRIT_OPS = window.KT_CRIT_OPS || [];
  KILL_OP = window.KT_KILL_OP || null;
  APPROVED_OPS = window.KT_APPROVED_OPS || APPROVED_OPS;
  OPS_MAPS = window.KT_OPS_MAPS || [];
  if (!window.KT_UNIVERSAL_EQUIPMENT) console.error("Universal equipment data script did not load.");
  TEAMS = {
    pm: window.KT_PLAGUE_MARINES,
    aod: window.KT_ANGELS_OF_DEATH,
    wk: window.KT_WRECKA_KREW,
    mw: window.KT_MURDERWING,
    leg: window.KT_LEGIONARY,
    dw: window.KT_DEATHWATCH,
    ci: window.KT_CELESTIAN_INSIDIANTS,
    cc: window.KT_CANOPTEK_CIRCLE,
    ks: window.KT_KASRKIN,
    rav: window.KT_RAVENERS,
    xv26: window.KT_XV26,
    gm: window.KT_GOREMONGERS,
    hs: window.KT_HEARTHKYN_SALVAGERS,
    lotd: window.KT_LEGION_OF_THE_DAMNED,
    nobz: window.KT_NOBZ_MOB,
    spectre: window.KT_SPECTRE_SQUAD,
    aquilon: window.KT_TEMPESTUS_AQUILONS,
    scout: window.KT_SCOUT_SQUAD,
    wolf: window.KT_WOLF_SCOUTS
  };
  if (!TEAMS.pm || !TEAMS.aod || !TEAMS.wk || !TEAMS.mw || !TEAMS.leg || !TEAMS.dw || !TEAMS.ci || !TEAMS.cc || !TEAMS.ks || !TEAMS.rav || !TEAMS.xv26 || !TEAMS.gm || !TEAMS.hs || !TEAMS.lotd || !TEAMS.nobz || !TEAMS.spectre || !TEAMS.aquilon || !TEAMS.scout || !TEAMS.wolf) {
    throw new Error("Team data scripts did not load.");
  }
  KW = Object.fromEntries(KEYWORDS.map(x=>[x[0],{id:x[0],name:x[1],en:x[2],text:x[3]}]));

  // Terms that can be opened directly from faction-rule / ploy / equipment prose.
  // Weapon-rule terminology comes from KT_WEAPON_RULES; core aliases point to KT_CORE_RULES.
  TERM_INDEX = {};
  const addTerm=(label,title,text,source)=>{
    if(!TERM_INDEX[label]) TERM_INDEX[label]={label,title,text,source};
  };
  KEYWORDS.forEach(x=>{
    const base=x[1].replace(/\s+x(?:\+)?$/,"").replace(/\s+5\+$/,"");
    addTerm(base,x[1],x[3],"武器規則");
  });
}

function star(id){
  const fid=S.team+":"+id;
  return `<button class="star ${S.fav.has(fid)?"on":""}" onclick="fav('${id}','${S.team}')">★</button>`;
}

const ruleId=r=>Array.isArray(r)?r[0]:r;
const ruleLabel=r=>Array.isArray(r)?r[1]:(KW[ruleId(r)]?.name||"");
const ruleEn=r=>Array.isArray(r)&&r[2]?r[2]:(KW[ruleId(r)]?.en||"");
const isFactionWeaponRule=id=>Boolean((team().weaponRules||{})[id]||(team().factionWeaponRuleIds||[]).includes(id));
const factionRuleStar=id=>isFactionWeaponRule(id)?`<span class="faction-rule-star" aria-label="陣營專用規則">*</span>`:"";
function chip(rule,instance){
  const id=ruleId(rule),k=KW[id];
  if(!k)return "";
  // Weapon rule chips use the same local explanation interaction in all
  // dictionary cards, including profiles nested inside another explanation.
  return `<button type="button" class="chip dictionary-local-chip" data-keyword-id="${esc(id)}" aria-expanded="false" onclick="toggleDictionaryWeaponRule(this)">${factionRuleStar(id)}${esc(ruleLabel(rule))} · ${esc(ruleEn(rule))}</button>`;
}
function chipExplain(rules,instances){
  // Local chip explanations are inserted on demand; no render-time state.
  return "";
}
function toggleDictionaryWeaponRule(button){
  const weapon=button.closest(".weapon, .weapon-profile-inline, .reference-local-profile");
  if(!weapon)return;
  const id=button.dataset.keywordId||"";
  const rule=id==="range"?{name:"範圍（Range）",en:"Range",text:"這項武器只能以指定距離內的有效目標為射擊對象。距離以武器資料標示的吋數為準。"}:KW[id];
  if(!rule)return;
  const old=weapon.querySelector(":scope > .dictionary-local-rule-explanation");
  const wasOpen=button.getAttribute("aria-expanded")==="true";
  weapon.querySelectorAll(".dictionary-local-chip").forEach(chip=>{
    chip.setAttribute("aria-expanded","false");chip.classList.remove("open");
  });
  if(old)old.remove();
  if(wasOpen)return;
  const panel=document.createElement("div");
  panel.className="inline prose-inline dictionary-local-rule-explanation";
  panel.innerHTML=`<div class="term-source">武器規則</div><b>${esc(rule.name)}</b>${rule.en?` <span class="meta term-en">${esc(rule.en)}</span>`:""}：${esc(rule.text)}`;
  weapon.append(panel);
  button.setAttribute("aria-expanded","true");button.classList.add("open");
}

function markedProse(text,scope){
  const src=String(text??"");
  const rx=/\[\[((?:wp:)?[a-z0-9-]+)\|([^\]]+)\]\]/g;
  let out="",last=0,n=0,m;
  const refs=[];
  while((m=rx.exec(src))){
    out+=esc(src.slice(last,m.index));
    const rawId=m[1],label=m[2];
    if(rawId.startsWith("wp:")){
      const id=rawId.slice(3),profile=(window.KT_WEAPON_PROFILES||{})[id];
      if(profile){
        const instance=`weapon-profile:${scope}:${n++}:${id}`;
        const open=S.open.has(S.team+":"+instance);
        const local=/^(ability|ploy|ploy2|rule|dictionary|public-ploy|public-ploy2|public-gambit):/.test(scope);
        out+=local
          ? `<button type="button" class="term-link weapon-profile-link reference-local-keyword" data-keyword-id="wp:${esc(id)}" aria-expanded="false" onclick="toggleReferenceKeyword(this)">${esc(label)}</button>`
          : `<button class="term-link weapon-profile-link ${open?"open":""}" onclick="openRule('${instance}')">${esc(label)}</button>`;
        refs.push({kind:"weapon-profile",id,instance});
      }else out+=esc(label);
    }else{
      const id=rawId,k=KW[id];
      if(k){
        const instance=`term:${scope}:${n++}:${id}`;
        const open=S.open.has(S.team+":"+instance);
        // Abilities and ploys can expand ordinary keywords locally, without
        // replacing the entire reference page. Weapon profiles retain their
        // existing nested-rule interaction.
        const local=/^(ability|ploy|ploy2|rule|dictionary|public-ploy|public-ploy2|public-gambit):/.test(scope);
        out+=local
          ? `<button type="button" class="term-link reference-local-keyword" data-keyword-id="${esc(id)}" aria-expanded="false" onclick="toggleReferenceKeyword(this)">${esc(label)}</button>`
          : `<button class="term-link ${open?"open":""}" onclick="openRule('${instance}')">${esc(label)}</button>`;
        refs.push({kind:"weapon-rule",id,instance});
      }else out+=esc(label);
    }
    last=rx.lastIndex;
  }
  out+=esc(src.slice(last));
  // Preserve authored line breaks in rule prose after escaping/link expansion.
  out=out.replace(/\n/g,"<br>");
  let explain="";
  const localScope=/^(ability|ploy|ploy2|rule|dictionary|public-ploy|public-ploy2|public-gambit):/.test(scope);
  const selectedRef=localScope?null:
    refs.find(ref=>ref.kind!=="weapon-profile"&&S.open.has(S.team+":"+ref.instance))
    ||refs.find(ref=>S.open.has(S.team+":"+ref.instance));
  for(const ref of selectedRef?[selectedRef]:[]){
    if(ref.kind==="weapon-profile"){
      const p=(window.KT_WEAPON_PROFILES||{})[ref.id];
      if(p){
        const instances=(p.rules||[]).map((rule,ki)=>`wp:${ref.id}:k:${ki}:${ruleId(rule)}`);
        explain=`<div class="inline prose-inline weapon-profile-inline">
          <div class="term-source">武器資料</div>
          <div class="weapon-head">
            <span class="weapon-name">${esc(p.name)}${p.en?` <span class="meta term-en">${esc(p.en)}</span>`:""}</span>
            <span class="stats">攻擊 ${esc(p.atk)} · 命中 ${esc(p.hit)} · 傷害 ${esc(p.dmg)}</span>
          </div>
          <div class="chips">${(p.rules||[]).map((rule,ki)=>chip(rule,instances[ki])).join("")}</div>
          ${chipExplain(p.rules||[],instances)}
        </div>`;
      }
    }else{
      const k=KW[ref.id];
      if(k)explain=`<div class="inline prose-inline"><div class="term-source">武器規則</div><b>${esc(k.name)}</b>：${esc(k.text)}</div>`;
    }
    break;
  }
  return `<div class="body">${out}</div>${explain}`;
}


function ruleOptionGrid(options,scope="rule-option"){
  return `<div class="rule-option-list">${(options||[]).map((opt,i)=>{
    const [name,effect]=opt;
    return `<section class="rule-option-row"><div class="rule-option-name">${esc(name)}</div><div class="rule-option-effect">${markedProse(effect,`${scope}:${i}`)}</div></section>`;
  }).join("")}</div>`;
}

// Present existing grenade prose as labeled sections; no new data model.
function utilityGrenadeSections(text,scope){
 const parts=String(text||"").split(/【([^】]+)】/);
 if(parts.length<3)return markedProse(text,scope);
 let html=parts[0].trim()?`<div class="grenade-section-text">${markedProse(parts[0].trim(),`${scope}:intro`)}</div>`:"";
 for(let i=1;i+1<parts.length;i+=2){
  const label=parts[i],body=parts[i+1].trim();
  html+=`<div class="grenade-section"><div class="grenade-section-label">${esc(label)}</div><div class="grenade-section-text">${markedProse(body,`${scope}:section:${i}`)}</div></div>`;
 }
 return `<div class="grenade-sections">${html}</div>`;
}
function utilityGrenadeColumns(){
  const opts=window.KT_UTILITY_GRENADE_OPTIONS||[];
  return `<div class="grenade-columns">${opts.map((g,i)=>`
    <section class="grenade-column">
      <div class="grenade-head"><b>${esc(g[0])}</b><span>${esc(g[1])}</span></div>
      ${utilityGrenadeSections(g[2],`utility-grenade:${i}`)}
    </section>`).join("")}</div>`;
}

// Shared explosive-grenade weapon profiles for dictionary and pre-battle equipment.
// The profiles are sourced from the existing official-data option entries; do not
// duplicate stats or rules in the UI.
function explosiveGrenadeProfiles(){
 const entries=(window.KT_CHOICE_OPTIONS||{})["all:equipment:explosive-grenades"]||[];
 return entries.map((entry,index)=>{
  const source=String(entry[1]||"");
  const field=name=>{const match=source.match(new RegExp(name+"\\s*([0-9]+(?:\\/[0-9]+)?\\+?)"));return match?match[1]:"—";};
  const rules=[...source.matchAll(/\[\[([a-z0-9-]+)\|([^\]]+)\]\]/g)].map(m=>[m[1],m[2]]);
  return {index,name:entry[0],atk:field("攻擊"),hit:field("命中"),dmg:field("傷害"),rules,range:'6"'};
 });
}
function explosiveGrenadeCards(scope="dictionary"){
 const dictionary=scope==="dictionary";
 return `<div class="equipment-grenade-weapons">${explosiveGrenadeProfiles().map(p=>{
  const instances=p.rules.map((r,i)=>`explosive-grenade:${p.index}:k:${i}:${ruleId(r)}`);
  const ruleButtons=p.rules.map((r,i)=>{
   if(dictionary)return chip(r,instances[i]);
   const id=ruleId(r),k=KW[id];
   return k?`<button type="button" class="chip battle-equipment-keyword" data-keyword-id="${esc(id)}" aria-expanded="false" onclick="toggleBattleEquipmentKeyword(this)">${esc(ruleLabel(r))}${ruleEn(r)?` · ${esc(ruleEn(r))}`:""}</button>`:"";
  }).join("");
  return `<div class="weapon equipment-weapon weapon-ranged"><div class="weapon-head"><span class="weapon-name"><span class="weapon-type ranged">遠程</span>${esc(p.name)}</span><span class="stats">攻擊 ${esc(p.atk)} · 命中 ${esc(p.hit)} · 傷害 ${esc(p.dmg)}</span></div><div class="chips"><button type="button" class="chip equipment-range-chip dictionary-local-chip" data-keyword-id="range" aria-expanded="false" onclick="toggleDictionaryWeaponRule(this)">範圍 ${esc(p.range)}</button>${ruleButtons}</div>${dictionary?chipExplain(p.rules,instances):""}</div>`;
 }).join("")}</div>`;
}
// One equipment-description renderer shared by dictionary and match setup.
// Uses the existing team/universal data, choice options, weapon profiles and CSS.
function localizeBattleEquipmentKeywords(html){
 // Replace dictionary full-page handlers with local handlers in battle setup.
 // Match actual HTML attributes; do not escape regex tokens twice.
 return html.replace(/<button\b([^>]*?)\bonclick="openRule\('([^']+)'\)"([^>]*)>/g,(full,before,instance,after)=>{
  const rawId=instance.split(":").pop();
  const profile=instance.startsWith("weapon-profile:");
  const id=profile?"wp:"+rawId:rawId;
  if(!(profile?(window.KT_WEAPON_PROFILES||{})[rawId]:KW[rawId]))return full;
  const attrs=before+after;
  const classes=attrs.match(/\bclass="([^"]*)"/);
  const updated=classes?attrs.replace(/\bclass="[^"]*"/,`class="${classes[1]} battle-equipment-keyword"`):`${attrs} class="battle-equipment-keyword"`;
  return `<button${updated} data-keyword-id="${esc(id)}" aria-expanded="false" onclick="toggleBattleEquipmentKeyword(this)">`;
 });
}
function sharedEquipmentDescription(kind,id,teamId,scope){
 const dictionaryMarkup=()=>{
 if(kind==="ue"){
  const x=UNIVERSAL_EQUIPMENT.find(v=>v[0]===id);
  if(!x)return "";
  return markedProse(x[4],`${scope}:universal:${id}`)
   +(id==="utility-grenades"?utilityGrenadeColumns():"")
   +(id==="explosive-grenades"?explosiveGrenadeCards("dictionary"):"");
 }
 const t=TEAMS[teamId],x=t?.equipment?.find(v=>v[0]===id);
 if(!x)return "";
 const choices=choiceOptionsFor(teamId,"equipment",id);
 if(choices){
  const intro=x[2].split("選擇：")[0].trim();
  return `<div class="body">${esc(intro)} 選擇一個效果：</div>${choiceOptionList(choices,`${scope}:equipment-choice:${id}`)}`;
 }
 if(teamId==="pm"&&id==="grenades"){
  const profile=(window.KT_WEAPON_PROFILES||{})["pm-plague-grenade"];
  if(profile){
   const instances=(profile.rules||[]).map((rule,i)=>`${scope}:equipwp:${id}:k:${i}:${ruleId(rule)}`);
   return `<div class="weapon equipment-weapon weapon-ranged"><div class="weapon-head"><span class="weapon-name"><span class="weapon-type ranged">${esc(profile.type||"遠程")}</span>${esc(profile.name)}${profile.en?` <span class="meta term-en">${esc(profile.en)}</span>`:""}</span><span class="stats">攻擊 ${esc(profile.atk)} · 命中 ${esc(profile.hit)} · 傷害 ${esc(profile.dmg)}</span></div><div class="chips">${(profile.rules||[]).map((rule,i)=>chip(rule,instances[i])).join("")}</div>${chipExplain(profile.rules||[],instances)}<div class="equipment-weapon-note">整場戰鬥不能使用超過兩次。</div></div>`;
  }
 }
 return markedProse(x[2],`${scope}:equip:${id}`);
 };
 const markup=dictionaryMarkup();
 return scope.startsWith("battle:")?localizeBattleEquipmentKeywords(markup):markup;
}
function choiceOptionList(options,scope="choice"){
  return `<div class="choice-option-list">${(options||[]).map((o,i)=>`
    <section class="choice-option-row">
      <div class="choice-option-title">${esc(o[0])}</div>
      ${markedProse(o[1],`${scope}:${i}`)}
    </section>`).join("")}</div>`;
}
function choiceOptionsFor(teamId,kind,id){
  const db=window.KT_CHOICE_OPTIONS||{};
  return db[`${teamId}:${kind}:${id}`]||db[`all:${kind}:${id}`]||null;
}

function opCard(op){
  return `<div class="card">${star("op:"+op.id)}
    <div class="op-title-row">
      <div class="op-title-text">
        <h3>${esc(op.name)}</h3>
        <div class="meta operative-meta">
          <div class="operative-type">${(op.keywords||[op.role,team().name]).map(esc).join(" · ")}</div>
          ${S.team==="leg"?`<div class="operative-keyword-note">可選關鍵字：戰前選擇恐虐、納垢、色孽、奸奇或無分之一；邪焰侍僧不能選恐虐。</div>`:""}
          ${op.stats?`<div class="operative-stats">${esc(op.stats)}</div>`:""}
        </div>
      </div>
      <div class="op-title-mini" style="background-image:url('${op.image}')"></div>
    </div>
    ${op.loadout?`<div class="ability operative-loadout"><b>武器選擇</b><div>${esc(op.loadout)}</div></div>`:""}
    ${(op.abilities||[]).map((a,ai)=>`<div class="ability"><b>${esc(a[0])}</b>${markedProse(a[1],`ability:${op.id}:${ai}`)}</div>`).join("")}
    ${(op.weapons||[]).map((w,wi)=>`<div class="weapon weapon-${w[1]==="近戰"?"melee":"ranged"}">
      <div class="weapon-head">
        <span class="weapon-name"><span class="weapon-type ${w[1]==="近戰"?"melee":"ranged"}">${esc(w[1])}</span>${esc(w[0])}</span>
        <span class="stats">攻擊 ${w[2]} · 命中 ${w[3]} · 傷害 ${w[4]}</span>
      </div>
      ${(()=>{
        const instances=w[5].map((rule,ki)=>`op:${op.id}:w:${wi}:k:${ki}:${ruleId(rule)}`);
        const customIds=w[6]||[];
        const customInstances=customIds.map((id,ki)=>`op:${op.id}:w:${wi}:custom:${ki}:${id}`);
        const customRules=team().weaponRules||{};
        const weaponKeywords=team().weaponKeywords||{};
        const profileRule=id=>customRules[id]||weaponKeywords[id];
        const profileType=id=>customRules[id]?"陣營專用規則":weaponKeywords[id]?"武器關鍵字":"";
        const customChips=customIds.map((id,ki)=>{
          const rule=profileRule(id);
          if(!rule)return "";
          const k=S.team+":"+customInstances[ki];
          return `<button class="chip custom-rule ${S.open.has(k)?"open":""}" onclick="openRule('${customInstances[ki]}','${S.team}')">${factionRuleStar(id)}${esc(rule[0])} · ${esc(rule[1])}</button>`;
        }).join("");
        const customExplain=customIds.map((id,ki)=>{
          const rule=profileRule(id);
          const k=S.team+":"+customInstances[ki];
          return rule&&S.open.has(k)?`<div class="inline"><span class="term-source">${esc(profileType(id))}</span><b>${esc(rule[0])} · ${esc(rule[1])}</b>：${esc(rule[2])}</div>`:"";
        }).join("");
        return `<div class="chips">${w[5].map((rule,ki)=>chip(rule,instances[ki])).join("")}${customChips}</div>${chipExplain(w[5],instances)}${customExplain}`;
      })()}
    </div>`).join("")}
  </div>`;
}

// Schematic maps: units are inches; pieces are [letter, x, y, rotation, 1 = under / 2 = on Vantage].
function opsMapSvg(z,index){
  const m=z.maps[index],{w,h}=z,horizontal=m.dir==="h";
  const depth=z.dz[horizontal?0:1],across=horizontal?h:w;
  const strip=(from,size,cls)=>horizontal?`<rect class="${cls}" x="0" y="${from}" width="${w}" height="${size}"/>`:`<rect class="${cls}" x="${from}" y="0" width="${size}" height="${h}"/>`;
  const near=m.flip?"orange":"blue",far=m.flip?"blue":"orange";
  let out=strip(0,across/2,"om-"+near)+strip(across/2,across/2,"om-"+far)+strip(0,depth,`om-${near} om-drop`)+strip(across-depth,depth,`om-${far} om-drop`);
  const node=n=>z.grid?z.grid[0]+z.grid[1]*n:n;
  let grid="";
  for(let n=z.grid?0:1;node(n)<w;n++)grid+=`M${node(n)} 0V${h}`;
  for(let n=z.grid?0:1;node(n)<h;n++)grid+=`M0 ${node(n)}H${w}`;
  out+=`<path class="om-grid" d="${grid}"/><path class="om-centre" d="${horizontal?`M0 ${h/2}H${w}`:`M${w/2} 0V${h}`}"/><circle class="om-dot" cx="${w/2}" cy="${h/2}" r=".18"/>`;
  const labels=[];
  const label=(text,x,y,cls="")=>labels.push(`<text class="${cls}" x="${x}" y="${y}">${esc(text)}</text>`);
  const posts=new Map();
  (m.walls||[]).forEach(([name,a,b,c,d,face])=>{
    const x1=node(a),y1=node(b),x2=node(c),y2=node(d),vertical=a===c;
    out+=`<path class="om-line" d="M${x1} ${y1}L${x2} ${y2}"/>`;
    if(face)out+=`<path class="om-face" d="${vertical?`M${x1+face*.32} ${y1+.8}V${y2-.8}`:`M${x1+.8} ${y1+face*.32}H${x2-.8}`}"/>`;
    [[a,b],[c,d]].forEach(p=>posts.set(p.join(),p));
    // Put the wall name on the side without an access-point marker or warrior face.
    const mx=(x1+x2)/2,my=(y1+y2)/2,gap=vertical?.85:.65;
    const joins=side=>m.walls.some(([,p,q,s,t])=>[[p,q,s,t],[s,t,p,q]].some(([u,v,o,k])=>u===(a+c)/2&&v===(b+d)/2&&Math.sign(vertical?o-u:k-v)===side));
    const busy=side=>face===side||joins(side)||(m.hatches||[]).some(([hx,hy])=>vertical?Math.abs(hx-mx-side*gap)<.8&&Math.abs(hy-my)<1.4:Math.abs(hy-my-side*gap)<.8&&Math.abs(hx-mx)<1.6);
    const side=busy(1)?-1:1;
    label(name,+(mx+(vertical?side*gap:0)).toFixed(2),+(my+(vertical?0:side*gap)).toFixed(2),"om-wall-name");
  });
  const ends=new Set((m.ends||[]).map(p=>p.join()));
  posts.forEach((p,key)=>{
    const x=node(p[0]),y=node(p[1]);
    out+=`<rect class="om-wall" x="${x-.5}" y="${y-.5}" width="1" height="1"/>`+(ends.has(key)?`<path class="om-end" d="M${x-.4} ${y-.4}l.8 .8m0 -.8l-.8 .8"/>`:"");
  });
  (m.hatches||[]).forEach(([x,y,v])=>{out+=`<path class="om-hatch" transform="translate(${x} ${y})${v?" rotate(90)":""}" d="M-.83 0l.25 -.27h1.16l.25 .27l-.25 .27h-1.16z"/>`});
  const shape=s=>s[0]==="c"?`<circle class="om-floor" cx="${s[1]}" cy="${s[2]}" r="${s[3]}"/>`:s[0]==="d"?`<polyline class="om-door" points="${s[1]}"/>`:`<polygon class="${s[0]==="w"?"om-wall":"om-floor"}" points="${s[1]}"/>`;
  [...m.pieces].sort((a,b)=>(a[4]||0)-(b[4]||0)).forEach(([name,x,y,r,under])=>{
    out+=`<g class="om-piece ${under===1?"om-under":under===2?"om-top":""}" transform="translate(${x} ${y})${r?` rotate(${r})`:""}">${z.shapes[name].map(shape).join("")}</g>`;
    // Labels sit on the piece's floor, not its bounding-box centre, but stay upright.
    const [dx,dy]=z.at?.[name]||[0,0],t=r*Math.PI/180;
    label(z.id==="hivesprawl"?name[0]:name,+(x+dx*Math.cos(t)-dy*Math.sin(t)).toFixed(2),+(y+dx*Math.sin(t)+dy*Math.cos(t)).toFixed(2));
  });
  const objectives=m.obj.map(([x,y,under])=>`<g class="om-obj ${under?"om-under":""}"><circle cx="${x}" cy="${y}" r=".8"/><circle cx="${x}" cy="${y}" r=".3"/></g>`).join("");
  return `<svg class="ops-map" viewBox="-.1 -.1 ${w+.2} ${h+.2}" role="img" aria-label="${esc(z.zh)}地圖 ${index+1} 示意圖">${out}${objectives}${labels.join("")}</svg>`;
}
function opsMapView(z,index){
  const m=z.maps[index],url="https://wahapedia.ru/kill-team3/img/maps/cards/"+z.file.replace("#",index+1);
  const symbols=["藍／橘：雙方領地（深色為部署區）","橘圈：目標標識（白虛線框：位於制高地形下方）"];
  if(m.walls)symbols.push("灰菱形：訪問點位置","綠虛線：戰士造型面","×：牆端");
  else if(z.id!=="hivesprawl")symbols.push("白粗虛線：門","白細虛線框：位於制高地形下方的地形");
  return `${opsMapSvg(z,index)}${m.note?`<div class="ops-map-note">${esc(m.note)}</div>`:""}<div class="ops-map-legend">${z.legend.map(x=>`<span><b>${esc(x[0])}</b> ${esc(x[1])}</span>`).join("")}</div><div class="ops-map-legend">${symbols.map(x=>`<span>${x}</span>`).join("")}</div><a class="ops-map-link" href="${url}" target="_blank" rel="noopener noreferrer">查看地圖 ${index+1} 原圖（Wahapedia，需連線）↗</a>`;
}
function opsTerrainCard(z){
  const id="ao:terrain:"+z.id;
  return `<div class="card">${star(id)}<h3>${esc(z.zh)}地形規則</h3><div class="meta">${esc(z.en)} · Terrain Rules</div><div class="body">${z.terrain.map(([code,zh,en,rules])=>`<div class="ops-terrain"><b>${code?esc(code)+"　":""}${esc(zh)}</b> <span class="meta">${esc(en)}</span><ul>${rules.map(x=>`<li>${esc(x)}</li>`).join("")}</ul></div>`).join("")}<div class="rule-supplement">天花板、封閉、不重要、暴露等類型的說明，請見「核心規則」或搜尋「地形類型」。</div></div></div>`;
}
function critOpContent(x){
  return `<h3>${esc(x[2])} <span class="meta">${esc(x[1])}</span></h3><div class="meta">Crit Op${x[3]!=="—"?" · "+esc(x[3]):""}</div><div class="body"><b>規則／行動：</b>${esc(x[4])}<br><br><b>得分：</b>${esc(x[5])}</div>`;
}
function showOpsMap(button,index){
  const card=button.closest(".ops-map-card"),z=OPS_MAPS.find(x=>x.id===card?.dataset.opsZone);
  if(!z)return;
  card.querySelectorAll(".ops-map-tabs button").forEach((b,i)=>{b.classList.toggle("on",i===index);b.setAttribute("aria-pressed",String(i===index))});
  card.querySelector(".ops-map-view").innerHTML=opsMapView(z,index);
}

// Tac Op archetypes each kill team may choose from.
const TAC_ARCHETYPES={"pm":["seek","security"],"aod":["seek","security"],"wk":["security","seek"],"mw":["recon","seek"],"leg":["security","seek"],"dw":["seek","security"],"ci":["security","seek"],"cc":["recon","security"],"ks":["security","seek"],"rav":["infiltration","seek"],"xv26":["recon","infiltration"],"gm":["recon","seek"],"hs":["recon","security"],"lotd":["seek","security"],"nobz":["seek","security"],"spectre":["infiltration","recon"],"aquilon":["recon","seek"],"scout":["infiltration","recon"],"wolf":["recon","seek"]};
function tacOpContent(x){
 return `<b>揭示：</b>${esc(x[6])}<br><br>${x[7]!=="—"?`<b>規則／行動：</b>${esc(x[7])}<br><br>`:""}<b>得分：</b>${esc(x[8])}${x[9]?`<div class="rule-supplement"><b>規則補充</b><br>${esc(x[9])}</div>`:""}`;
}
function items(){
  const a=[],t=team();
  if(t.composition) a.push({
    kind:"小隊資訊",id:"info:composition",s:["小隊組成",t.composition],
    html:`<div class="card">${star("info:composition")}<h3>小隊組成</h3><div class="meta">${esc(t.name)} · 編成條件</div><div class="body composition-body">${esc(t.composition).replace(/\n/g,"<br>")}</div></div>`
  });
  if(t.archetypes) a.push({
    kind:"小隊資訊",id:"info:archetypes",s:["任務原型",...t.archetypes],
    html:`<div class="card">${star("info:archetypes")}<h3>任務原型</h3><div class="meta">${esc(t.name)} · Archetypes</div><div class="body">可使用：${t.archetypes.map(esc).join("、")}。原型會在特定任務包（例如 Approved Ops）中使用，實際使用方式依該任務流程決定。</div></div>`
  });
  QUICK.forEach(x=>a.push({kind:"核心",id:"q:"+x[0],s:x,html:`<div class="card">${star("q:"+x[0])}<h3>${esc(x[1])}${x[3]?` <span class="meta term-en">${esc(x[3])}</span>`:""}</h3><div class="meta">核心規則</div><div class="body">${esc(x[2]).replace(/\n/g,"<br>")}</div></div>`}));
  const factionOnlyWeaponRuleIds=new Set(Object.values(TEAMS).flatMap(t=>t?.factionWeaponRuleIds||[]));
  KEYWORDS.filter(x=>!factionOnlyWeaponRuleIds.has(x[0])).forEach(x=>a.push({kind:"武器規則",id:"k:"+x[0],s:x,html:`<div class="card">${star("k:"+x[0])}<h3>${esc(x[1])} <span class="meta">${esc(x[2])}</span></h3><div class="body">${esc(x[3])}</div></div>`}));
  if(APPROVED_OPS.flow?.length){
    const steps=APPROVED_OPS.flow.map((x,i)=>`<div class="approved-step"><span class="approved-step-num">${i+1}</span><div><b>${esc(x[0])}</b><div>${esc(x[1])}</div></div></div>`).join("");
    a.push({kind:"對戰流程",id:"ao:game-sequence",s:APPROVED_OPS.flow,html:`<div class="card">${star("ao:game-sequence")}<h3>Approved Ops 2026 對戰流程</h3><div class="meta">Game Sequence · 桌邊速查</div><div class="body approved-flow">${steps}</div></div>`});
  }
  if(OPS_MAPS.length){
    a.push({kind:"地圖",id:"ao:maps",s:["可用地圖","Recommended Terrain Layouts",APPROVED_OPS.mapNote],html:`<div class="card">${star("ao:maps")}<h3>Approved Ops 2026 可用地圖</h3><div class="meta">Recommended Terrain Layouts</div><div class="body">${OPS_MAPS.map(z=>`${esc(z.zh)} ${z.maps.length} 張`).join("、")}。<div class="rule-supplement"><b>地圖說明</b><br>${esc(APPROVED_OPS.mapNote)}</div></div></div>`});
    OPS_MAPS.filter(z=>z.terrain).forEach(z=>a.push({kind:"地圖",id:"ao:terrain:"+z.id,s:[z.zh,z.en,"地形規則",...z.terrain.flat(2)],html:opsTerrainCard(z)}));
    OPS_MAPS.forEach(z=>a.push({kind:"地圖",id:"ao:map:"+z.id,s:[z.zh,z.en,...z.legend.map(x=>x[1])],html:`<div class="card ops-map-card" data-ops-zone="${esc(z.id)}">${star("ao:map:"+z.id)}<h3>${esc(z.zh)} <span class="meta">${esc(z.en)}</span></h3><div class="meta">Approved Ops 2026 · ${z.maps.length} 張配置</div><div class="ops-map-tabs" role="group" aria-label="選擇地圖">${z.maps.map((_,i)=>`<button type="button" class="${i?"":"on"}" aria-pressed="${!i}" onclick="showOpsMap(this,${i})">地圖 ${i+1}</button>`).join("")}</div><div class="ops-map-view">${opsMapView(z,0)}</div></div>`}));
  }
  CRIT_OPS.forEach(x=>a.push({kind:"Crit Ops",id:"co:"+x[0],s:x,html:`<div class="card">${star("co:"+x[0])}${critOpContent(x)}</div>`}));
  if(KILL_OP){
    const rows=KILL_OP.table.map(r=>`<tr><td>${r[0]}</td>${r.slice(1).map(v=>`<td>${v}</td>`).join("")}</tr>`).join("");
    a.push({kind:"Kill Op",id:"ko:kill-op",s:KILL_OP,html:`<div class="card">${star("ko:kill-op")}<h3>${esc(KILL_OP.zh)} <span class="meta">${esc(KILL_OP.title)}</span></h3><div class="body">${esc(KILL_OP.body)}<div class="kill-table-wrap"><table class="kill-table"><thead><tr><th>敵方起始特工</th><th>等級 1</th><th>2</th><th>3</th><th>4</th><th>5</th></tr></thead><tbody>${rows}</tbody></table></div><div class="rule-supplement"><b>規則補充</b><br>${esc(KILL_OP.note)}</div></div></div>`});
  }
  const allowedTac=S.view==="team"?(TAC_ARCHETYPES[S.team]||[]):["recon","security","seek","infiltration"];
  TAC_OPS.filter(x=>allowedTac.includes(x[0])).forEach(x=>a.push({kind:"Tac Ops",id:"to:"+x[3],s:x,html:`<div class="card">${star("to:"+x[3])}<h3>${esc(x[4])} <span class="meta">${esc(x[5])}</span></h3><div class="meta">${esc(x[1])} · Tac Op</div><div class="body">${tacOpContent(x)}</div></div>`}));
  UNIVERSAL_EQUIPMENT.forEach(x=>a.push({kind:"通用裝備",id:"ue:"+x[0],s:x,html:`<div class="card equipment-card">${star("ue:"+x[0])}<div class="equipment-card-head"><h3>${esc((x[3]?x[3]+" ":"")+x[1])}</h3></div><div class="meta">${esc(x[2])} · 通用裝備</div>${sharedEquipmentDescription("ue",x[0],S.team,"dictionary")}</div>`}));
  t.rules.forEach(x=>{
    const body=(x[0]==="chapter-tactics" && t.chapterTactics)
      ? `<div class="body"><div class="chapter-tactics-intro">${esc(x[2].split("\n◆")[0])}</div>${ruleOptionGrid(t.chapterTactics,"chapter-tactics")}</div>`
      : markedProse(x[2],`rule:${x[0]}`);
    a.push({kind:"陣營規則",id:"r:"+x[0],s:x,html:`<div class="card">${star("r:"+x[0])}<h3>${esc(x[1])}</h3><div class="meta">${esc(t.name)} · 陣營規則</div>${body}</div>`});
  });
  t.ploys.forEach(x=>{
    const kind=x[2]==="交戰計謀"?"交戰計謀":"戰略計謀";
    a.push({kind,id:"p:"+x[0],s:x,html:`<div class="card">${star("p:"+x[0])}<h3>${esc(x[1])}</h3><div class="meta">${esc(t.name)} · ${esc(x[2])}</div>${markedProse(x[3],`ploy:${x[0]}`)}</div>`});
  });
  if(t.ploys2) t.ploys2.forEach(x=>{const opts=choiceOptionsFor(S.team,"ploy2",x[0]);a.push({kind:"交戰計謀",id:"p2:"+x[0],s:x,html:`<div class="card">${star("p2:"+x[0])}<h3>${esc(x[1])}</h3><div class="meta">${esc(t.name)} · ${esc(x[2])}</div>${opts?`<div class="body">在一名己方瘟疫戰士特工的激活或反應期間、其執行一次行動之前或之後使用。選擇一個效果：</div>${choiceOptionList(opts,`ploy2-choice:${x[0]}`)}`:markedProse(x[3],`ploy2:${x[0]}`)}</div>`})});
  t.equipment.forEach(x=>{
    const content=sharedEquipmentDescription("e",x[0],S.team,"dictionary");
    a.push({kind:"陣營裝備",id:"e:"+x[0],s:x,html:`<div class="card equipment-card">${star("e:"+x[0])}<div class="equipment-card-head"><h3>${esc(x[1])}</h3></div><div class="meta">${esc(t.name)} · 陣營裝備</div>${content}</div>`});
  });
  t.operatives.forEach(o=>a.push({kind:"特工",id:"op:"+o.id,s:o,html:opCard(o)}));
  return a;
}


const CORE_BY_ID=()=>Object.fromEntries(QUICK.map(x=>[x[0],x]));
let FLOW_RULE_SEQ=0;
let FLOW_RULE_REFS=[];
function flowRule(id,label){
  const r=CORE_BY_ID()[id];
  if(!r)return esc(label||id);
  const instance=`flow-rule:${id}:${FLOW_RULE_SEQ++}`;
  const open=S.open.has(S.team+":"+instance);
  FLOW_RULE_REFS.push({id,instance});
  return `<button class="flow-rule-link ${open?"open":""}" type="button" data-flow-kind="rule" data-flow-id="${esc(id)}" aria-expanded="false" onclick="toggleFlowKeyword(this)">${esc(label||r[1])}</button>`;
}

const FLOW_TERMS={
  "kill-team":["殺戮小隊","本場戰鬥使用的特工編成。每支小隊都有自己的選人限制。"],
  "killzone":["殺戮區","進行戰鬥的遊戲區域，包含地形、目標標識與雙方特工。"],
  "crit-op":["Crit Op","主要任務目標之一，通常圍繞任務中的目標標識取得 VP。"],
  "kill-op":["Kill Op","透過殘廢敵方特工取得 VP 的任務目標。"],
  "tac-op":["Tac Op","依殺戮小隊可用的任務原型秘密選擇的戰術任務。"],
  "primary-op":["Primary Op","第 1 轉折點秘密選擇 Crit Op、Kill Op 或 Tac Op 其中一項。戰鬥結束時公開，並依該項已取得的 VP 追加分數。"],
  "vp":["VP／勝利點數","Victory Points。用來決定戰鬥勝負的分數；Approved Ops 2026 中 Crit Op、Kill Op、Tac Op 各自有取得上限。"],
  "cp":["CP／指揮點數","Command Points。主要用來使用戰略計謀與交戰計謀。"],
  "initiative":["先手權","決定戰略階段與交戰階段中由哪位玩家先開始處理相關步驟。"],
  "initiative-card":["先手調整卡","Approved Ops 2026 用來調整後續先手骰結果的卡片。"],
  "deployment-zone":["部署區","戰鬥開始時部署己方特工的指定區域。"],
  "archetype":["任務原型","決定一支殺戮小隊可以選擇哪些 Tac Op 的分類。"],
  "operative":["特工","殺戮小隊中的單個模型／作戰單位。"],
  "apl":["APL","行動點數上限。特工激活時通常依 APL 決定可花費多少 AP 執行行動。"],
  "tp":["TP／轉折點","Turning Point。一場戰鬥通常進行 4 個轉折點，每個轉折點包含戰略階段與交戰階段。"]
};
let FLOW_TERM_SEQ=0;
let FLOW_TERM_REFS=[];
function flowTerm(id,label){
  const t=FLOW_TERMS[id];
  if(!t)return esc(label||id);
  const instance=`flow-term:${id}:${FLOW_TERM_SEQ++}`;
  const open=S.open.has(S.team+":"+instance);
  FLOW_TERM_REFS.push({id,instance});
  return `<button class="flow-rule-link flow-keyword ${open?"open":""}" type="button" data-flow-kind="term" data-flow-id="${esc(id)}" aria-expanded="false" onclick="toggleFlowKeyword(this)">${esc(label||t[0])}</button>`;
}
function toggleFlowKeyword(button){
  // Flow glossary uses the same QUICK and FLOW_TERMS data as before, but
  // updates only its own step, preserving scroll and open accordion cards.
  const step=button.closest(".flow-step");
  if(!step)return;
  const wasOpen=button.getAttribute("aria-expanded")==="true";
  step.querySelectorAll("[data-flow-kind]").forEach(b=>{
    b.setAttribute("aria-expanded","false");b.classList.remove("open");
  });
  step.querySelectorAll(".flow-step-explain").forEach(n=>n.remove());
  if(wasOpen)return;
  const id=button.dataset.flowId,kind=button.dataset.flowKind;
  let html="";
  if(kind==="term"){
    const t=FLOW_TERMS[id];if(!t)return;
    html=`<span class="term-source">流程關鍵字</span><b>${esc(t[0])}</b>：${esc(t[1])}`;
  }else{
    const r=CORE_BY_ID()[id];if(!r)return;
    html=`<span class="term-source">核心規則</span><b>${esc(r[1])}</b>${r[3]?` <span class="meta term-en">${esc(r[3])}</span>`:""}：${esc(r[2])}`;
  }
  button.setAttribute("aria-expanded","true");button.classList.add("open");
  const panel=document.createElement("div");
  panel.className="inline flow-inline flow-step-explain";
  panel.innerHTML=html;
  const target=button.closest("p")||button.parentElement;
  target.insertAdjacentElement("afterend",panel);
}
function flowTermExplain(refs){
  for(const ref of refs){
    if(S.open.has(S.team+":"+ref.instance)){
      const t=FLOW_TERMS[ref.id];
      return `<div class="inline flow-inline flow-step-explain"><span class="term-source">流程關鍵字</span><b>${esc(t[0])}</b>：${esc(t[1])}</div>`;
    }
  }
  return "";
}
function flowStep(n,title,bodyFactory){
  FLOW_TERM_REFS=[];
  FLOW_RULE_REFS=[];
  const titleHtml=typeof title==="function"?title():title;
  const body=typeof bodyFactory==="function"?bodyFactory():bodyFactory;
  const termRefs=[...FLOW_TERM_REFS],ruleRefs=[...FLOW_RULE_REFS];
  let explain="";
  for(const ref of [...termRefs,...ruleRefs]){
    if(!S.open.has(S.team+":"+ref.instance))continue;
    if(ref.instance.startsWith("flow-term:")){
      const t=FLOW_TERMS[ref.id];
      explain=`<div class="inline flow-inline flow-step-explain"><span class="term-source">流程關鍵字</span><b>${esc(t[0])}</b>：${esc(t[1])}</div>`;
    }else{
      const r=CORE_BY_ID()[ref.id];
      explain=`<div class="inline flow-inline flow-step-explain"><span class="term-source">核心規則</span><b>${esc(r[1])}</b>${r[3]?` <span class="meta term-en">${esc(r[3])}</span>`:""}：${esc(r[2])}</div>`;
    }
    break;
  }
  return `<div class="flow-step"><span class="flow-num">${n}</span><div><b>${titleHtml}</b><p>${body}</p>${explain}</div></div>`;
}
function flowSection(id,title,sub,bodyFactory){
  const k=S.team+":flow:"+id,o=S.flowOpen.has(k);
  const body=typeof bodyFactory==="function"?bodyFactory():bodyFactory;
  return `<section class="flow-card ${o?"open":""}">
    <button class="flow-head" onclick="toggleFlow('${id}')">
      <span><b>${title}</b><small>${sub}</small></span><span class="flow-chevron">${o?"−":"＋"}</span>
    </button>
    ${o?`<div class="flow-body">${body}</div>`:""}
  </section>`;
}
function renderFlow(){
  FLOW_TERM_SEQ=0;
  FLOW_RULE_SEQ=0;
  const setup=flowSection("ao-setup","1. 設置戰鬥","Approved Ops 2026 · 開始選人前",
    ()=>flowStep("1","選擇殺戮小隊",()=>`${flowTerm("kill-team","殺戮小隊")}：雙方確認本場使用的小隊。`)+
    flowStep("2","設置殺戮區",()=>`決定${flowTerm("killzone","殺戮區")}並設置地形，確認各地形的類型與規則。`)+
    flowStep("3",()=>`決定共同的 ${flowTerm("crit-op","Crit Op")}`,()=>`設置任務要求的目標標識。除 Bheta-Decima 外，目標標識通常設置在${flowTerm("killzone","殺戮區")}地面。`)+
    flowStep("4","擲骰決定初始先手權",()=>`勝者決定誰擁有${flowTerm("initiative","先手權")}。`)+
    flowStep("5","選擇部署區",()=>`有${flowTerm("initiative","先手權")}的玩家選擇${flowTerm("deployment-zone","部署區")}；另一位玩家取得另一部署區，並獲得「重擲先手」卡。`)
  );
  const select=flowSection("ao-select","2. 選擇特工與裝備","雙方秘密選擇，再同時公開",
    ()=>flowStep("1","秘密選擇特工","依目前小隊的編成規則選擇本場出戰特工，雙方同時公開。")+
    flowStep("2","秘密選擇最多 4 項裝備","每個裝備選項每位玩家最多選一次，雙方同時公開。")+
    flowStep("3",()=>`各獲得 ${flowTerm("cp","2CP")}`,()=>`這是戰前取得的 ${flowTerm("cp","CP")}；進入第 1 ${flowTerm("tp","轉折點")}後還會依戰略階段規則取得 CP。`)+
    flowStep("4",()=>`秘密選擇 1 個 ${flowTerm("tac-op","Tac Op")}`,()=>`從小隊可使用的${flowTerm("archetype","任務原型")}中選擇。<span class="flow-team-note">目前小隊：${esc(team().name)} · ${esc((team().archetypes||[]).join("／"))}</span>`)
  );
  const deploy=flowSection("ao-deploy","3. 部署","先放戰前裝備，再部署特工",
    ()=>flowStep("1","交替設置戰前裝備","由有先手權的玩家開始，一次設置一件需要在戰鬥前放置的裝備，例如梯子。")+
    flowStep("2","交替部署約三分之一的小隊","每次設置小隊總人數的三分之一，向上取整；由有先手權的玩家開始。")+
    flowStep("3",()=>`完全位於自己的${flowTerm("deployment-zone","部署區")}`,()=>`部署的${flowTerm("operative","特工")}必須完全位於己方${flowTerm("deployment-zone","部署區")}。`)+
    flowStep("4","所有部署特工給予隱匿命令",()=>`${flowRule("conceal","隱匿命令")}`)
  );
  const play=flowSection("ao-play","4. 進行戰鬥","TP1 → TP4 都重複這個大循環",
    ()=>flowStep("1","每個轉折點先決定先手權","雙方擲 D6；平手時不重擲，依目前先手權判定。可依 Approved Ops 2026 的先手卡流程調整結果。")+
    flowStep("2","決定先手權並處理先手卡","擲骰勝者決定誰有先手權。第 1～3 轉折點，擲骰的敗者取得與目前轉折點數字相同的先手調整卡；第 4 轉折點不取得。")+
    flowStep("3",()=>`第 1 轉折點：秘密選 ${flowTerm("primary-op","Primary Op")}`,()=>`在戰略博弈時，從 ${flowTerm("crit-op","Crit Op")}／${flowTerm("kill-op","Kill Op")}／${flowTerm("tac-op","Tac Op")} 三者秘密選一個作為 ${flowTerm("primary-op","Primary Op")}，戰鬥結束才公開。`)+
    flowStep("4","進入戰略階段",()=>`${flowRule("strategy-phase","戰略階段")}`)+
    flowStep("5","進入交戰階段",()=>`${flowRule("firefight-phase","交戰階段")}　需要逐名操作時可看下方「激活一名特工」。`)+
    flowStep("6",()=>`結算本轉折點可得的 ${flowTerm("vp","VP")}`,()=>`依 ${flowTerm("crit-op","Crit Op")}、${flowTerm("kill-op","Kill Op")}、${flowTerm("tac-op","Tac Op")} 的各自條件與時點結算；每一種 Op 整場最多取得 ${flowTerm("vp","6VP")}。`)+
    flowStep("7","完成 TP4 後結束戰鬥","若尚未到 TP4，進入下一轉折點並再次從決定先手權開始。")
  );
  const endBattle=flowSection("ao-end","5. 戰鬥結束與計分","完成第 4 轉折點後",
    ()=>flowStep("1","戰鬥在 4 個轉折點後結束","若一方已沒有特工留在殺戮區，但尚未完成第 4 轉折點，另一方繼續完成剩餘轉折點。")+
    flowStep("2",()=>`同時公開 ${flowTerm("primary-op","Primary Op")}`,()=>`額外取得該 Op 已得 ${flowTerm("vp","VP")} 的一半，向上取整。`)+
    flowStep("3",()=>`比較總 ${flowTerm("vp","VP")}`,()=>`${flowTerm("vp","VP")} 較高者獲勝；相同則平手。`)
  );
  const activation=flowSection("activation","激活一名特工","交戰階段中的常用子流程",
    ()=>flowStep("1","選擇一名就緒特工",()=>`${flowRule("ready-expended","就緒／待機")}`)+
    flowStep("2","決定／確認命令",()=>`${flowRule("engage","交戰命令")} ${flowRule("conceal","隱匿命令")}`)+
    flowStep("3",()=>`依 ${flowTerm("apl","APL")} 執行行動`,()=>`常用：${flowRule("reposition","轉移")} ${flowRule("dash","衝刺")} ${flowRule("shoot","射擊")} ${flowRule("charge","衝鋒")} ${flowRule("fight","近戰")} ${flowRule("fall-back","後撤")}`)+
    flowStep("4","進入待機","完成這名特工的激活，接著通常由對手激活。")
  );
  const shooting=flowSection("shooting","射擊流程","從選目標到結算傷害",
    ()=>flowStep("1","選擇遠程武器與有效目標",()=>`${flowRule("valid-target","有效目標")} ${flowRule("visible","可見")} ${flowRule("cover","掩護")}`)+
    flowStep("2","攻擊方擲攻擊骰","依武器「攻擊」擲骰，達到「命中」即成功；6 通常是關鍵成功。")+
    flowStep("3","防禦方擲 3 枚防禦骰","達到「豁免」即成功；目標有掩護時可直接保留 1 枚普通成功。")+
    flowStep("4","防禦方抵擋攻擊骰",()=>`${flowRule("shoot-blocking","查看射擊抵擋")}`)+
    flowStep("5","結算未被抵擋的傷害",()=>`${flowRule("damage","傷害／受創／殘廢")}`)
  );
  const fight=flowSection("fight","近戰流程","出擊與格擋的順序",
    ()=>flowStep("1","選擇控制範圍內的敵方特工",()=>`${flowRule("control-range","控制範圍")}`)+
    flowStep("2","雙方選近戰武器並擲攻擊骰","各自保留普通成功與關鍵成功。")+
    flowStep("3","攻擊方先開始結算","雙方輪流選擇一枚成功進行「出擊」或「格擋」。")+
    flowStep("4","出擊或格擋",()=>`${flowRule("fight-blocking","查看近戰格擋")}`)+
    flowStep("5","一方沒有成功後","另一方結算所有剩餘成功。")
  );
  const counter=flowSection("ending","反應檢查","輪到你，但己方已沒有就緒特工",
    ()=>flowStep("1","確認己方所有特工都已待機","如果仍有就緒特工，正常激活該特工。")+
    flowStep("2","對手是否仍有就緒特工？","若有，檢查是否符合反應條件。")+
    flowStep("3","進行反應",()=>`${flowRule("counteract","查看反應規則")}`)+
    flowStep("4","雙方都沒有就緒特工","交戰階段結束。")
  );
  document.querySelector("#content").innerHTML=`<div class="flow-page">
    <div class="flow-hero"><div class="flow-eyebrow">APPROVED OPS 2026 · 完整遊戲流程</div><h2>從設置到結算一路照著走</h2><p>上半部是完整對戰順序；下半部保留遊戲中的常用子流程。目前版本沒有舊版的 Scouting Step。</p></div>
    <div class="flow-timeline"><span>設置戰鬥</span><i>›</i><span>選特工</span><i>›</i><span>部署</span><i>›</i><span>TP1–4</span><i>›</i><span>結算</span></div>
    <div class="flow-section-label">完整遊戲流程</div>
    <div class="flow-list">${setup}${select}${deploy}${play}${endBattle}</div>
    <div class="flow-section-label">遊戲中常用流程</div>
    <div class="flow-quick"><button onclick="toggleFlow('shooting')">🎯 射擊</button><button onclick="toggleFlow('fight')">⚔️ 近戰</button><button onclick="toggleFlow('activation')">👤 激活</button><button onclick="toggleFlow('ending')">↻ 反應</button></div>
    <div class="flow-list">${activation}${shooting}${fight}${counter}</div>
  </div>`;
}
function toggleFlow(id){
  const k=S.team+":flow:"+id;
  if(S.flowOpen.has(k)) S.flowOpen.delete(k);
  else { S.flowOpen.clear(); S.flowOpen.add(k); }
  S.open.clear();
  render();
}

function openMatchEquipment(side,key){
 const teamId=trackerTeamId(side);
 const [kind,id]=key.split(":");
 const host=document.querySelector(`.match-equipment-side[data-side="${side}"]`);
 if(!host)return;
 const old=host.querySelector(".match-equipment-rule-panel");
 const wasOpen=old?.dataset.key===key;
 old?.remove();
 host.querySelectorAll(".match-equipment-item").forEach(b=>b.setAttribute("aria-expanded","false"));
 if(wasOpen)return;
 const button=[...host.querySelectorAll(".match-equipment-item")].find(b=>b.dataset.key===key);
 const panel=document.createElement("div");
 panel.className="match-equipment-rule-panel battle-equipment-detail battle-equipment-entry";
 panel.dataset.key=key;
 panel.innerHTML=`<h4>${esc(equipmentNameByKey(teamId,key))}</h4><div>${localizeBattleEquipmentKeywords(sharedEquipmentDescription(kind,id,teamId,`battle:${side}`))}</div>`;
 if(button){button.insertAdjacentElement("afterend",panel);button.setAttribute("aria-expanded","true");}
 else host.querySelector(".match-equipment-items")?.append(panel);
}
function matchEquipmentOptionSummary(side,key){
 const counts=battleRoster?.equipmentOptions?.[side]?.[key]||{};
 const selected=Object.entries(counts).filter(([,qty])=>Number(qty)>0)
  .map(([name,qty])=>`${name} ×${qty}`);
 return selected.length?` <small>（${esc(selected.join("、"))}）</small>`:"";
}
function matchEquipmentSide(side){
  const teamId=trackerTeamId(side);
  const t=TEAMS[teamId];
  const bucket=battleRoster?.equipment?.[side]||[];
  const items=bucket.map(key=>`<button class="match-equipment-item" data-key="${esc(key)}" aria-expanded="false" onclick="openMatchEquipment('${side}','${key}')"><span>${esc(equipmentNameByKey(teamId,key))}${matchEquipmentOptionSummary(side,key)}</span><small>查看規則 ›</small></button>`).join("");
  return `<section class="match-equipment-side" data-side="${side}"><h3>${trackerSideName(side)} · ${esc(t?.name||"")}</h3><small>已選 ${bucket.length} 件裝備</small><div class="match-equipment-items">${items||'<div class="match-equipment-empty">尚未選擇裝備</div>'}</div></section>`;
}
function setMatchTab(tab){
  if(!["roster","mission","log","equipment","public"].includes(tab))return;
  S.matchTab=tab;
  renderMatchHub();
}

// Map and Crit Op for the match, drawn at random or picked by hand. Stored apart from the tracker so a draw made before setup survives the reset.
const MISSION_KEY="ktMatchMission";
let matchMission=null;
function ensureMatchMission(){
  if(!matchMission){try{matchMission=JSON.parse(localStorage.getItem(MISSION_KEY)||"null")}catch{matchMission=null}}
  if(!matchMission||typeof matchMission!=="object")matchMission={};
  const m=matchMission,ids=OPS_MAPS.map(z=>z.id);
  m.zones=(Array.isArray(m.zones)?m.zones:ids).filter(id=>ids.includes(id));
  if(!m.zones.length)m.zones=ids;
  m.group=[1,2,3].includes(m.group)&&APPROVED_OPS.critGroups?.[m.group-1]?m.group:0;
  if(!OPS_MAPS.find(z=>z.id===m.zone)?.maps[m.map]){m.zone=null;m.map=null}
  if(!CRIT_OPS.some(x=>x[0]===m.crit))m.crit=null;
  return m;
}
function saveMatchMission(){localStorage.setItem(MISSION_KEY,JSON.stringify(ensureMatchMission()));syncPush()}
// A redraw never returns the current result unless it is the only choice.
function drawOther(pool,current){
  const rest=pool.filter(x=>x!==current),from=rest.length?rest:pool;
  return from[Math.floor(Math.random()*from.length)];
}
function missionSummary(){
  const m=ensureMatchMission(),z=OPS_MAPS.find(x=>x.id===m.zone),c=CRIT_OPS.find(x=>x[0]===m.crit);
  return [z&&`${z.zh} 地圖 ${m.map+1}`,c&&`${c[2]}（${c[1]}）`].filter(Boolean).join(" · ");
}
function confirmMissionChange(replacing){
  const t=ensureMatchTracker();
  return battleDraft||!replacing||(t.tp<=1&&!t.log.length)||confirm("本局已有紀錄。確定要更換本場地圖／任務嗎？");
}
// `value` is "zone:index" for a map or a Crit Op id; an empty value clears only that part.
function pickMatchMission(part,value){
  const m=ensureMatchMission();
  if(confirmMissionChange(part==="map"?m.zone:m.crit)){
    if(part==="map"){const [zone,map]=value.split(":");m.zone=zone||null;m.map=zone?Number(map):null}
    else m.crit=value||null;
    saveMatchMission();
  }
  // Also after a refusal, so the menu shows the unchanged choice again.
  refreshMatchMission();
}
function drawMatchMission(part){
  const m=ensureMatchMission();
  if(!confirmMissionChange((part!=="crit"&&m.zone)||(part!=="map"&&m.crit)))return;
  if(part!=="crit"){
    const pool=OPS_MAPS.filter(z=>m.zones.includes(z.id)).flatMap(z=>z.maps.map((_,i)=>`${z.id}:${i}`));
    const [zone,map]=drawOther(pool,`${m.zone}:${m.map}`).split(":");
    m.zone=zone;m.map=Number(map);
  }
  if(part!=="map")m.crit=drawOther(m.group?APPROVED_OPS.critGroups[m.group-1]:CRIT_OPS.map(x=>x[0]),m.crit);
  saveMatchMission();refreshMatchMission();
}
function toggleMissionZone(id){
  const m=ensureMatchMission(),next=m.zones.includes(id)?m.zones.filter(x=>x!==id):[...m.zones,id];
  if(next.length)m.zones=next;
  saveMatchMission();refreshMatchMission();
}
function setMissionGroup(value){ensureMatchMission().group=Number(value);saveMatchMission();refreshMatchMission()}
function clearMatchMission(){
  const m=ensureMatchMission();
  if(!confirm("清除本場地圖與任務？"))return;
  m.zone=m.map=m.crit=null;saveMatchMission();refreshMatchMission();
}
function refreshMatchMission(){
  if(!battleDraft){renderMatchHub();return}
  const panel=document.querySelector("#matchMission");
  if(panel)panel.outerHTML=matchMissionPanel();
}
function matchMissionPanel(){
  const m=ensureMatchMission(),z=OPS_MAPS.find(x=>x.id===m.zone),c=CRIT_OPS.find(x=>x[0]===m.crit);
  const names=(APPROVED_OPS.critGroups||[]).map(g=>g.map(id=>CRIT_OPS.find(x=>x[0]===id)?.[2]).join("、"));
  return `<section id="matchMission" class="match-mission">
    <h3>本場地圖與 Crit Op</h3>
    <div class="mission-options"><b>抽選殺戮區</b><div class="ops-map-tabs" role="group" aria-label="抽選殺戮區">${OPS_MAPS.map(x=>`<button type="button" class="${m.zones.includes(x.id)?"on":""}" aria-pressed="${m.zones.includes(x.id)}" onclick="toggleMissionZone('${x.id}')">${esc(x.zh)}</button>`).join("")}</div>
    <label><b>抽選任務</b> <select aria-label="抽選任務範圍" onchange="setMissionGroup(this.value)"><option value="0">全部 ${CRIT_OPS.length} 張</option>${names.map((x,i)=>`<option value="${i+1}" ${m.group===i+1?"selected":""}>第 ${i+1} 組：${esc(x)}</option>`).join("")}</select></label>
    <small>分組依官方 Tournament Companion：同組任務玩法相近，連打多場時每場換一組會更有變化。</small></div>
    <div class="mission-actions"><button type="button" class="mission-draw" onclick="drawMatchMission('all')">🎲 ${z||c?"全部重抽":"隨機抽選地圖＋任務"}</button><button type="button" onclick="drawMatchMission('map')">只抽地圖</button><button type="button" onclick="drawMatchMission('crit')">只抽任務</button>${z||c?`<button type="button" onclick="clearMatchMission()">清除</button>`:""}</div>
    <div class="mission-options mission-pick"><label><b>自選地圖</b> <select aria-label="自選地圖" onchange="pickMatchMission('map',this.value)"><option value="">未選擇</option>${OPS_MAPS.map(x=>`<optgroup label="${esc(x.zh)}">${x.maps.map((_,i)=>`<option value="${x.id}:${i}" ${m.zone===x.id&&m.map===i?"selected":""}>${esc(x.zh)} · 地圖 ${i+1}</option>`).join("")}</optgroup>`).join("")}</select></label>
    <label><b>自選任務</b> <select aria-label="自選任務" onchange="pickMatchMission('crit',this.value)"><option value="">未選擇</option>${CRIT_OPS.map(x=>`<option value="${x[0]}" ${m.crit===x[0]?"selected":""}>${esc(x[2])}（${esc(x[1])}）</option>`).join("")}</select></label>
    <small>可直接指定，也可以更改抽到的結果；不受上方抽選範圍限制。</small></div>
    ${z?`<div class="mission-result" data-mission="map"><h3>${esc(z.zh)} · 地圖 ${m.map+1}</h3>${opsMapView(z,m.map)}</div>`:""}
    ${c?`<div class="mission-result" data-mission="crit">${critOpContent(c)}</div>`:""}
    ${z||c?"":`<p class="mission-empty">尚未選擇。Crit Op 由雙方共用；Tac Op 在下方選擇，Primary Op 仍由各玩家自行秘密選擇。</p>`}
  </section>`;
}

// Tac Ops are chosen secretly, so an unrevealed choice is never named on screen, in the log or in public
// information unless the player taps to view it. During setup the choice lives in the draft only.
function tacOpOptions(side){
  const allowed=TAC_ARCHETYPES[rosterTeam(side)]||[];
  return TAC_OPS.filter(x=>allowed.includes(x[0]));
}
function selectedTacOp(side){
  const id=battleDraft?battleDraft.tacOps?.[side]:ensureMatchTracker().sides[side].tacOp;
  return tacOpOptions(side).find(x=>x[3]===id)||null;
}
function tacOpRevealed(side){return !battleDraft&&!!selectedTacOp(side)&&ensureMatchTracker().sides[side].tacOpRevealed}
function setTacOp(side,id){
  if(syncLocked(side))return;
  if(battleDraft)battleDraft.tacOps={...battleDraft.tacOps,[side]:id};
  else{const x=ensureMatchTracker().sides[side];x.tacOp=id;x.tacOpRevealed=false;saveMatchTracker()}
  refreshTacOps();
}
function chooseTacOp(side,id){if(tacOpOptions(side).some(x=>x[3]===id))setTacOp(side,id)}
function clearTacOp(side){
  if(syncLocked(side))return;
  if(!battleDraft&&!confirm(`重新選擇${trackerSideName(side)}的 Tac Op？目前的選擇會清除。`))return;
  setTacOp(side,"");
}
function revealTacOp(side){
  if(syncLocked(side))return;
  const op=selectedTacOp(side);
  if(battleDraft||!op||tacOpRevealed(side))return;
  ensureMatchTracker().sides[side].tacOpRevealed=true;
  trackerLog(`${trackerSideName(side)}揭示 Tac Op：${op[4]}`);
  saveMatchTracker();refreshTacOps();
}
function refreshTacOps(){
  if(!battleDraft){renderMatchHub();return}
  const panel=document.querySelector("#matchTacOps");
  if(panel)panel.outerHTML=tacOpPanel();
}
function tacOpTitle(op){return `${esc(op[4])} <span class="meta">${esc(op[5])} · ${esc(op[1])}</span>`}
function tacOpSide(side){
  const op=selectedTacOp(side),name=trackerSideName(side);
  const head=`<h4>${name} · ${esc(TEAMS[rosterTeam(side)]?.name||"")}</h4>`;
  if(side==="enemy"&&syncActive()&&(battleDraft||syncPlaying())&&!tacOpRevealed(side))return `<section class="tac-op-side" data-side="${side}">${head}<p class="mission-empty">${battleDraft?"由對手在自己的手機選擇。":ensureMatchTracker().sides.enemy.tacOpHidden?"✓ 對手已選擇，尚未揭示。":"對手尚未選擇。"}</p></section>`;
  if(!op)return `<section class="tac-op-side" data-side="${side}">${head}<p class="mission-empty">${side==="my"?"從小隊原型可用的 Tac Ops 選 1 個。":"敵方還沒揭示時可以先留空，揭示後再回來記錄。"}</p>${tacOpOptions(side).map(x=>`<div class="tracker-ploy-entry"><div class="tracker-ploy-line"><button type="button" class="tac-op-choice" onclick="chooseTacOp('${side}','${x[3]}')">${tacOpTitle(x)}</button><button type="button" class="tracker-ploy-view" aria-expanded="false" onclick="publicPloyDetail(this)">查看效果</button></div><div class="tracker-ploy-effect" hidden>${tacOpContent(x)}</div></div>`).join("")}</section>`;
  const revealed=tacOpRevealed(side);
  return `<section class="tac-op-side" data-side="${side}">${head}<div class="tracker-ploy-entry"><p class="tac-op-status">${revealed?`<b>${tacOpTitle(op)}</b>已揭示`:"<b>✓ 已選擇</b>內容已隱藏，避免對手看到"}</p>
    <div class="mission-actions"><button type="button" class="tracker-ploy-view" aria-expanded="false" onclick="publicPloyDetail(this)">查看效果</button>${battleDraft||revealed?"":`<button type="button" class="mission-draw" onclick="revealTacOp('${side}')">揭示</button>`}${syncLocked(side)?"":`<button type="button" onclick="clearTacOp('${side}')">重新選擇</button>`}</div>
    <div class="tracker-ploy-effect" hidden><b>${tacOpTitle(op)}</b><br>${tacOpContent(op)}</div></div></section>`;
}
function tacOpPanel(){
  return `<section id="matchTacOps" class="match-mission"><h3>本場 Tac Op</h3><p class="mission-empty">${battleDraft?(syncActive()?"秘密選擇自己的 Tac Op，揭示前對手只會看到你已選擇。":"雙方各自秘密選擇。")+"也可以開始對戰後再到「地圖任務」選擇。":"揭示之後，才會出現在「公開資訊」與戰鬥紀錄。"}</p><div class="tac-op-sides">${tacOpSide("my")}${tacOpSide("enemy")}</div></section>`;
}
// Public information: says whether a Tac Op was chosen, and names it only once revealed.
function publicTacOp(side){
  const op=selectedTacOp(side);
  if(!op&&syncLocked(side))return `<span class="tracker-empty">${ensureMatchTracker().sides[side].tacOpHidden?"已秘密選擇，尚未揭示":"尚未選擇"}</span>`;
  if(!op)return '<span class="tracker-empty">尚未選擇（可在「地圖任務」選擇）</span>';
  if(!tacOpRevealed(side))return '<span class="tracker-empty">已秘密選擇，尚未揭示</span>';
  return `<div class="tracker-ploy-entry"><div class="tracker-ploy-line"><b>${tacOpTitle(op)}</b><button type="button" class="tracker-ploy-view" aria-expanded="false" onclick="publicPloyDetail(this)">查看效果</button></div><div class="tracker-ploy-effect" hidden>${tacOpContent(op)}</div></div>`;
}

// v2.3: battle roster is a per-match shortlist, not a substitute for official composition validation.
const ROSTER_KEY="ktBattleRosterV230";
let battleRoster=(()=>{
  try {const x=JSON.parse(localStorage.getItem(ROSTER_KEY)||"null");return x&&typeof x==="object"?x:null}
  catch{return null}
})();
// Rule browsing selections are independent from the saved match roster.
let battleDraft=null;
let battleDraftTeams=null;
let battleWeaponDraft={my:{},enemy:{}};
let battleMarkDraft={my:{},enemy:{}};
function rosterTeam(side){return battleDraftTeams?.[side]||(battleRoster?.[side+"Team"])||(side==="my"?S.myTeam:S.enemyTeam)}
function teamsLocked(){return false}
function guardTeamChange(){
 if(!teamsLocked())return false;
 alert(battleDraft?"已確認小隊，請返回建立對戰的第一步修改。":"本場對戰已鎖定雙方小隊。請在「本場特工」使用「重新選擇出戰特工」建立新對戰。");
 render();return true;
}
function rosterOps(side){return TEAMS[rosterTeam(side)]?.operatives||[]}
// Declarative composition rules. Weapon/loadout choices remain manual.
const TEAM_ROSTER_RULES={
 "hs":{fixed:{theyn:1},slots:9,allowed:["dozr","field-medic","grenadier","gunner","jump-pack-warrior","kinlynk","kognitaar","lokatr","lugger","warrior"],repeat:["warrior","gunner"],caps:{gunner:3},note:"固定 1 名頭領，再選擇 9 名特工；炮手最多 3 名且武器各不相同。其他專家不可重複，戰士可重複。頭領的遠程與近戰武器需於配置時確認。"},
 "gm":{fixed:{"blood-herald":1},slots:7,allowed:["aspirant","bloodtaker","impaler","inciter","skullclaimer","stalker"],repeat:["aspirant"],note:"固定 1 名鮮血使者，再選擇 7 名特工；只有新進者可以重複。"},
 "xv26":{fixed:{shasvre:1,"marker-drone":1,"gun-drone":1},slots:4,allowed:["designator","infiltrator","liberator","lodestar","neutraliser"],repeat:["infiltrator"],note:"融合砲全隊最多 2 把，需自行核對武器配置。"},
 "rav":{fixed:{prime:1},slots:4,allowed:["felltalon","tremorscythe","venomspitter","warrior","wrecker"],repeat:["warrior"]},
 "ci":{fixed:{superior:1},slots:8,allowed:["abjuror","censor","cremator","denuncia","mortisanctus","reliquarius","warrior"],repeat:["cremator","warrior"],caps:{cremator:2}},
 "ks":{fixed:{sergeant:1},slots:9,allowed:["combat-medic","demo-trooper","gunner-flamer","gunner-grenade","gunner-volley","gunner-melta","gunner-plasma","recon-trooper","sharpshooter","trooper","vox-trooper"],repeat:["trooper"],groupCaps:[{ids:["gunner-flamer","gunner-grenade","gunner-volley","gunner-melta","gunner-plasma","sharpshooter"],max:4}],note:"固定 1 名軍士，再選擇 9 名特工。五種不同主武器的砲手各視為一種獨立特工，與神射手合計最多 4 名；同一種砲手配置不得重複。醫療兵、爆破兵、偵察兵、通訊兵各最多 1 名，不計入上述 4 名限制；士兵可重複。"},
 "cc":{fixed:{geomancer:1,accelerator:1,reanimator:1,warrior:3,"tomb-crawler":2},slots:0,allowed:[],note:"固定編成 8 名。墓穴爬行者及冥工巨蟲戰士可各自選擇主武器；全隊跨維隔振器最多 1 個。"},
 "leg":{leader:["aspiring-champion","chosen"],slots:5,allowed:["anointed","balefire-acolyte","butcher","gunner","heavy-gunner","icon-bearer","shrivetalon","warrior"],repeat:["warrior"],note:"每名特工都必須選擇混沌印記；邪焰侍僧不可選恐虐。印記在本工具中作為規則速查標籤，不會自動修改武器數值或計算效果。"},
 "wk":{fixed:{"boss-nob":1,"bomb-squig":2},slots:5,allowed:["demolisha","fighter","krusha","gunner","rokkiteer"],repeat:["fighter","gunner"],note:"固定頭目與 2 名炸彈跳跳，另選 5 名特工。頭目近戰武器及砲手火箭武器可於配置視窗選擇。"},
 "mw":{fixed:{"chaos-lord":1},slots:5,allowed:["champion","curseclaw","depredator","huntmaster","raptor","shrieker","skysear","warp-talon"],repeat:["raptor"],note:"固定 1 名混沌領主，另選 5 名（僅猛禽可重複）。全隊選用等離子手槍、熱熔槍或等離子槍的特工合計最多 2 名。"},
 "pm":{fixed:{champion:1},slots:5,allowed:["bombardier","fighter","heavy","icon","caster","warrior"],repeat:[]},
 "aod":{leader:["captain","assault-sergeant","intercessor-sergeant"],slots:5,allowed:["grenadier","assault-warrior","heavy-gunner","intercessor-gunner","intercessor-warrior","eliminator"],repeat:["assault-warrior","intercessor-warrior"]},
 "dw":{slots:5,allowed:["watch-sergeant","aegis","blademaster","bombard","breacher","demolisher","disruptor","gunner","headtaker","horde-slayer","marksman"],repeat:[],groupCaps:[{ids:["bombard","breacher","horde-slayer"],max:1}],note:"從守望軍士及各類老兵中任選 5 名，不強制選守望軍士；同職位不可重複，重裝型裝甲特工最多 1 名。"},
 "lotd":{fixed:{sergeant:1},slots:7,allowed:["gunner","ancient","incinerator","spectral"],repeat:["spectral"],note:"固定 1 名咒縛軍士，另選 7 名；只有咒縛詭影可以重複。戰鬥開始前只有軍士和另 1 名特工正常部署，其餘進入預備隊。"},
 "nobz":{fixed:{"killa-boss":1,"bomb-grot":1,"gun-grot":1,"knife-grot":1},slots:4,allowed:["boss-nob","dakka-boss","hacka-boss","klaw-boss","klobber-boss","skorcha-boss"],repeat:["boss-nob"],note:"固定殺戮頭目與 3 名地精（炸彈、槍、刀），另選 4 名；只有強蠻人頭目可以重複。"},
 "spectre":{fixed:{"veteran-sergeant":1,"vox-relay-beacon":1},slots:9,allowed:["field-medicae","grenadier","guide","gunner","heavy-gunner","loader","sharpshooter","stub-gunner","trooper","vox-operator"],repeat:["trooper"],note:"固定老兵軍士與通訊中繼信標，另選 9 名；只有士兵可以重複。編入引導手時，可額外選擇 1 項彈藥儲備或裝備地形。"},
 "aquilon":{fixed:{tempestor:1,"servo-sentry":1},slots:9,allowed:["grenadier","gunfighter","gunner-melta","gunner-plasma","marksman","precursor","trooper"],repeat:["trooper"],note:"固定風暴隊長與伺服哨戒砲，另選 9 名；只有傘兵可以重複，熱熔與等離子砲手可以各帶 1 名。戰鬥開始前，前三分之一的特工必須正常部署，其餘每三分之一可以部署至高處。"},
 "scout":{fixed:{sergeant:1},slots:8,allowed:["heavy-gunner-bolter","heavy-gunner-missile","hunter","sniper","tracker","warrior"],repeat:["warrior"],note:"固定 1 名軍士，另選 8 名；只有戰士可以重複，重型爆矢槍與導彈發射器重砲手可以各帶 1 名。部署特工步驟結束時，可選擇並結算最多 6 個偵查前鋒選項。"},
 "wolf":{fixed:{"fenrisian-wolf":1},slots:5,allowed:["pack-leader","fangbearer","frosteye","gunner","trapmaster","rune-priest-skjald","hunter"],repeat:["hunter"],note:"固定 1 名芬里斯狼，另選 5 名；只有獵手可以重複，狼群領袖不是必選。"}
};
function rosterRule(side){return TEAM_ROSTER_RULES[rosterTeam(side)]||null}
function fixedIds(rule){return Object.entries(rule.fixed||{}).flatMap(([id,n])=>Array(n).fill(id))}
function initialDraft(side){const r=rosterRule(side);return r?fixedIds(r):[]}
function selectedCount(a,id){return a.filter(x=>x===id).length}
function rosterError(side){
 const r=rosterRule(side),a=battleDraft[side];
 if(!r)return a.length?"":"請至少選擇一名特工。";
 const known=new Set(rosterOps(side).map(x=>x.id));
 if(a.some(id=>!known.has(id)))return "包含無法辨識的特工。";
 for(const [id,n] of Object.entries(r.fixed||{}))if(selectedCount(a,id)!==n)return `固定特工 ${id} 需要 ${n} 名。`;
 const leaders=(r.leader||[]).reduce((n,id)=>n+selectedCount(a,id),0);
 if(r.leader&&leaders!==1)return "必須從隊長候選中選擇恰好 1 名。";
 const extras=a.filter(id=>!(id in (r.fixed||{}))&&!(r.leader||[]).includes(id));
 if(extras.length!==r.slots)return `其餘特工需要 ${r.slots} 名，目前 ${extras.length} 名。`;
 if(extras.some(id=>!r.allowed.includes(id)))return "存在不符合編成的職位。";
 for(const id of new Set(extras))if(!r.repeat.includes(id)&&selectedCount(extras,id)>1)return "不可重複編入："+id;
 for(const [id,n] of Object.entries(r.caps||{}))if(selectedCount(a,id)>n)return `${id} 最多 ${n} 名。`;
 for(const g of r.groupCaps||[])if(a.filter(id=>g.ids.includes(id)).length>g.max)return rosterTeam(side)==="dw"?`重裝型裝甲特工最多 ${g.max} 名。`:rosterTeam(side)==="hs"?`炮手最多 ${g.max} 名，且武器配置不能重複。`:`砲手與神射手合計最多 ${g.max} 名。`;
 return "";
}
function changeDraftCount(side,id,delta){
 if(!battleDraft)return;
 const r=rosterRule(side),a=battleDraft[side],idx=a.lastIndexOf(id);
 if(!rosterOps(side).some(o=>o.id===id))return;
 if(delta<0){
  if(r?.fixed?.[id]&&selectedCount(a,id)<=r.fixed[id])return;
  if(idx>=0){
   const oldCount=selectedCount(a,id);
   a.splice(idx,1);
   for(let n=oldCount-1;n>=(a.filter(x=>x===id).length);n--){
    delete battleWeaponDraft[side][`${id}#${n}`];
    delete battleMarkDraft[side][`${id}#${n}`];
   }
  }
 }else{
  if(r){
   if(r.fixed?.[id])return;
   if(r.leader?.includes(id)){if(r.leader.some(x=>a.includes(x)))return}
   else{
    if(!r.allowed.includes(id))return;
    if(a.filter(x=>r.allowed.includes(x)).length>=r.slots)return;
    if(!r.repeat.includes(id)&&a.includes(id))return;
    if(r.caps?.[id]&&selectedCount(a,id)>=r.caps[id])return;
    if(r.groupCaps?.some(g=>g.ids.includes(id)&&a.filter(x=>g.ids.includes(x)).length>=g.max))return;
   }
  }else if(a.includes(id))return;
  a.push(id);
 }
 render();
}
let battlePicker=null;
function canDraftAdd(side,id){
 const r=rosterRule(side),a=battleDraft[side],count=selectedCount(a,id);
 if(!r)return !count;
 if(r.fixed?.[id])return false;
 if(r.leader?.includes(id))return !r.leader.some(x=>a.includes(x));
 if(!r.allowed.includes(id)||a.filter(x=>r.allowed.includes(x)).length>=r.slots)return false;
 if(!r.repeat.includes(id)&&count)return false;
 if(r.caps?.[id]&&count>=r.caps[id])return false;
 return !r.groupCaps?.some(g=>g.ids.includes(id)&&a.filter(x=>g.ids.includes(x)).length>=g.max);
}
// Wrecka Krew: selectable weapon alternatives; alternate firing profiles stay together.
function mwSpecialCount(side,skipIndex=-1){
 return (battleDraft?.[side]||[]).reduce((n,id,i)=>{
  if(i===skipIndex)return n;
  const op=rosterOps(side).find(o=>o.id===id);
  if(!op)return n;
  const selected=battleWeaponSelection(side,i,op);
  const marked=op.weapons?.some((w,j)=>selected.includes(j)&&(/等離子手槍|熱熔槍|等離子槍/.test(w[0])));
  return n+(marked?1:0);
 },0);
}
function mwOptionMarked(op,indices){return indices.some(i=>/等離子手槍|熱熔槍|等離子槍/.test(op.weapons?.[i]?.[0]||""))}
function legSplitOptions(op){
 if(op.id==="aspiring-champion")return {pistols:[{key:"plasma",label:"等離子手槍",indices:[0,1]},{key:"bolt",label:"腐化爆矢手槍",indices:[2]}],melees:[{key:"fist",label:"動力拳套",indices:[3]},{key:"hammer",label:"動力槌",indices:[4]},{key:"power",label:"動力武器",indices:[5]},{key:"chain",label:"腐化鏈鋸劍",indices:[6]}]};
 if(op.id==="icon-bearer"||op.id==="warrior")return {pistols:[{key:"boltgun",label:"爆矢槍",indices:[1,3]},{key:"chainsword",label:"爆矢手槍＋鏈鋸劍",indices:[0,2]}],melees:[]};
 return null;
}
function chooseBattlePickerLeg(slot,key){
 if(!battlePicker||rosterTeam(battlePicker.side)!=="leg")return;
 const op=rosterOps(battlePicker.side).find(o=>o.id===battlePicker.id),split=legSplitOptions(op);
 if(!split)return;
 const [a,b]=(battlePicker.wk||wkOptions(battlePicker.side,op)[0].key).split("-");
 const next=split.melees.length?(slot==="pistol"?key+"-"+b:a+"-"+key):key;
 chooseBattlePickerWk(next);
}
function wkOptions(side,op){
 if(rosterTeam(side)==="leg"){
  const split=legSplitOptions(op);
  if(split){if(!split.melees.length)return split.pistols.map(p=>({key:p.key,label:p.label,indices:p.indices}));
   return split.pistols.flatMap(p=>split.melees.map(m=>({key:p.key+"-"+m.key,label:p.label+"＋"+m.label,indices:[...p.indices,...m.indices]})));}
  if(op.id==="chosen")return [{key:"plasma",label:"等離子手槍",indices:[0,1,3]},{key:"bolt",label:"腐化爆矢手槍",indices:[2,3]}];
  if(op.id==="gunner")return [{key:"flamer",label:"火焰噴射器",indices:[0,1,5]},{key:"melta",label:"熱熔槍",indices:[0,2,5]},{key:"plasma",label:"等離子槍",indices:[0,3,4,5]}];
  if(op.id==="heavy-gunner")return [{key:"bolter",label:"重型爆矢槍",indices:[0,1,2,7]},{key:"missile",label:"導彈發射器",indices:[0,3,4,7]},{key:"reaper",label:"收割者機砲",indices:[0,5,6,7]}];
  return null;
 }
 if(rosterTeam(side)==="ks"){
  if(op.id==="sergeant")return [
   {key:"bolt-power",label:"爆矢手槍＋動力武器",indices:[0,7]},
   {key:"hotshot-stock",label:"高能激光槍＋槍托",indices:[1,6]},
   {key:"hotshot-pistol",label:"高能激光手槍＋動力武器",indices:[2,7]},
   {key:"plasma-chainsword",label:"等離子手槍＋鏈鋸劍",indices:[3,4,5]}
  ];
  return null;
 }
 if(rosterTeam(side)==="mw"){
  if(op.id==="chaos-lord"){
   const result=[];
   for(const pistol of [{key:"bolt",label:"爆矢手槍",indices:[0]},{key:"plasma",label:"等離子手槍",indices:[1,2]}]){
    for(const melee of [{key:"claw",label:"閃電爪",indices:[3]},{key:"fist",label:"動力拳",indices:[4]},{key:"power",label:"動力武器",indices:[5]}])result.push({key:pistol.key+"-"+melee.key,label:pistol.label+"＋"+melee.label,indices:[...pistol.indices,...melee.indices]});
   }
   result.push({key:"relic",label:"聖物閃電雙爪",indices:[6]});
   return result;
  }
  if(op.id==="champion")return [
   {key:"bolt-fist",label:"爆矢手槍＋動力拳",indices:[0,3]},
   {key:"bolt-power",label:"爆矢手槍＋動力武器",indices:[0,4]},
   {key:"plasma-fist",label:"等離子手槍＋動力拳",indices:[1,2,3]},
   {key:"plasma-power",label:"等離子手槍＋動力武器",indices:[1,2,4]}
  ];
  if(op.id==="raptor")return [
   {key:"bolt",label:"爆矢手槍",indices:[0,3]},
   {key:"plasma",label:"等離子手槍",indices:[1,2,3]}
  ];
  if(op.id==="skysear")return [
   {key:"flamer",label:"火焰噴射器",indices:[0,1,5]},
   {key:"melta",label:"熱熔槍",indices:[0,2,5]},
   {key:"plasma",label:"等離子槍",indices:[0,3,4,5]}
  ];
  return null;
 }
 if(rosterTeam(side)==="ci"&&op.id==="superior")return [
  {key:"stake",label:"聖物降罪者擲樁器＋聖物爆矢手槍",indices:[1,2,3]},
  {key:"inferno",label:"獄火手槍",indices:[0,3]}
 ];
 if(rosterTeam(side)==="cc"){
  if(op.id==="warrior")return [
   {key:"gauss",label:"高斯剖切機",indices:[0,3]},
   {key:"tesla",label:"特斯拉拋射器",indices:[1,2,3]}
  ];
  if(op.id==="tomb-crawler")return [
   {key:"gauss",label:"雙聯高斯收割砲",indices:[1,2,3]},
   {key:"phase",label:"跨維隔振器",indices:[0,3]}
  ];
  return null;
 }
 if(rosterTeam(side)==="lotd"){
  if(op.id==="sergeant")return [{key:"blade",label:"爆矢手槍＋焰燃之劍",indices:[0,3]},{key:"plasma",label:"等離子手槍＋鏈鋸劍",indices:[1,2,4]}];
  if(op.id==="gunner")return [{key:"melta",label:"熱熔槍",indices:[0,1,4]},{key:"plasma",label:"等離子槍",indices:[0,2,3,4]}];
  return null;
 }
 if(rosterTeam(side)==="nobz"){
  const pairs=(guns,melees)=>melees.flatMap(m=>guns.map(g=>({key:m.key+"-"+g.key,label:m.label+"＋"+g.label,indices:[...g.indices,...m.indices]})));
  if(op.id==="killa-boss")return [
   ...pairs([{key:"kombi",label:"複合火箭槍",indices:[0,1]},{key:"shoota",label:"自製射槍",indices:[4]}],[{key:"choppa",label:"自製砍刀",indices:[6]},{key:"klaw",label:"動力爪",indices:[7]}]),
   {key:"big-shoota",label:"自製大射槍＋刺尖",indices:[2,3,5]}
  ];
  if(op.id==="boss-nob")return pairs([{key:"kombi",label:"複合火箭槍",indices:[0,1]},{key:"shoota",label:"自製射槍",indices:[2]}],[{key:"choppa",label:"自製砍刀",indices:[3]},{key:"klaw",label:"動力爪",indices:[4]}]);
  if(op.id==="klobber-boss")return [{key:"kombi",label:"複合火箭槍＋粉碎棍",indices:[0,1,3]},{key:"shoota",label:"自製射槍＋粉碎棍",indices:[2,3]}];
  return null;
 }
 if(rosterTeam(side)==="spectre"){
  if(["field-medicae","grenadier","guide","trooper","vox-operator"].includes(op.id))return [{key:"rifle",label:"激光步槍",indices:[1,2]},{key:"carbine",label:"激光卡賓槍",indices:[0,2]}];
  if(op.id==="gunner")return [{key:"melta",label:"熱熔槍",indices:[0,3]},{key:"plasma",label:"等離子槍",indices:[1,2,3]}];
  return null;
 }
 if(rosterTeam(side)==="aquilon"){
  if(op.id==="tempestor")return [{key:"power",label:"高能激光手槍＋動力武器",indices:[1,5]},{key:"relic",label:"聖物爆矢手槍＋鏈鋸劍",indices:[2,3]},{key:"carbine",label:"高能激光卡賓槍＋雙拳",indices:[0,4]}];
  if(op.id==="servo-sentry")return [{key:"flamer",label:"火焰噴射器",indices:[0]},{key:"grenade",label:"榴彈發射器",indices:[1,2]},{key:"volley",label:"高能齊射槍",indices:[3,4]}];
  return null;
 }
 if(rosterTeam(side)==="scout"){
  const guns=[{key:"shotgun",label:"阿斯塔特霰彈槍＋雙拳",indices:[0,4]},{key:"boltgun",label:"爆矢槍＋雙拳",indices:[2,4]}];
  if(op.id==="sergeant")return [...guns,{key:"chainsword",label:"爆矢手槍＋鏈鋸劍",indices:[1,3]}];
  if(op.id==="warrior")return [...guns,{key:"blade",label:"爆矢手槍＋格鬥匕首",indices:[1,3]}];
  return null;
 }
 if(rosterTeam(side)!=="wk")return null;
 if(op.id==="boss-nob")return [{key:"single",label:"火箭手砲＋粉碎錘",indices:[0,4]},{key:"dual",label:"雙持火箭手砲＋砍刀",indices:[1,2,3]}];
 if(op.id==="gunner")return [{key:"heavy",label:"重型火箭發射器",indices:[0,2]},{key:"rokkit",label:"火箭發射器",indices:[1,2]}];
 if(op.id==="rokkiteer")return [{key:"pulsa",label:"脈衝飛彈",indices:[0,1,3]},{key:"rack",label:"火箭掛架",indices:[1,2,3]}];
 return null;
}
function wkIndices(side,op,kind){const opts=wkOptions(side,op);return opts?(opts.find(o=>o.key===kind)||opts[0]).indices:(op.weapons||[]).map((_,i)=>i)}
function wkSavedKind(side,op,selected){const opts=wkOptions(side,op);return opts?(opts.find(o=>o.indices.every(i=>selected?.includes(i))&&selected?.length===o.indices.length)||opts[0]).key:null}
function chooseBattlePickerMwChampion(slot,kind){
 if(!battlePicker||rosterTeam(battlePicker.side)!=="mw"||battlePicker.id!=="champion")return;
 const [pistol,melee]=(battlePicker.wk||"bolt-fist").split("-");
 const next=slot==="pistol"?kind+"-"+melee:pistol+"-"+kind;
 chooseBattlePickerWk(next);
}
function chooseBattlePickerWk(kind){if(!battlePicker)return;const op=rosterOps(battlePicker.side).find(o=>o.id===battlePicker.id);if(!wkOptions(battlePicker.side,op)?.some(o=>o.key===kind))return;battlePicker.wk=kind;renderBattlePickerPreservingState()}
const LEG_MARKS=[["undivided","無分"],["khorne","恐虐"],["nurgle","納垢"],["slaanesh","色孽"],["tzeentch","奸奇"]];
function legMarkAllowed(op,mark){return LEG_MARKS.some(([key])=>key===mark)&&!(op.id==="balefire-acolyte"&&mark==="khorne")}
function legMarkKey(side,index){return battleWeaponKey(side,index)}
function chooseBattlePickerLegMark(mark){
 if(!battlePicker||rosterTeam(battlePicker.side)!=="leg")return;
 const op=rosterOps(battlePicker.side).find(o=>o.id===battlePicker.id);
 if(!op||!legMarkAllowed(op,mark))return;
 battlePicker.mark=mark;renderBattlePickerPreservingState();
}
function legMarkName(mark){return LEG_MARKS.find(([key])=>key===mark)?.[1]||"無分"}
function openBattlePicker(side,id,index=-1){
 const op=rosterOps(side).find(x=>x.id===id);
 if(!battleDraft||!op)return;
 if(index<0&&!canDraftAdd(side,id))return;
 if(index>=0&&battleDraft[side][index]!==id)return;
 const selected=index>=0?battleWeaponSelection(side,index,op):null;
 const hsChoice=index>=0?hsSelectedWeapons(side,index,op):hsConfiguredDefault(op);
 const gunnerChoice=index>=0&&id==="gunner"?hsGunnerChosen(op,selected):hsGunnerOptions(op).find(x=>hsGunnerAvailable(side,x.key,index))?.key??0;
 battlePicker={side,id,index,gunnerHs:gunnerChoice,ranged:hsChoice.ranged,meleeHs:hsChoice.melee,primary:selected&&selected.some(i=>xv26PrimaryIndices(op,"fusion").includes(i))?"fusion":"rapid",
 rifle:index>=0&&aodRifleConfigurable(side,op)?aodRifleKind(side,index,op):"auto",
 melee:index>=0&&aodSergeantConfigurable(side,op)?aodSergeantMeleeKind(side,index,op):AOD_INTERCESSOR_MELEE[0], assault:index>=0&&aodAssaultConfigurable(side,op)?aodAssaultKind(side,index,op):"heavy", assaultMelee:index>=0&&aodAssaultConfigurable(side,op)?aodAssaultMeleeKind(side,index,op):"鏈鋸劍", wk:wkSavedKind(side,op,selected),mark:index>=0?(battleMarkDraft[side][legMarkKey(side,index)]||"undivided"):"undivided",expandedRule:null};
 render();
 document.addEventListener("keydown",battlePickerHandleKeydown);
 document.querySelector(".battle-config-header button")?.focus();
}
function closeBattlePicker(){
 document.removeEventListener("keydown",battlePickerHandleKeydown);
 battlePicker=null;render();
}
// Keep the user's place while changing weapons or expanding a rule.
// render() rebuilds the dialog DOM, so restore its scroll and keyboard focus.
function renderBattlePickerPreservingState(){
 const panel=document.querySelector(".battle-config-panel");
 const preview=document.querySelector(".battle-config-preview-list");
 const panelTop=panel?.scrollTop||0,previewTop=preview?.scrollTop||0;
 const focused=document.activeElement;
 const focusName=focused?.getAttribute("name");
 const focusValue=focused?.getAttribute("value");
 const ruleButton=focused?.closest(".battle-preview-rule");
 const ruleIndex=ruleButton?[...document.querySelectorAll(".battle-preview-rule")].indexOf(ruleButton):-1;
 render();
 const nextPanel=document.querySelector(".battle-config-panel");
 const nextPreview=document.querySelector(".battle-config-preview-list");
 if(nextPanel)nextPanel.scrollTop=panelTop;
 if(nextPreview)nextPreview.scrollTop=previewTop;
 let target=null;
 if(focusName){
  target=[...document.querySelectorAll(".battle-config-panel input")].find(el=>
   el.getAttribute("name")===focusName&&el.getAttribute("value")===focusValue);
  // Melee radios have no value; match checked input after rerender.
  if(!target)target=document.querySelector(`.battle-config-panel input[name="${focusName}"]:checked`);
 }
 if(!target&&ruleIndex>=0)target=document.querySelectorAll(".battle-preview-rule button")[ruleIndex];
 target?.focus({preventScroll:true});
}
function chooseBattlePickerPrimary(kind){if(battlePicker){battlePicker.primary=kind;renderBattlePickerPreservingState()}}
function chooseBattlePickerRifle(kind){
 if(!battlePicker||!AOD_RIFLE_OPTIONS.some(x=>x.key===kind))return;
 battlePicker.rifle=kind;renderBattlePickerPreservingState();
}
function chooseBattlePickerMelee(kind){
 if(!battlePicker||!AOD_INTERCESSOR_MELEE.includes(kind))return;
 battlePicker.melee=kind;renderBattlePickerPreservingState();
}
function chooseBattlePickerAssault(kind){
 if(!battlePicker||!["flamer","heavy","plasma"].includes(kind))return;
 battlePicker.assault=kind;
 if(kind==="plasma")battlePicker.assaultMelee="鏈鋸劍";
 renderBattlePickerPreservingState();
}
function chooseBattlePickerAssaultMelee(kind){
 if(!battlePicker||!AOD_SERGEANT_MELEE.includes(kind))return;
 battlePicker.assaultMelee=kind;renderBattlePickerPreservingState();
}
function confirmBattlePicker(){
 const picker=battlePicker;if(!picker)return;
 const {side,id,index}=picker,op=rosterOps(side).find(x=>x.id===id);
 if(!op)return;
 if(index<0&&!canDraftAdd(side,id)){alert("已達編成限制，無法加入此特工。");return;}
 if(rosterTeam(side)==="cc"&&id==="tomb-crawler"&&picker.wk==="phase"){
  const used=battleDraft[side].reduce((n,entry,i)=>{
   if(entry!=="tomb-crawler"||i===index)return n;
   const other=rosterOps(side).find(o=>o.id===entry);
   return n+(battleWeaponSelection(side,i,other).includes(0)?1:0);
  },0);
  if(used>=1){alert("冥工之環全隊最多只能裝備 1 個跨維隔振器。");return;}
 }
 if(rosterTeam(side)==="mw"&&wkOptions(side,op)){
  const indices=wkIndices(side,op,picker.wk);
  if(mwOptionMarked(op,indices)&&mwSpecialCount(side,index)>=2){
   alert("屠戮之翼：全隊裝備等離子手槍、熱熔槍或等離子槍的特工合計最多 2 名。");return;
  }
 }
 const isFusion=xv26CanChoosePrimary(side,op)&&picker.primary==="fusion";
 const wasFusion=index>=0&&battleWeaponSelection(side,index,op).some(i=>xv26PrimaryIndices(op,"fusion").includes(i));
 if(isFusion&&!wasFusion&&xv26FusionCount(side)>=2){alert("XV26 全隊融合砲最多 2 把。");return;}
 if(rosterTeam(side)==="hs"&&id==="gunner"&&!hsGunnerAvailable(side,picker.gunnerHs,index)){alert("炮手的主武器不能重複選擇。");return;}
 let target=index;
 if(target<0){battleDraft[side].push(id);target=battleDraft[side].length-1;}
 if(xv26CanChoosePrimary(side,op)){
  const all=(op.weapons||[]).map((_,i)=>i),exclude=new Set([...xv26PrimaryIndices(op,"fusion"),...xv26PrimaryIndices(op,"rapid")]);
  battleWeaponDraft[side][battleWeaponKey(side,target)]=[...all.filter(i=>!exclude.has(i)),...xv26PrimaryIndices(op,picker.primary)];
 }
 if(wkOptions(side,op)){battleWeaponDraft[side][battleWeaponKey(side,target)]=wkIndices(side,op,picker.wk);}
 if(rosterTeam(side)==="hs"&&op.id==="gunner")battleWeaponDraft[side][battleWeaponKey(side,target)]=hsGunnerSelection(op,picker.gunnerHs);
 else if(hsConfigurable(side,op))battleWeaponDraft[side][battleWeaponKey(side,target)]=hsConfiguredWeapons(op,picker.ranged,picker.meleeHs);
 if(rosterTeam(side)==="leg")battleMarkDraft[side][legMarkKey(side,target)]=picker.mark||"undivided";
 if(aodAssaultConfigurable(side,op)){
  battleWeaponDraft[side][battleWeaponKey(side,target)]=configuredAodAssaultWeapons(op,picker.assault,picker.assaultMelee);
 }
 if(aodRifleConfigurable(side,op)){
  battleWeaponDraft[side][battleWeaponKey(side,target)]=aodSergeantConfigurable(side,op)?
   configuredAodSergeantWeapons(op,picker.rifle,picker.melee):
   configuredAodWeapons(op,picker.rifle);
 }
 document.removeEventListener("keydown",battlePickerHandleKeydown);
 battlePicker=null;render();
}
function removeBattleRosterEntry(side,index){
 if(!battleDraft||index<0)return;
 const a=battleDraft[side],id=a[index],r=rosterRule(side);
 if(!id||r?.fixed?.[id]&&selectedCount(a,id)<=r.fixed[id])return;
 const before=a.map((value,i)=>({value,chosen:battleWeaponDraft[side][battleWeaponKey(side,i)],mark:battleMarkDraft[side][legMarkKey(side,i)]}));
 before.splice(index,1);a.splice(index,1);battleWeaponDraft[side]={};battleMarkDraft[side]={};
 before.forEach((item,i)=>{if(Array.isArray(item.chosen))battleWeaponDraft[side][battleWeaponKey(side,i)]=item.chosen;if(item.mark)battleMarkDraft[side][legMarkKey(side,i)]=item.mark});
 document.removeEventListener("keydown",battlePickerHandleKeydown);
 battlePicker=null;render();
}
function battlePickerPreviewIndices(side,op,picker){
 if(rosterTeam(side)==="hs"&&op.id==="gunner")return hsGunnerSelection(op,picker.gunnerHs);
 if(hsConfigurable(side,op))return hsConfiguredWeapons(op,picker.ranged,picker.meleeHs);
 if(wkOptions(side,op))return wkIndices(side,op,picker.wk);
 if(aodAssaultConfigurable(side,op))return configuredAodAssaultWeapons(op,picker.assault,picker.assaultMelee);
 if(aodSergeantConfigurable(side,op))return configuredAodSergeantWeapons(op,picker.rifle,picker.melee).filter(i=>i>=0);
 if(aodRifleConfigurable(side,op))return configuredAodWeapons(op,picker.rifle);
 if(xv26CanChoosePrimary(side,op)){
  const all=(op.weapons||[]).map((_,i)=>i);
  const excludes=new Set([...xv26PrimaryIndices(op,"rapid"),...xv26PrimaryIndices(op,"fusion")]);
  return all.filter(i=>!excludes.has(i)).concat(xv26PrimaryIndices(op,picker.primary));
 }
 return (op.weapons||[]).map((_,i)=>i);
}
function toggleBattlePickerRule(key){
 if(!battlePicker)return;
 battlePicker.expandedRule=battlePicker.expandedRule===key?null:key;
 renderBattlePickerPreservingState();
}
function battlePickerRuleChips(side,weapon,weaponIndex,picker){
 const t=TEAMS[rosterTeam(side)]||{};
 const custom=t.weaponRules||{},keywords=t.weaponKeywords||{};
 const rules=(weapon[5]||[]).map((r,i)=>{
  const id=ruleId(r),k=KW[id],label=ruleLabel(r),en=ruleEn(r);
  return {key:`${weaponIndex}:rule:${i}`,label:label||id,en,text:k?.text||"",kind:"通用武器規則"};
 });
 for(const [i,id] of (weapon[6]||[]).entries()){
  const r=custom[id]||keywords[id];
  rules.push({key:`${weaponIndex}:custom:${i}`,label:r?.[0]||id,en:r?.[1]||"",text:r?.[2]||"",kind:custom[id]?"陣營專用規則":"武器關鍵字"});
 }
 if(!rules.length)return "";
 return `<div class="battle-preview-rules">${rules.map(r=>{
  const open=picker.expandedRule===r.key;
  return `<div class="battle-preview-rule"><button type="button" class="chip ${open?"open":""}" aria-expanded="${open}" onclick="toggleBattlePickerRule('${r.key}')">${esc(r.label)}${r.en?` · ${esc(r.en)}`:""}</button>${open?`<div class="battle-preview-explanation"><small>${esc(r.kind)}</small><p>${esc(r.text||"目前資料沒有此規則的詳細說明")}</p></div>`:""}</div>`;
 }).join("")}</div>`;
}
function battlePickerPreview(side,op,picker){
 const indices=battlePickerPreviewIndices(side,op,picker);
 const weapons=indices.map(i=>({index:i,w:op.weapons?.[i]})).filter(x=>x.w);
 return `<div class="battle-config-preview"><strong>武器與規則預覽</strong>
 <div class="battle-config-preview-list">${weapons.map(({index,w})=>`<div class="battle-preview-weapon"><div class="battle-preview-weapon-head"><b>${esc(w[0])}</b><small>${esc(w[1]||"")} · 攻擊 ${esc(w[2]??"—")} · 命中 ${esc(w[3]??"—")} · 傷害 ${esc(w[4]??"—")}</small></div>${battlePickerRuleChips(side,w,index,picker)}</div>`).join("")}</div></div>`;
}
function battlePickerFusionAvailable(picker,op){
 if(!xv26CanChoosePrimary(picker.side,op))return true;
 if(picker.index>=0){
  const selected=battleWeaponSelection(picker.side,picker.index,op);
  if(selected.some(i=>xv26PrimaryIndices(op,"fusion").includes(i)))return true;
 }
 return xv26FusionCount(picker.side)<2;
}
function battlePickerHandleKeydown(event){
 if(!battlePicker)return;
 if(event.key==="Escape"){
  event.preventDefault();closeBattlePicker();return;
 }
 if(event.key!=="Tab")return;
 const panel=document.querySelector(".battle-config-panel");
 if(!panel)return;
 const controls=[...panel.querySelectorAll('button:not([disabled]),input:not([disabled])')].filter(el=>el.getClientRects().length);
 if(!controls.length)return;
 const first=controls[0],last=controls[controls.length-1];
 if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
 else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
}
function battlePickerPanel(){
 const x=battlePicker;if(!x)return "";
 const op=rosterOps(x.side).find(o=>o.id===x.id);if(!op)return "";
 const primary=xv26CanChoosePrimary(x.side,op),fixed=x.index>=0&&!!rosterRule(x.side)?.fixed?.[x.id];
 return `<div class="battle-config-overlay" onclick="if(event.target===this)closeBattlePicker()"><section class="battle-config-panel" role="dialog" aria-modal="true" aria-label="配置特工"><div class="battle-config-header"><h3>${esc(op.name)}</h3><button type="button" onclick="closeBattlePicker()" aria-label="關閉">✕</button></div>
 <p>${esc(op.role||"")}</p>${op.image?`<img class="battle-config-image" src="${esc(op.image)}" alt="">`:""}
 ${rosterTeam(x.side)==="mw"&&op.id==="champion"?`
 <fieldset class="battle-config-weapons"><legend>選擇手槍</legend>
 ${[{key:"bolt",label:"爆矢手槍"},{key:"plasma",label:"等離子手槍"}].map(item=>`<label><input type="radio" name="battle-mw-champion-pistol" value="${item.key}" ${(x.wk||"bolt-fist").startsWith(item.key+"-")?"checked":""} onchange="chooseBattlePickerMwChampion('pistol','${item.key}')">${item.label}</label>`).join("")}</fieldset>
 <fieldset class="battle-config-weapons"><legend>選擇近戰武器</legend>
 ${[{key:"fist",label:"動力拳"},{key:"power",label:"動力武器"}].map(item=>`<label><input type="radio" name="battle-mw-champion-melee" value="${item.key}" ${(x.wk||"bolt-fist").endsWith("-"+item.key)?"checked":""} onchange="chooseBattlePickerMwChampion('melee','${item.key}')">${item.label}</label>`).join("")}</fieldset>`:
 rosterTeam(x.side)==="leg"&&op.id==="aspiring-champion"?(()=>{
  const split=legSplitOptions(op),selected=x.wk||wkOptions(x.side,op)[0].key;
  const [pistol,melee]=selected.split("-");
  return `<fieldset class="battle-config-weapons"><legend>選擇手槍</legend>${split.pistols.map(item=>`<label><input type="radio" name="battle-leg-pistol" value="${item.key}" ${pistol===item.key?"checked":""} onchange="chooseBattlePickerLeg('pistol','${item.key}')">${item.label}</label>`).join("")}</fieldset>
  <fieldset class="battle-config-weapons"><legend>選擇近戰武器</legend>${split.melees.map(item=>`<label><input type="radio" name="battle-leg-melee" value="${item.key}" ${melee===item.key?"checked":""} onchange="chooseBattlePickerLeg('melee','${item.key}')">${item.label}</label>`).join("")}</fieldset>`;
 })():wkOptions(x.side,op)?`<fieldset class="battle-config-weapons"><legend>選擇配備武器</legend>${wkOptions(x.side,op).map(item=>`<label><input type="radio" name="battle-wk-weapon" value="${item.key}" ${x.wk===item.key?"checked":""} onchange="chooseBattlePickerWk('${item.key}')">${item.label}</label>`).join("")}</fieldset>`:""}
 ${hsPickerFields(x.side,op,x)}
 ${rosterTeam(x.side)==="leg"?`<fieldset class="battle-config-weapons"><legend>選擇混沌印記</legend>${LEG_MARKS.filter(([key])=>legMarkAllowed(op,key)).map(([key,label])=>`<label><input type="radio" name="battle-leg-mark" value="${key}" ${x.mark===key?"checked":""} onchange="chooseBattlePickerLegMark('${key}')">${label}</label>`).join("")}<small>每名特工可選不同印記；邪焰侍僧不可選恐虐。</small></fieldset>`:""}
 ${aodRifleConfigurable(x.side,op)?`<fieldset class="battle-config-weapons"><legend>選擇主武器</legend>
 ${AOD_RIFLE_OPTIONS.map(item=>`<label><input type="radio" name="battle-config-rifle" value="${item.key}" ${x.rifle===item.key?"checked":""} onchange="chooseBattlePickerRifle('${item.key}')">${item.label}</label>`).join("")}
 <small>其他已配備武器會保留；追獵者步槍的射擊模式會一併顯示。</small></fieldset>`:""}
 ${aodSergeantConfigurable(x.side,op)?`<fieldset class="battle-config-weapons"><legend>選擇近戰武器</legend>
 ${AOD_INTERCESSOR_MELEE.map(name=>`<label><input type="radio" name="battle-config-melee" value="${esc(name)}" ${x.melee===name?"checked":""} onchange="chooseBattlePickerMelee('${name}')">${name}</label>`).join("")}
 </fieldset>`:""}
 ${aodAssaultConfigurable(x.side,op)?`<fieldset class="battle-config-weapons"><legend>選擇手槍</legend>
 ${[{key:"flamer",label:"噴火手槍"},{key:"heavy",label:"重型爆矢手槍"},{key:"plasma",label:"等離子手槍（固定搭配鏈鋸劍）"}].map(item=>`<label><input type="radio" name="battle-assault-pistol" value="${item.key}" ${x.assault===item.key?"checked":""} onchange="chooseBattlePickerAssault('${item.key}')">${item.label}</label>`).join("")}</fieldset>
 <fieldset class="battle-config-weapons"><legend>選擇近戰武器</legend>
 ${AOD_SERGEANT_MELEE.map(name=>`<label><input type="radio" name="battle-assault-melee" value="${esc(name)}" ${x.assaultMelee===name?"checked":""} ${x.assault==="plasma"&&name!=="鏈鋸劍"?"disabled":""} onchange="chooseBattlePickerAssaultMelee('${name}')">${name}</label>`).join("")}</fieldset>`:""}
 ${primary?`<fieldset class="battle-config-weapons"><legend>選擇主武器</legend><label><input type="radio" name="battle-config-primary" value="rapid" ${x.primary==="rapid"?"checked":""} onchange="chooseBattlePickerPrimary('rapid')">速射砲</label><label><input type="radio" name="battle-config-primary" value="fusion" ${x.primary==="fusion"?"checked":""} ${battlePickerFusionAvailable(x,op)?"":"disabled"} onchange="chooseBattlePickerPrimary('fusion')">融合砲</label><small>全隊融合砲 ${xv26FusionCount(x.side)}/2${battlePickerFusionAvailable(x,op)?"":" · 已達上限"}</small></fieldset>`:""}
 ${rosterTeam(x.side)==="rav"?`<p class="battle-config-hint">蛇蟲特工沒有可切換的配備組合；以下列出此職位全部固定武器與射擊模式。</p>`:""}
 ${battlePickerPreview(x.side,op,x)}
 <div class="battle-config-actions"><button type="button" onclick="closeBattlePicker()">取消</button>${x.index>=0&&!fixed?`<button type="button" onclick="removeBattleRosterEntry('${x.side}',${x.index})">移出隊伍</button>`:""}<button type="button" onclick="confirmBattlePicker()">${x.index>=0?"確認配置":"確認加入隊伍"}</button></div></section></div>`;
}
function draftVisualCard(side,o){
 const a=battleDraft[side],count=selectedCount(a,o.id),fixed=!!rosterRule(side)?.fixed?.[o.id];
 return `<button type="button" class="battle-compact-option ${count?"is-selected":""}" onclick="openBattlePicker('${side}','${o.id}')" ${canDraftAdd(side,o.id)?"":"disabled"}>${o.image?`<img src="${esc(o.image)}" alt="" loading="lazy">`:""}<span><b>${esc(o.name)}</b><small>${esc(o.role||"")}${rosterRule(side)?.repeat?.includes(o.id)?" · 可重複":""}</small></span><em>${count?`已選 ${count}`:"＋ 加入"}</em></button>`;
}
function battleRosterProgress(side){
 const rule=rosterRule(side),a=battleDraft[side];
 if(!rule)return {total:null,remaining:0,complete:!!a.length};
 const fixed=Object.values(rule.fixed||{}).reduce((sum,n)=>sum+n,0);
 const total=fixed+(rule.leader?1:0)+rule.slots;
 const remaining=Math.max(0,total-a.length);
 return {total,remaining,complete:remaining===0&&!rosterError(side)};
}
function battleSelectedList(side){
 const a=battleDraft[side],rule=rosterRule(side);
 const progress=battleRosterProgress(side);
 const total=progress.total;
 const entries=a.map((id,index)=>{
  const op=rosterOps(side).find(o=>o.id===id);if(!op)return "";
  const chosen=battleWeaponSelection(side,index,op);
  const configurable=xv26CanChoosePrimary(side,op);
  const fusion=configurable&&chosen.some(i=>xv26PrimaryIndices(op,"fusion").includes(i));
  const weapon=hsConfigurable(side,op)?hsWeaponSummary(side,index,op):wkOptions(side,op)?wkOptions(side,op).find(o=>o.key===wkSavedKind(side,op,chosen))?.label:aodAssaultConfigurable(side,op)?`${({flamer:"噴火手槍",heavy:"重型爆矢手槍",plasma:"等離子手槍"})[aodAssaultKind(side,index,op)]} · ${aodAssaultMeleeKind(side,index,op)}`:configurable?(fusion?"融合砲":"速射砲"):aodRifleConfigurable(side,op)?`${AOD_RIFLE_OPTIONS.find(x=>x.key===aodRifleKind(side,index,op))?.label||"爆矢步槍"}${aodSergeantConfigurable(side,op)?" · "+aodSergeantMeleeKind(side,index,op):""}`:rosterTeam(side)==="rav"?"固定武器配置":"預設武器";
  const markLabel=rosterTeam(side)==="leg"?" · "+legMarkName(battleMarkDraft[side][legMarkKey(side,index)]||"undivided"):"";
  const isFixed=!!rule?.fixed?.[id];
  return `<button type="button" class="battle-selected-item" onclick="openBattlePicker('${side}','${id}',${index})">
   ${op.image?`<img class="battle-selected-portrait" src="${esc(op.image)}" alt="" loading="lazy">`:""}
   <span class="battle-selected-main"><b>${esc(op.name)}</b><small>${esc(weapon)}${markLabel}${isFixed?" · 固定編成":" · 已選入"}</small></span>
   <span class="battle-selected-edit">編輯 ›</span></button>`;
 }).join("");
 return `<section class="battle-selected-list"><div class="battle-selected-header"><h3>已加入隊伍</h3><strong>${a.length}${total===null?"":` / ${total}`} 名</strong></div>
 <div class="battle-roster-progress" role="status" aria-live="polite">
  ${total!==null?`<div class="battle-progress-track"><div class="battle-progress-fill" style="width:${Math.min(100,Math.round(a.length/Math.max(1,total)*100))}%"></div></div>`:""}
  <small>${progress.complete?"✓ 基本編成已完成":total===null?"請選擇出戰特工":`尚缺 ${progress.remaining} 名${progress.remaining===0?"，請檢查編成條件":""}`}</small>
 </div>
 ${rosterTeam(side)==="xv26"?`<p class="battle-selected-fusion">融合砲 ${xv26FusionCount(side)} / 2</p>`:""}
 ${rosterTeam(side)==="rav"?`<p class="battle-selected-fusion">蛇蟲編成：固定 1 名王蟲＋4 名其他特工；僅蛇蟲武士可重複。所有職位目前均使用固定武器配置，點擊特工可預覽完整武器與規則。</p>`:""}
 ${a.length?`<div class="battle-selected-items">${entries}</div>`:`<p>尚未選擇特工。請點左側特工加入。</p>`}
 </section>`;
}
function beginBattleSetup(){
  if(battleRoster&&!confirm("重新建立對戰？現有出戰名單會被取代，完成設定時將重置本局紀錄。"))return;
  // Keep the previous match until the replacement is confirmed and finished.
  if(syncSession?.readyNo)return;
  battleDraftTeams={my:battleRoster?.myTeam||S.myTeam,enemy:syncSession?.peer?.team||battleRoster?.enemyTeam||S.enemyTeam};
  battleDraft={my:initialDraft("my"),enemy:syncActive()?[]:initialDraft("enemy"),enemySkipped:syncActive(),step:0,tacOps:{my:"",enemy:""}};
  battleWeaponDraft={my:{},enemy:{}};battleMarkDraft={my:{},enemy:{}};battleChapterDraft={my:{primary:"",secondary:""},enemy:{primary:"",secondary:""}};battlePicker=null;
  battleEquipmentDraft={my:[],enemy:[]};battleEquipmentOptionsDraft={my:{},enemy:{}};battleEquipmentFilters={my:"all",enemy:"all"};
  S.view="match";syncPush();render();
}
function toggleDraftOperative(side,id){
  if(!battleDraft)return;
  const list=battleDraft[side],idx=list.indexOf(id);
  if(idx>=0)list.splice(idx,1);else list.push(id);
  render();
}
function battleSetupNext(){
  if(!battleDraft)return;
  if(battleDraft.step===1&&(!battleDraft.my.length||rosterError("my"))){alert(rosterError("my")||"請至少選擇一名我方特工。");return}
  if(battleDraft.step===2&&!battleDraft.enemySkipped&&(!battleDraft.enemy.length||rosterError("enemy"))){alert(rosterError("enemy")||"請選擇敵方特工，或勾選略過敵方編隊。");return}
  if(battleDraft.step===2||(battleDraft.step===1&&syncActive())){
   const error=battleWeaponValidationError();
   if(error){alert(error);return;}
  }
  if(battleDraft.step===3){const err=battleEquipmentError();if(err){alert(err);return;}}
  // In a room the opponent prepares their own roster, so step 2 is skipped.
  if(battleDraft.step<4)battleDraft.step+=battleDraft.step===1&&syncActive()?2:1;
  render();
}
function battleSetupBack(){if(battleDraft){battleDraft.step=Math.max(0,battleDraft.step-(battleDraft.step===3&&syncActive()?2:1));render()}}
function cancelBattleSetup(){
 if(!battleDraft)return;
 battleDraft=null;battleDraftTeams=null;battlePicker=null;
 battleWeaponDraft={my:{},enemy:{}};battleMarkDraft={my:{},enemy:{}};battleChapterDraft={my:{primary:"",secondary:""},enemy:{primary:"",secondary:""}};
 battleEquipmentDraft=null;battleEquipmentOptionsDraft=null;
 syncPush();render();
}
function changeBattleSetupTeam(side,id){
 if(side==="enemy"&&syncActive())return;
 if(!battleDraft||battleDraft.step!==0||!TEAMS[id])return;
 battleDraftTeams[side]=id;
 battleDraft[side]=initialDraft(side);
 battleWeaponDraft[side]={};
 battleMarkDraft[side]={};
 battleChapterDraft[side]={primary:"",secondary:""};
 battleDraft.kustom={...battleDraft.kustom,[side]:""};
 battleDraft.tacOps={...battleDraft.tacOps,[side]:""};
 syncPush();render();
}
function battleTeamPicker(side){
 const selected=rosterTeam(side);
 return `<label class="battle-team-picker"><b>${side==="my"?"我方小隊":"敵方小隊"}</b><select aria-label="${side==="my"?"選擇我方小隊":"選擇敵方小隊"}" onchange="changeBattleSetupTeam('${side}',this.value)">${Object.keys(TEAMS).map(id=>`<option value="${esc(id)}" ${id===selected?"selected":""}>${esc(TEAMS[id].name)}</option>`).join("")}</select></label>`;
}
function skipEnemyRoster(){if(battleDraft){battleDraft.enemySkipped=!battleDraft.enemySkipped;render()}}
function battleWeaponKey(side,index){
 const ids=battleDraft?.[side]||[],id=ids[index];
 return `${id}#${ids.slice(0,index).filter(x=>x===id).length}`;
}
// Hearthkyn: record one legal ranged profile and (where offered) one melee profile.
// Gunner is one card; choose a primary weapon per operative, keeping rotary/missile modes together.
function hsConfigurable(side,op){
 return rosterTeam(side)==="hs"&&(["theyn","kinlynk","kognitaar","lokatr","lugger","warrior","gunner"].includes(op.id));
}
function hsWeaponGroups(op){
 const groups={ranged:[],melee:[]};
 (op.weapons||[]).forEach((w,i)=>{
  const group=w[1]==="遠程"?"ranged":"melee";
  groups[group].push({index:i,label:w[0]});
 });
 return groups;
}
function hsGunnerOptions(op){
 if(op?.id!=="gunner")return [];
 const choices=["艾塔－卡恩電漿射線炮","高能雷射自動步槍","高能雷射轉輪炮","L7 飛彈發射器","磁軌步槍"];
 return choices.map((label,key)=>({key,label,indices:(op.weapons||[]).flatMap((w,i)=>w[1]==="遠程"&&w[0].startsWith(label)?[i]:[])}));
}
function hsGunnerSelection(op,key){
 const option=hsGunnerOptions(op)[key]||hsGunnerOptions(op)[0];
 return [...option.indices,...(op.weapons||[]).flatMap((w,i)=>w[1]==="近戰"?[i]:[])];
}
function hsGunnerChosen(op,indices){
 return hsGunnerOptions(op).findIndex(x=>x.indices.some(i=>indices?.includes(i)));
}
function hsGunnerAvailable(side,key,skipIndex=-1){
 return !(battleDraft?.[side]||[]).some((id,i)=>id==="gunner"&&i!==skipIndex&&hsGunnerChosen(rosterOps(side).find(o=>o.id==="gunner"),battleWeaponSelection(side,i,rosterOps(side).find(o=>o.id==="gunner")))===key);
}
function chooseBattlePickerHsGunner(key){
 if(!battlePicker||battlePicker.id!=="gunner")return;
 if(!hsGunnerAvailable(battlePicker.side,key,battlePicker.index))return;
 battlePicker.gunnerHs=key;renderBattlePickerPreservingState();
}
function hsConfiguredWeapons(op,ranged,melee){
 const g=hsWeaponGroups(op);
 const ri=g.ranged.some(x=>x.index===ranged)?ranged:g.ranged[0]?.index;
 const mi=g.melee.some(x=>x.index===melee)?melee:g.melee[0]?.index;
 return [ri,mi].filter(i=>Number.isInteger(i));
}
function hsConfiguredDefault(op){const g=hsWeaponGroups(op);return {ranged:g.ranged[0]?.index,melee:g.melee[0]?.index};}
function hsSelectedWeapons(side,index,op){
 const saved=battleWeaponDraft[side][battleWeaponKey(side,index)];
 const g=hsWeaponGroups(op);
 return {ranged:g.ranged.find(x=>saved?.includes(x.index))?.index??g.ranged[0]?.index,
  melee:g.melee.find(x=>saved?.includes(x.index))?.index??g.melee[0]?.index};
}
function chooseBattlePickerHs(group,index){
 if(!battlePicker||!hsConfigurable(battlePicker.side,rosterOps(battlePicker.side).find(o=>o.id===battlePicker.id)))return;
 const op=rosterOps(battlePicker.side).find(o=>o.id===battlePicker.id);
 if(!hsWeaponGroups(op)[group]?.some(x=>x.index===index))return;
 battlePicker[group==="melee"?"meleeHs":group]=index;renderBattlePickerPreservingState();
}
function hsPickerFields(side,op,picker){
 if(!hsConfigurable(side,op))return "";
 if(op.id==="gunner")return `<fieldset class="battle-config-weapons"><legend>選擇炮手主武器</legend>${hsGunnerOptions(op).map(x=>`<label><input type="radio" name="battle-hs-gunner" value="${x.key}" ${picker.gunnerHs===x.key?"checked":""} ${hsGunnerAvailable(side,x.key,picker.index)?"":"disabled"} onchange="chooseBattlePickerHsGunner(${x.key})">${esc(x.label)}</label>`).join("")}</fieldset>`;
 const g=hsWeaponGroups(op);
 return ["ranged","melee"].map(group=>{
  const opts=g[group];if(opts.length<2)return "";
  return `<fieldset class="battle-config-weapons"><legend>${group==="ranged"?"選擇遠程武器":"選擇近戰武器"}</legend>${opts.map(x=>`<label><input type="radio" name="battle-hs-${group}" value="${x.index}" ${picker[group==="melee"?"meleeHs":group]===x.index?"checked":""} onchange="chooseBattlePickerHs('${group}',${x.index})">${esc(x.label)}</label>`).join("")}</fieldset>`;
 }).join("");
}
function hsWeaponSummary(side,index,op){
 const indices=battleWeaponSelection(side,index,op);
 return indices.map(i=>op.weapons?.[i]?.[0]).filter(Boolean).join(" · ");
}
function xv26PrimaryIndices(op,kind){
 const match=kind==="fusion"?"融合砲":"速射砲";
 return (op.weapons||[]).flatMap((w,i)=>String(w[0]).includes(match)?[i]:[]);
}
function xv26CanChoosePrimary(side,op){
 return rosterTeam(side)==="xv26" &&
  ["shasvre","designator","infiltrator","liberator","lodestar","neutraliser"].includes(op.id) &&
  xv26PrimaryIndices(op,"fusion").length>0 && xv26PrimaryIndices(op,"rapid").length>0;
}
// Verified against the bundled Angels of Death operative loadout text.
// Other operatives remain on the existing complete-weapon display.
const AOD_RIFLE_IDS=["intercessor-warrior","intercessor-gunner","intercessor-sergeant"];
const AOD_RIFLE_OPTIONS=[
 {key:"auto",label:"自動爆矢步槍",prefix:"自動爆矢步槍"},
 {key:"bolt",label:"爆矢步槍",prefix:"爆矢步槍"},
 {key:"stalker",label:"追獵者爆矢步槍",prefix:"追獵者爆矢步槍"}
];
const AOD_ASSAULT_PISTOLS={flamer:["噴火手槍"],heavy:["重型爆矢手槍"],plasma:["等離子手槍（標準）","等離子手槍（過載）"]};
function aodAssaultConfigurable(side,op){return rosterTeam(side)==="aod"&&op.id==="assault-sergeant";}
function aodAssaultKind(side,index,op){
 const saved=battleWeaponDraft[side][battleWeaponKey(side,index)];
 return Object.keys(AOD_ASSAULT_PISTOLS).find(k=>Array.isArray(saved)&&AOD_ASSAULT_PISTOLS[k].some(name=>saved.includes((op.weapons||[]).findIndex(w=>w[0]===name))))||"heavy";
}
function aodAssaultMeleeKind(side,index,op){
 const saved=battleWeaponDraft[side][battleWeaponKey(side,index)];
 return AOD_SERGEANT_MELEE.find(name=>Array.isArray(saved)&&saved.includes((op.weapons||[]).findIndex(w=>w[0]===name)))||"鏈鋸劍";
}
function configuredAodAssaultWeapons(op,pistol,melee){
 const selectedPistol=AOD_ASSAULT_PISTOLS[pistol]||AOD_ASSAULT_PISTOLS.heavy;
 const selectedMelee=pistol==="plasma"?"鏈鋸劍":melee;
 return [...selectedPistol,selectedMelee].map(name=>(op.weapons||[]).findIndex(w=>w[0]===name)).filter(i=>i>=0);
}
const AOD_SERGEANT_MELEE=["鏈鋸劍","動力拳套","動力武器","雷霆錘"];
const AOD_INTERCESSOR_MELEE=["鏈鋸劍","雙拳","動力拳套","動力武器","雷霆錘"];
function aodSergeantConfigurable(side,op){
 return rosterTeam(side)==="aod"&&op.id==="intercessor-sergeant";
}
function aodSergeantMeleeIndex(op,kind){
 return (op.weapons||[]).findIndex(w=>w[0]===kind);
}
function aodSergeantMeleeKind(side,index,op){
 const saved=battleWeaponDraft[side][battleWeaponKey(side,index)];
 return AOD_INTERCESSOR_MELEE.find(name=>Array.isArray(saved)&&saved.includes(aodSergeantMeleeIndex(op,name)))||AOD_INTERCESSOR_MELEE[0];
}
function configuredAodSergeantWeapons(op,rifle,melee){
 const allMelee=new Set(AOD_INTERCESSOR_MELEE.map(x=>aodSergeantMeleeIndex(op,x)).filter(i=>i>=0));
 return configuredAodWeapons(op,rifle).filter(i=>!allMelee.has(i)).concat(aodSergeantMeleeIndex(op,melee)).filter(i=>i>=0);
}
function aodRifleConfigurable(side,op){
 return rosterTeam(side)==="aod"&&AOD_RIFLE_IDS.includes(op.id);
}
function aodRifleIndices(op,kind){
 const prefix=AOD_RIFLE_OPTIONS.find(x=>x.key===kind)?.prefix;
 return prefix?(op.weapons||[]).flatMap((w,i)=>String(w[0]).startsWith(prefix)?[i]:[]):[];
}
function aodRifleKind(side,index,op){
 const key=battleWeaponKey(side,index),saved=battleWeaponDraft[side][key];
 if(!Array.isArray(saved))return "auto";
 return AOD_RIFLE_OPTIONS.find(x=>x.key!=="auto"&&saved.some(i=>aodRifleIndices(op,x.key).includes(i)))?.key||"auto";
}
function configuredAodWeapons(op,kind){
 const rifles=new Set(AOD_RIFLE_OPTIONS.flatMap(x=>aodRifleIndices(op,x.key)));
 return [...(op.weapons||[]).keys()].filter(i=>!rifles.has(i)).concat(aodRifleIndices(op,kind));
}
function battleWeaponSelection(side,index,op){
 const key=battleWeaponKey(side,index),saved=battleWeaponDraft[side][key];
 if(Array.isArray(saved))return saved;
 const all=(op.weapons||[]).map((_,i)=>i);
 if(rosterTeam(side)==="hs"&&op.id==="gunner")return hsGunnerSelection(op,0);
 if(hsConfigurable(side,op))return hsConfiguredWeapons(op,hsConfiguredDefault(op).ranged,hsConfiguredDefault(op).melee);
 if(wkOptions(side,op))return wkIndices(side,op,wkOptions(side,op)[0].key);
 if(aodAssaultConfigurable(side,op))return configuredAodAssaultWeapons(op,"heavy","鏈鋸劍");
 if(aodSergeantConfigurable(side,op))return configuredAodSergeantWeapons(op,"auto",AOD_INTERCESSOR_MELEE[0]);
 if(aodRifleConfigurable(side,op))return configuredAodWeapons(op,"auto");
 return xv26CanChoosePrimary(side,op)?all.filter(i=>!xv26PrimaryIndices(op,"fusion").includes(i)):all;
}
function xv26FusionCount(side){
 return (battleDraft?.[side]||[]).reduce((count,id,index)=>{
  const op=rosterOps(side).find(o=>o.id===id);
  return count+(op&&xv26CanChoosePrimary(side,op)&&battleWeaponSelection(side,index,op).some(i=>xv26PrimaryIndices(op,"fusion").includes(i))?1:0);
 },0);
}
function setXv26Primary(side,index,kind){
 const id=battleDraft?.[side]?.[index],op=rosterOps(side).find(o=>o.id===id);
 if(!op||!xv26CanChoosePrimary(side,op))return;
 const old=battleWeaponSelection(side,index,op);
 const alreadyFusion=old.some(i=>xv26PrimaryIndices(op,"fusion").includes(i));
 if(kind==="fusion"&&!alreadyFusion&&xv26FusionCount(side)>=2){
  alert("XV26 全隊融合砲最多 2 把，請先更換其他特工的主武器。");
  document.querySelectorAll(`input[name="xv-primary-${side}-${index}"]`).forEach(r=>r.checked=r.value==="rapid");
  return;
 }
 const remove=new Set([...xv26PrimaryIndices(op,"fusion"),...xv26PrimaryIndices(op,"rapid")]);
 battleWeaponDraft[side][battleWeaponKey(side,index)]=[
  ...old.filter(i=>!remove.has(i)),...xv26PrimaryIndices(op,kind)
 ];
 render();
}
function battleWeaponValidationError(){
 if(!battleDraft)return "尚未建立編隊。";
 for(const side of ["my","enemy"]){
  if(side==="enemy"&&battleDraft.enemySkipped)continue;
  if(rosterTeam(side)==="wk"){
   for(let i=0;i<battleDraft[side].length;i++){
    const op=rosterOps(side).find(o=>o.id===battleDraft[side][i]);
    if(!op)continue;
    const opts=wkOptions(side,op);
    if(!opts)continue;
    const chosen=battleWeaponSelection(side,i,op);
    if(!opts.some(opt=>opt.indices.length===chosen.length&&opt.indices.every(j=>chosen.includes(j))))
     return `${side==="my"?"我方":"敵方"} ${op.name} 的武器配置不合法。`;
   }
  }
  if(rosterTeam(side)==="mw"){
   let marked=0;
   for(let i=0;i<battleDraft[side].length;i++){
    const op=rosterOps(side).find(o=>o.id===battleDraft[side][i]);
    if(!op)continue;
    const chosen=battleWeaponSelection(side,i,op),opts=wkOptions(side,op);
    if(opts&&!opts.some(o=>o.indices.length===chosen.length&&o.indices.every(j=>chosen.includes(j))))return `${side==="my"?"我方":"敵方"} ${op.name} 武器配置不合法。`;
    if(mwOptionMarked(op,chosen))marked++;
   }
   if(marked>2)return `${side==="my"?"我方":"敵方"} 屠戮之翼特殊武器特工最多 2 名。`;
  }
  if(rosterTeam(side)==="leg"){
   for(let i=0;i<battleDraft[side].length;i++){
    const op=rosterOps(side).find(o=>o.id===battleDraft[side][i]);
    if(!op)continue;
    const opts=wkOptions(side,op);if(!opts)continue;
    const chosen=battleWeaponSelection(side,i,op);
    if(!opts.some(o=>o.indices.length===chosen.length&&o.indices.every(j=>chosen.includes(j))))return `${side==="my"?"我方":"敵方"} ${op.name} 武器配置不合法。`;
   }
  }
  if(["ks","lotd","nobz","spectre","aquilon","scout"].includes(rosterTeam(side))){
   for(let i=0;i<battleDraft[side].length;i++){
    const op=rosterOps(side).find(o=>o.id===battleDraft[side][i]);
    if(!op)continue;
    const opts=wkOptions(side,op);
    if(!opts)continue;
    const chosen=battleWeaponSelection(side,i,op);
    if(!opts.some(o=>o.indices.length===chosen.length&&o.indices.every(j=>chosen.includes(j))))
     return `${side==="my"?"我方":"敵方"} ${op.name} 的武器配置不合法。`;
   }
  }
  if(rosterTeam(side)==="cc"){
   let phaseCount=0;
   for(let i=0;i<battleDraft[side].length;i++){
    const op=rosterOps(side).find(o=>o.id===battleDraft[side][i]);
    if(!op||!wkOptions(side,op))continue;
    const chosen=battleWeaponSelection(side,i,op);
    if(!wkOptions(side,op).some(opt=>opt.indices.length===chosen.length&&opt.indices.every(j=>chosen.includes(j))))
     return `${side==="my"?"我方":"敵方"} ${op.name} 的武器配置不合法。`;
    if(op.id==="tomb-crawler"&&chosen.includes(0))phaseCount++;
   }
   if(phaseCount>1)return `${side==="my"?"我方":"敵方"} 跨維隔振器最多 1 個。`;
  }
  if(rosterTeam(side)==="aod"){
   for(let i=0;i<battleDraft[side].length;i++){
    const op=rosterOps(side).find(o=>o.id===battleDraft[side][i]);
    if(op&&aodAssaultConfigurable(side,op)){
     const chosen=battleWeaponSelection(side,i,op);
     const valid=Object.keys(AOD_ASSAULT_PISTOLS).some(pistol=>AOD_SERGEANT_MELEE.some(melee=>{
      if(pistol==="plasma"&&melee!=="鏈鋸劍")return false;
      const expected=configuredAodAssaultWeapons(op,pistol,melee);
      return expected.length===(pistol==="plasma"?3:2)&&expected.length===chosen.length&&expected.every(j=>chosen.includes(j));
     }));
     if(!valid)return `${side==="my"?"我方":"敵方"} ${op.name} 的手槍與近戰武器組合不合法。`;
    }
    if(!op||!aodRifleConfigurable(side,op))continue;
    const chosen=battleWeaponSelection(side,i,op);
    const equipped=AOD_RIFLE_OPTIONS.filter(x=>chosen.some(j=>aodRifleIndices(op,x.key).includes(j)));
    if(equipped.length!==1||aodRifleIndices(op,equipped[0].key).some(j=>!chosen.includes(j)))
     return `${side==="my"?"我方":"敵方"} ${op.name} 必須選擇且完整保留一種爆矢步槍。`;
    if(aodSergeantConfigurable(side,op)){
     const equippedMelee=AOD_INTERCESSOR_MELEE.filter(name=>chosen.includes(aodSergeantMeleeIndex(op,name)));
     if(equippedMelee.length!==1)return `${side==="my"?"我方":"敵方"} ${op.name} 必須且只能選擇一種近戰武器。`;
    }
   }
  }
  if(rosterTeam(side)!=="xv26")continue;
  const count=xv26FusionCount(side);
  if(count>2)return `${side==="my"?"我方":"敵方"} XV26 融合砲 ${count} 把，超過最多 2 把的限制。`;
  for(let i=0;i<battleDraft[side].length;i++){
   const op=rosterOps(side).find(o=>o.id===battleDraft[side][i]);
   if(!op||!xv26CanChoosePrimary(side,op))continue;
   const selected=battleWeaponSelection(side,i,op);
   const rapid=selected.some(j=>xv26PrimaryIndices(op,"rapid").includes(j));
   const fusion=selected.some(j=>xv26PrimaryIndices(op,"fusion").includes(j));
   if(rapid===fusion)return `${side==="my"?"我方":"敵方"} ${op.name} 必須且只能選擇一種主武器。`;
  }
 }
 return "";
}
// Chapter tactics are selected once per Angels of Death team for the battle.
const AOD_CHAPTER_TACTICS=["猛攻","決鬥家","堅決","隱匿","機動","強健","神射手","攻城戰專家"];
let battleChapterDraft={my:{primary:"",secondary:""},enemy:{primary:"",secondary:""}};
function chapterTacticsError(side){
 if(rosterTeam(side)!=="aod"||(side==="enemy"&&battleDraft?.enemySkipped))return "";
 const t=battleChapterDraft[side];
 if(!t||!AOD_CHAPTER_TACTICS.includes(t.primary)||!AOD_CHAPTER_TACTICS.includes(t.secondary))return `${side==="my"?"我方":"敵方"}死亡天使需要選擇首要與次要戰團戰術。`;
 if(t.primary===t.secondary)return `${side==="my"?"我方":"敵方"}死亡天使的兩項戰團戰術不可重複。`;
 return "";
}
function chooseChapterTactic(side,slot,value){
 if(!battleDraft||battleDraft.step!==4||rosterTeam(side)!=="aod"||!["primary","secondary"].includes(slot))return;
 if(value!==""&&!AOD_CHAPTER_TACTICS.includes(value))return;
 battleChapterDraft[side][slot]=value;
 render();
}
// In-match chapter tactics are public, editable state. Keep setup drafts separate.
function changeLiveChapterTactic(side,slot,value){
 if(syncLocked(side))return;
 if(!battleRoster||!["my","enemy"].includes(side)||!["primary","secondary"].includes(slot))return;
 if((side==="my"?battleRoster.myTeam:battleRoster.enemyTeam)!=="aod"||battleRoster[side]===null)return;
 if(!AOD_CHAPTER_TACTICS.includes(value))return;
 const saved=battleRoster.chapterTactics||{my:{primary:"",secondary:""},enemy:{primary:"",secondary:""}};
 const current=saved[side]||{primary:"",secondary:""};
 const other=slot==="primary"?"secondary":"primary";
 if(value===current[other]){alert("首要與次要戰團戰術不可相同。");renderMatchHub();return;}
 if(current[slot]===value)return;
 const old=current[slot]||"未設定";
 saved[side]={...current,[slot]:value};
 battleRoster.chapterTactics=saved;
 localStorage.setItem(ROSTER_KEY,JSON.stringify(battleRoster));
 trackerLog(`${trackerSideName(side)}${slot==="primary"?"首要":"次要"}戰團戰術：${old} → ${value}`);
 saveMatchTracker();
 renderMatchHub();
}
function liveChapterTacticsPanel(side){
 if(!battleRoster||battleRoster[side]===null||(side==="my"?battleRoster.myTeam:battleRoster.enemyTeam)!=="aod")return "";
 const t=battleRoster.chapterTactics?.[side]||{primary:"",secondary:""};
 const field=(slot,title)=>`<label class="battle-chapter-choice"><span>${title}</span><select aria-label="${side==="my"?"我方":"敵方"}${title}" ${syncLocked(side)?"disabled":""} onchange="changeLiveChapterTactic('${side}','${slot}',this.value)"><option value="" disabled ${!t[slot]?"selected":""}>請選擇</option>${AOD_CHAPTER_TACTICS.map(name=>`<option value="${esc(name)}" ${t[slot]===name?"selected":""} ${t[slot==="primary"?"secondary":"primary"]===name?"disabled":""}>${esc(name)}</option>`).join("")}</select></label>`;
 return `<section class="battle-chapter-picker"><h3>${side==="my"?"我方":"敵方"} · 死亡天使戰團戰術</h3><div class="battle-chapter-grid">${field("primary","首要戰團戰術")}${field("secondary","次要戰團戰術")}</div><small>對戰中可修改；變更會保存並加入戰鬥紀錄，不會重置本局數值。</small></section>`;
}
// Nobz Mob "Kustom": one weapon rule shared by every Boss Nob's kustom choppa for the battle.
const NOBZ_KUSTOM_RULES=["brutal","lethal5","rending"];
const NOBZ_KUSTOM_WEAPON="自製砍刀";
function nobzKustomNeeded(side){
 if(rosterTeam(side)!=="nobz"||(side==="enemy"&&battleDraft?.enemySkipped))return false;
 const op=rosterOps(side).find(o=>o.id==="boss-nob");
 return (battleDraft?.[side]||[]).some((id,index)=>id==="boss-nob"&&battleWeaponSelection(side,index,op).some(i=>op.weapons[i]?.[0]===NOBZ_KUSTOM_WEAPON));
}
function nobzKustomError(side){
 if(!nobzKustomNeeded(side)||NOBZ_KUSTOM_RULES.includes(battleDraft.kustom?.[side]))return "";
 return `${side==="my"?"我方":"敵方"}強蠻人頭目需要為自製砍刀選擇一項「自製」武器規則。`;
}
function chooseNobzKustom(side,value){
 if(!battleDraft||battleDraft.step!==4||!nobzKustomNeeded(side))return;
 if(value!==""&&!NOBZ_KUSTOM_RULES.includes(value))return;
 battleDraft.kustom={...battleDraft.kustom,[side]:value};
 render();
}
function nobzKustomPicker(side){
 if(!nobzKustomNeeded(side))return "";
 const chosen=battleDraft.kustom?.[side]||"",error=nobzKustomError(side);
 return `<section class="battle-chapter-picker"><h3>${side==="my"?"我方":"敵方"} · 強蠻人頭目「自製」</h3><div class="battle-chapter-grid"><label class="battle-chapter-choice"><span>自製砍刀的武器規則</span><select onchange="chooseNobzKustom('${side}',this.value)"><option value="">請選擇</option>${NOBZ_KUSTOM_RULES.map(id=>`<option value="${id}" ${chosen===id?"selected":""}>${esc(KW[id].name)}</option>`).join("")}</select></label></div>${error?`<small class="battle-validation">${esc(error)}</small>`:""}${chosen?`<small><b>${esc(KW[chosen].name)}</b>：${esc(KW[chosen].text)}</small>`:""}<small>所有強蠻人頭目的自製砍刀共用此選擇，整場戰鬥有效。</small></section>`;
}
function savedNobzKustom(side){
 if(!battleRoster||(side==="my"?battleRoster.myTeam:battleRoster.enemyTeam)!=="nobz"||battleRoster[side]===null)return "";
 const id=battleRoster.kustom?.[side];
 return NOBZ_KUSTOM_RULES.includes(id)?id:"";
}
function liveNobzKustomPanel(side){
 const id=savedNobzKustom(side);
 return id?`<section class="battle-chapter-picker"><h3>${side==="my"?"我方":"敵方"} · 強蠻人頭目「自製」</h3><p class="battle-chapter-saved">自製砍刀：${esc(KW[id].name)}</p><small>${esc(KW[id].text)}</small></section>`:"";
}
function chapterTacticsPicker(side){
 if(rosterTeam(side)!=="aod"||(side==="enemy"&&battleDraft.enemySkipped))return "";
 const t=battleChapterDraft[side];
 const field=(slot,title)=>`<label class="battle-chapter-choice"><span>${title}</span><select onchange="chooseChapterTactic('${side}','${slot}',this.value)"><option value="">請選擇</option>${AOD_CHAPTER_TACTICS.map(name=>`<option value="${esc(name)}" ${t[slot]===name?"selected":""} ${t[slot!=="primary"?"primary":"secondary"]===name?"disabled":""}>${esc(name)}</option>`).join("")}</select></label>`;
 return `<section class="battle-chapter-picker"><h3>${side==="my"?"我方":"敵方"} · 死亡天使戰團戰術</h3><div class="battle-chapter-grid">${field("primary","首要戰團戰術")}${field("secondary","次要戰團戰術")}</div>${chapterTacticsError(side)?`<small class="battle-validation">${esc(chapterTacticsError(side))}</small>`:""}<small>本場使用兩種不同戰術；戰術效果請參考死亡天使的「戰團戰術」規則卡。</small></section>`;
}
function battleSetupSummarySide(side){
 const team=TEAMS[rosterTeam(side)],ids=battleDraft[side];
 if(side==="enemy"&&battleDraft.enemySkipped)
  return `<section class="battle-review-side"><h3>敵方 · ${esc(team?.name||"")}</h3><p>未建立敵方出戰名單；仍可查閱完整敵方規則。</p></section>`;
 const cards=ids.map((id,index)=>{
  const op=rosterOps(side).find(o=>o.id===id);
  if(!op)return `<li>${esc(id)}（資料缺失）</li>`;
  const chosen=battleWeaponSelection(side,index,op);
  const weapons=chosen.map(i=>op.weapons?.[i]?.[0]).filter(Boolean);
  const isXv=xv26CanChoosePrimary(side,op);
  const fusion=isXv&&chosen.some(i=>xv26PrimaryIndices(op,"fusion").includes(i));
  const main=hsConfigurable(side,op)?`<strong>${esc(hsWeaponSummary(side,index,op))}</strong>`:wkOptions(side,op)?`<strong>${esc(wkOptions(side,op).find(o=>o.key===wkSavedKind(side,op,chosen))?.label||"")}</strong>`:isXv?`<strong>${fusion?"融合砲":"速射砲"}</strong>`:
    aodAssaultConfigurable(side,op)?`<strong>${esc(({flamer:"噴火手槍",heavy:"重型爆矢手槍",plasma:"等離子手槍"})[aodAssaultKind(side,index,op)]+" · "+aodAssaultMeleeKind(side,index,op))}</strong>`:
    aodRifleConfigurable(side,op)?`<strong>${esc((AOD_RIFLE_OPTIONS.find(x=>x.key===aodRifleKind(side,index,op))?.label||"")+(aodSergeantConfigurable(side,op)?" · "+aodSergeantMeleeKind(side,index,op):""))}</strong>`:
    `<span>預設武器資料</span>`;
  const mark=rosterTeam(side)==="leg"?` · 印記：${esc(legMarkName(battleMarkDraft[side][legMarkKey(side,index)]||"undivided"))}`:"";
  return `<li><span>${esc(op.name)}${mark}</span>${main}</li>`;
 }).join("");
 return `<section class="battle-review-side"><h3>${side==="my"?"我方":"敵方"} · ${esc(team?.name||"")}</h3><p>共 ${ids.length} 名${rosterTeam(side)==="xv26"?` · 融合砲 ${xv26FusionCount(side)}/2`:""}</p><ul>${cards}</ul></section>`;
}
function finishBattleSetup(){
  if(!battleDraft||battleDraft.step!==4||!battleDraft.my.length||rosterError("my")||(!battleDraft.enemySkipped&&rosterError("enemy")))return;
  for(const side of ["my","enemy"]){
   if(rosterTeam(side)!=="leg"||(side==="enemy"&&battleDraft.enemySkipped))continue;
   for(let i=0;i<battleDraft[side].length;i++){
    const op=rosterOps(side).find(o=>o.id===battleDraft[side][i]);
    const mark=battleMarkDraft[side][legMarkKey(side,i)]||"undivided";
    if(!op||!legMarkAllowed(op,mark)){alert("軍團特工混沌印記配置不合法。");return;}
   }
  }
  const weaponError=battleWeaponValidationError();
  if(weaponError){alert(weaponError);return;}
  const equipmentError=battleEquipmentError();if(equipmentError){alert(equipmentError);return;}
  for(const side of ["my","enemy"]){const error=chapterTacticsError(side)||nobzKustomError(side);if(error){alert(error);return;}}
  if(!syncActive()&&!confirm("開始對戰並重置本局 TP、VP、CP 與戰鬥紀錄？"))return;
  for(const side of ["my","enemy"]){
   (battleDraft[side]||[]).forEach((id,index)=>{
    const op=rosterOps(side).find(o=>o.id===id);
    if(op){
     const key=battleWeaponKey(side,index);
     if(!Array.isArray(battleWeaponDraft[side][key]))
      battleWeaponDraft[side][key]=battleWeaponSelection(side,index,op);
    }
   });
  }
  const roster={myTeam:battleDraftTeams.my,enemyTeam:battleDraftTeams.enemy,my:[...battleDraft.my],enemy:battleDraft.enemySkipped?null:[...battleDraft.enemy],weapons:JSON.parse(JSON.stringify(battleWeaponDraft)),marks:JSON.parse(JSON.stringify(battleMarkDraft)),chapterTactics:JSON.parse(JSON.stringify(battleChapterDraft)),kustom:Object.fromEntries(["my","enemy"].map(side=>[side,nobzKustomNeeded(side)?battleDraft.kustom[side]:""])),equipment:JSON.parse(JSON.stringify(battleEquipmentDraft)),equipmentOptions:JSON.parse(JSON.stringify(battleEquipmentOptionsDraft))},tacOps={...battleDraft.tacOps};
  if(syncActive()){syncSetReady(roster,tacOps.my||"");return}
  commitBattle(roster,tacOps);
  render();
}
// Replace the running match. In a synced match this happens on both phones once both players are ready.
function commitBattle(roster,tacOps,initiative="my",logMission=true){
  battleRoster=roster;
  localStorage.setItem(ROSTER_KEY,JSON.stringify(battleRoster));
  battleDraft=null;battleDraftTeams=null;battlePicker=null;battleEquipmentDraft=null;battleEquipmentOptionsDraft=null;
  S.matchTracker={tp:1,initiative:"my",sides:{my:{cp:0,vp:0,cards:{"重擲":0,"+1/-1":0,"+2/-2":0,"+3/-3":0},usedPloys:[],usedFirefightPloys:[],usedStrategicGambits:[]},enemy:{cp:0,vp:0,cards:{"重擲":0,"+1/-1":0,"+2/-2":0,"+3/-3":0},usedPloys:[],usedFirefightPloys:[],usedStrategicGambits:[]}},log:[]};
  S.matchTracker.initiative=initiative;
  for(const side of ["my","enemy"])S.matchTracker.sides[side].tacOp=tacOps[side]||"";
  const mission=missionSummary();if(mission&&logMission)trackerLog(`本場配置：${mission}`);
  saveMatchTracker();S.matchTab="roster";
}
// Equipment is chosen as part of the match setup, not on the general reference page.
let battleEquipmentDraft=null,battleEquipmentOptionsDraft=null,battleEquipmentFilters={my:"all",enemy:"all"};
function battleEquipmentEntries(side){
 const team=TEAMS[rosterTeam(side)];
 return [...(team?.equipment||[]).map(x=>({key:`e:${x[0]}`,kind:"e",id:x[0],name:x[1],desc:x[2]})),
         ...UNIVERSAL_EQUIPMENT.map(x=>({key:`ue:${x[0]}`,kind:"ue",id:x[0],name:x[1],desc:x[4]}))];
}
function battleEquipmentConfig(side,entry){
 return EQUIPMENT_SELECTION_CONFIG[`${rosterTeam(side)}:${entry.key}`]||EQUIPMENT_SELECTION_CONFIG[entry.key]||null;
}
// Operatives that grant one additional equipment option, and what that option may be.
const EXTRA_EQUIPMENT={
 dw:{id:"watch-sergeant",note:"守望軍士「適應性軍火庫」：額外 +1 項裝備。"},
 hs:{id:"lugger",note:"搬運士「裝備齊全」：額外 +1 項裝備。"},
 spectre:{id:"guide",note:"引導手「有所準備的殺戮區」：額外 +1 項，但必須是彈藥儲備或裝備地形。",only:["ue:ammo-cache","ue:razor-wire","ue:light-barricades","ue:heavy-barricade","ue:ladders","ue:portable-barricade"]}
};
function extraEquipment(side){
 const extra=EXTRA_EQUIPMENT[rosterTeam(side)];
 return extra&&(battleDraft?.[side]||[]).includes(extra.id)?extra:null;
}
function battleEquipmentLimit(side){
 return extraEquipment(side)?5:4;
}
function battleEquipmentError(){
 for(const side of ["my","enemy"]){
  if(side==="enemy"&&battleDraft.enemySkipped)continue;
  const list=battleEquipmentDraft?.[side]||[];
  if(list.length>battleEquipmentLimit(side))return `${side==="my"?"我方":"敵方"}最多可選擇 ${battleEquipmentLimit(side)} 項裝備。`;
  const extra=extraEquipment(side);
  if(extra?.only&&list.length===battleEquipmentLimit(side)&&!list.some(key=>extra.only.includes(key)))return `${side==="my"?"我方":"敵方"}選滿 5 項時，至少要有 1 項是彈藥儲備或裝備地形（鐵絲網、掩體、爬梯）。`;
  const available=new Map(battleEquipmentEntries(side).map(e=>[e.key,e]));
  for(const key of list){
   const entry=available.get(key);
   if(!entry)return `裝備 ${key} 不屬於所選小隊。`;
   const cfg=battleEquipmentConfig(side,entry);
   if(cfg){
    const counts=battleEquipmentOptionsDraft?.[side]?.[key]||{};
    const total=equipmentOptionTotal(counts);
    if(total!==cfg.maxTotal)return `${side==="my"?"我方":"敵方"}「${entry.name}」必須完成 ${cfg.maxTotal} 個裝備內選項。`;
    if(Object.entries(counts).some(([name,qty])=>!cfg.options.includes(name)||!Number.isInteger(qty)||qty<0))return `「${entry.name}」的選項無效。`;
   }
  }
 }
 return "";
}
// Equipment options are edited in a dedicated dialog, not inline below a card.
let battleEquipmentDialog=null;
// Inline keyword explanations in the pre-battle equipment list.
// Updating only the local explanation avoids re-rendering the equipment list or losing scroll.
// Reference keyword expansion for abilities and ploys. Keep the existing
// dictionary source and styling; never rerender the entire page on click.
function toggleReferenceKeyword(button){
 // The existing dictionary is the only source of rule and weapon-profile data.
 // Keep reference expansion local, including rules nested inside a profile.
 const id=button.dataset.keywordId||"";
 const isProfile=id.startsWith("wp:");
 const nested=button.closest(".reference-local-profile");
 const body=button.closest(".body, .tracker-ploy-effect");
 // Dictionary equipment may use grenade sections and choice rows rather than
 // a .body wrapper. Locate the smallest meaningful section for insertion.
 const equipmentSection=button.closest(".grenade-section-text, .rule-option-effect, .choice-option-row, .grenade-column, .equipment-card");
 if(!nested&&!body&&!equipmentSection)return;
 const anchor=body||equipmentSection;
 const container=nested||(button.closest(".tracker-ploy-effect, .card")||anchor);
 const old=container.querySelector(nested?".reference-local-rule-explanation":".reference-local-explanation");
 const wasOpen=button.getAttribute("aria-expanded")==="true";
 container.querySelectorAll(nested?".reference-local-profile .reference-local-keyword":".reference-local-keyword").forEach(b=>{
  if(nested||!b.closest(".reference-local-profile")){
   b.setAttribute("aria-expanded","false");b.classList.remove("open");
  }
 });
 if(old)old.remove();
 if(wasOpen)return;
 const info=isProfile?(window.KT_WEAPON_PROFILES||{})[id.slice(3)]:KW[id];
 if(!info)return;
 const panel=document.createElement("div");
 panel.className="inline prose-inline "+(nested?"reference-local-rule-explanation":"reference-local-explanation");
 if(isProfile){
  const chips=(info.rules||[]).map(rule=>{
   const rid=ruleId(rule),label=ruleLabel(rule);
   return KW[rid]
    ? `<button type="button" class="chip term-link reference-local-keyword" data-keyword-id="${esc(rid)}" aria-expanded="false" onclick="toggleReferenceKeyword(this)">${esc(label)}</button>`
    : `<span class="chip">${esc(label)}</span>`;
  }).join("");
  panel.innerHTML=`<div class="reference-local-profile"><div class="term-source">武器資料</div><div class="weapon-head"><span class="weapon-name">${esc(info.name||button.textContent)}${info.en?` <span class="meta term-en">${esc(info.en)}</span>`:""}</span><span class="stats">攻擊 ${esc(info.atk??"—")} · 命中 ${esc(info.hit??"—")} · 傷害 ${esc(info.dmg??"—")}</span></div>${chips?`<div class="chips">${chips}</div>`:""}</div>`;
 }else{
  panel.innerHTML=`<div class="term-source">武器規則</div><b>${esc(info.name)}</b>${info.en?` <span class="meta term-en">${esc(info.en)}</span>`:""}：${esc(info.text)}`;
 }
 if(nested)nested.append(panel);
 else if(anchor.classList.contains("equipment-card"))anchor.append(panel);
 else anchor.insertAdjacentElement("afterend",panel);
 button.setAttribute("aria-expanded","true");button.classList.add("open");
}
function toggleBattleEquipmentKeyword(button){
 // All equipment descriptions use the same source markup as the dictionary.
 // Only the click interaction is local: one open explanation per equipment
 // entry, inserted immediately after the containing paragraph/section.
 const container=button.closest(".battle-equipment-entry");
 if(!container)return;
 const section=button.closest(".grenade-section-text, .rule-option-effect, .choice-option-row, .weapon, .body")
  ||button.closest(".battle-equipment-detail");
 if(!section)return;
 const previous=container.querySelector(".battle-equipment-keyword-explanation");
 const wasOpen=button.getAttribute("aria-expanded")==="true";
 container.querySelectorAll(".battle-equipment-keyword[aria-expanded]").forEach(b=>{
  b.setAttribute("aria-expanded","false");b.classList.remove("open");
 });
 if(previous)previous.remove();
 if(wasOpen)return;
 const id=button.dataset.keywordId||"",isProfile=id.startsWith("wp:");
 const info=isProfile?(window.KT_WEAPON_PROFILES||{})[id.slice(3)]:KW[id];
 if(!info)return;
 button.setAttribute("aria-expanded","true");button.classList.add("open");
 const panel=document.createElement("div");
 panel.className="inline prose-inline battle-equipment-keyword-explanation";
 if(isProfile){
  const rules=(info.rules||[]).map(rule=>`<span class="chip">${esc(ruleLabel(rule))}${ruleEn(rule)?` · ${esc(ruleEn(rule))}`:""}</span>`).join("");
  panel.innerHTML=`<div class="term-source">武器資料</div><div class="weapon-head"><span class="weapon-name">${esc(info.name||button.textContent)}${info.en?` <span class="meta term-en">${esc(info.en)}</span>`:""}</span><span class="stats">攻擊 ${esc(info.atk??"—")} · 命中 ${esc(info.hit??"—")} · 傷害 ${esc(info.dmg??"—")}</span></div>${rules?`<div class="chips">${rules}</div>`:""}`;
 }else{
  panel.innerHTML=`<div class="term-source">武器規則</div><b>${esc(info.name||button.textContent)}</b>${info.en?` <span class="meta term-en">${esc(info.en)}</span>`:""}：${esc(info.text||"目前沒有此關鍵字的詳細說明")}`;
 }
 section.append(panel);
}
function battleEquipmentDescription(text){
 const source=String(text||"請參照裝備規則說明。");
 let result="",last=0,match;
 const pattern=/\[\[((?:wp:)?[a-z0-9-]+)\|([^\]]+)\]\]/g;
 while((match=pattern.exec(source))){
  result+=esc(source.slice(last,match.index));
  const id=match[1],label=match[2],known=id.startsWith("wp:")?!!(window.KT_WEAPON_PROFILES||{})[id.slice(3)]:!!KW[id];
  result+=known?`<button type="button" class="term-link battle-equipment-keyword" data-keyword-id="${esc(id)}" aria-expanded="false" onclick="toggleBattleEquipmentKeyword(this)">${esc(label)}</button>`:esc(label);
  last=pattern.lastIndex;
 }
 return `<div class="battle-equipment-effect">${(result+esc(source.slice(last))).replace(/\n/g,"<br>")}</div>`;
}
function battleEquipmentDialogMarkup(){
 const d=battleEquipmentDialog;if(!d)return "";
 const entry=battleEquipmentEntries(d.side).find(e=>e.key===d.key),cfg=entry&&battleEquipmentConfig(d.side,entry);
 if(!entry||!cfg)return "";
 const counts=d.counts||{},total=equipmentOptionTotal(counts);
 const rows=cfg.options.map((option,index)=>{
  const qty=Number(counts[option]||0);
  return `<div class="battle-equipment-dialog-row"><span>${esc(option)}</span><div class="battle-equipment-stepper"><button type="button" aria-label="減少 ${esc(option)}" onclick="changeBattleEquipmentOption('${d.side}','${d.key}',${index},-1)" ${qty?"":"disabled"}>−</button><b>${qty}</b><button type="button" aria-label="增加 ${esc(option)}" onclick="changeBattleEquipmentOption('${d.side}','${d.key}',${index},1)" ${total>=cfg.maxTotal?"disabled":""}>＋</button></div></div>`;
 }).join("");
 return `<div class="battle-equipment-dialog-backdrop" onclick="closeBattleEquipmentDialog()"><section class="battle-equipment-dialog" role="dialog" aria-modal="true" aria-label="設定 ${esc(entry.name)}" onclick="event.stopPropagation()"><div class="battle-equipment-dialog-head"><h3>${esc(entry.name)}</h3><button type="button" onclick="closeBattleEquipmentDialog()" aria-label="關閉視窗">✕</button></div><p>請選擇 ${cfg.maxTotal} 個裝備選項（已選 ${total} / ${cfg.maxTotal}）。</p><div class="battle-equipment-dialog-rows">${rows}</div><div class="battle-equipment-dialog-actions"><button type="button" class="battle-equipment-cancel" onclick="closeBattleEquipmentDialog()">取消</button><button type="button" onclick="confirmBattleEquipmentDialog()" ${total===cfg.maxTotal?"":"disabled"}>確認選擇</button></div></section></div>`;
}
function refreshBattleEquipmentDialog(){
 const root=document.getElementById("battleEquipmentDialogRoot");
 if(root)root.innerHTML=battleEquipmentDialogMarkup();
}
function openBattleEquipmentDialog(side,key){
 if(!battleDraft||battleDraft.step!==3)return;
 const entry=battleEquipmentEntries(side).find(e=>e.key===key);
 if(!entry||!battleEquipmentConfig(side,entry))return;
 battleEquipmentDialog={side,key,counts:{...(battleEquipmentOptionsDraft?.[side]?.[key]||{})}};refreshBattleEquipmentDialog();
}
function refreshBattleEquipmentSetup(){
 const scrollY=window.scrollY;
 const positions=[...document.querySelectorAll(".battle-equipment-options")].map(el=>el.scrollTop);
 render();
 document.querySelectorAll(".battle-equipment-options").forEach((el,i)=>{el.scrollTop=positions[i]||0});
 window.scrollTo(0,scrollY);
}
function closeBattleEquipmentDialog(){
 battleEquipmentDialog=null;
 const root=document.getElementById("battleEquipmentDialogRoot");if(root)root.innerHTML="";
}
function confirmBattleEquipmentDialog(){
 const d=battleEquipmentDialog;if(!d)return;
 const entry=battleEquipmentEntries(d.side).find(e=>e.key===d.key),cfg=entry&&battleEquipmentConfig(d.side,entry);
 if(!cfg||equipmentOptionTotal(d.counts)!==cfg.maxTotal)return;
 const list=battleEquipmentDraft[d.side];
 if(!list.includes(d.key)){
  if(list.length>=battleEquipmentLimit(d.side))return;
  list.push(d.key);
 }
 battleEquipmentOptionsDraft[d.side][d.key]={...d.counts};
 closeBattleEquipmentDialog();refreshBattleEquipmentSetup();
}
function toggleBattleEquipment(side,key){
 if(!battleDraft||battleDraft.step!==3||!(["my","enemy"].includes(side)))return;
 if(side==="enemy"&&battleDraft.enemySkipped)return;
 const entry=battleEquipmentEntries(side).find(e=>e.key===key);if(!entry)return;
 const list=battleEquipmentDraft[side],idx=list.indexOf(key);
 if(idx>=0){list.splice(idx,1);delete battleEquipmentOptionsDraft[side][key]}
 else if(list.length<battleEquipmentLimit(side)){
  if(battleEquipmentConfig(side,entry)){openBattleEquipmentDialog(side,key);return;}
  list.push(key);
 }
 refreshBattleEquipmentSetup();
}
function changeBattleEquipmentOption(side,key,index,delta){
 if(!battleDraft||battleDraft.step!==3||!battleEquipmentDialog||battleEquipmentDialog.side!==side||battleEquipmentDialog.key!==key)return;
 const entry=battleEquipmentEntries(side).find(e=>e.key===key),cfg=entry&&battleEquipmentConfig(side,entry);
 if(!cfg||!Number.isInteger(index)||index<0||index>=cfg.options.length)return;
 const option=cfg.options[index],counts=battleEquipmentDialog.counts;
 const current=Number(counts[option]||0),total=equipmentOptionTotal(counts);
 if(delta>0&&total>=cfg.maxTotal)return;
 if(cfg.maxTotal===1){Object.keys(counts).forEach(k=>delete counts[k]);if(!current&&delta>0)counts[option]=1}
 else{const next=Math.max(0,current+(delta>0?1:-1));if(next)counts[option]=next;else delete counts[option]}
 refreshBattleEquipmentDialog();
}
function setBattleEquipmentFilter(side,filter){
 if(!battleDraft||battleDraft.step!==3||!["my","enemy"].includes(side)||!["all","e","ue","selected"].includes(filter))return;
 battleEquipmentFilters[side]=filter;render();
}
function battleEquipmentSide(side){
 if(side==="enemy"&&battleDraft.enemySkipped)return `<section class="battle-review-side"><h3>敵方裝備</h3><p>已略過敵方編隊與裝備設定。</p></section>`;
 const chosen=battleEquipmentDraft[side],limit=battleEquipmentLimit(side),entries=battleEquipmentEntries(side),filter=battleEquipmentFilters[side]||"all";
 const filtered=entries.filter(e=>filter==="all"||(filter==="selected"?chosen.includes(e.key):e.kind===filter));
 const incomplete=chosen.filter(key=>{const e=entries.find(x=>x.key===key),cfg=e&&battleEquipmentConfig(side,e);return cfg&&equipmentOptionTotal(battleEquipmentOptionsDraft[side][key]||{})!==cfg.maxTotal;});
 const tabs=[["all","全部"],["e","陣營"],["ue","通用"],["selected",`已選 ${chosen.length}`]];
 return `<section class="battle-review-side battle-equipment-side"><div class="battle-equipment-heading"><h3>${side==="my"?"我方":"敵方"}裝備 · ${esc(TEAMS[rosterTeam(side)]?.name||"")}</h3><strong class="battle-equipment-counter ${chosen.length===limit?"full":""}">${chosen.length} / ${limit}</strong></div>
 <div class="battle-equipment-progress" aria-label="已選 ${chosen.length} 項，最多 ${limit} 項"><span style="width:${chosen.length/limit*100}%"></span></div>
 <p class="battle-equipment-help">最多 ${limit} 項，可少選；點選卡片加入或移除。${esc(extraEquipment(side)?.note||"")}${incomplete.length?`<strong>還有 ${incomplete.length} 項內部選項未完成。</strong>`:""}</p>
 <div class="battle-equipment-filters" role="group" aria-label="${side==="my"?"我方":"敵方"}裝備篩選">${tabs.map(([id,label])=>`<button type="button" class="battle-equipment-filter ${filter===id?"active":""}" aria-pressed="${filter===id}" onclick="setBattleEquipmentFilter('${side}','${id}')">${label}</button>`).join("")}</div>
 <div class="battle-equipment-options">${filtered.length?filtered.map(e=>{
 const active=chosen.includes(e.key),cfg=battleEquipmentConfig(side,e),counts=battleEquipmentOptionsDraft[side][e.key]||{},total=equipmentOptionTotal(counts);
 const complete=!cfg||total===cfg.maxTotal;
 return `<article class="battle-equipment-entry ${active?"is-selected":""}">
 <div class="battle-equipment-card-top"><button type="button" class="battle-equipment-select" aria-pressed="${active}" onclick="toggleBattleEquipment('${side}','${e.key}')" ${!active&&chosen.length>=limit?"disabled":""}><span class="battle-equipment-check">${active?"✓":"＋"}</span><span class="battle-equipment-card-title">${esc(e.name)}</span><span class="battle-equipment-type">${e.kind==="ue"?"通用":"陣營"}</span></button></div>
 ${active&&cfg?`<button type="button" class="battle-equipment-configure" onclick="openBattleEquipmentDialog('${side}','${e.key}')">${complete?`✓ 已設定 ${total} / ${cfg.maxTotal} · 修改數量`:`設定數量 · ${total} / ${cfg.maxTotal}（待完成）`} ›</button>`:""}
 <details class="battle-equipment-detail"><summary>查看裝備效果</summary><div>${sharedEquipmentDescription(e.kind,e.id,rosterTeam(side),`battle:${side}`)}</div></details>
 </article>`}).join(""):`<p class="battle-equipment-empty">${filter==="selected"?"尚未選擇裝備。請切換至全部、陣營或通用。":"此分類沒有可選裝備。"}</p>`}</div></section>`;
}
function battleEquipmentReview(side){
 if(side==="enemy"&&battleDraft.enemySkipped)return "";
 const names=new Map(battleEquipmentEntries(side).map(e=>[e.key,e.name]));
 const rows=(battleEquipmentDraft?.[side]||[]).map(key=>{
 const options=battleEquipmentOptionsDraft?.[side]?.[key]||{};
 const suffix=Object.entries(options).filter(([,n])=>n>0).map(([name,n])=>`${name}${n>1?` ×${n}`:""}`).join("、");
 return `<li>${esc(names.get(key)||key)}${suffix?`（${esc(suffix)}）`:""}</li>`;
 }).join("");
 return `<section class="battle-review-side"><h3>${side==="my"?"我方":"敵方"}裝備</h3><ul>${rows||"<li>未選擇裝備</li>"}</ul></section>`;
}
function renderBattleSetup(){
  const d=battleDraft,side=d.step===1?"my":"enemy";
  if(d.step===0)return `<div class="battle-setup">${syncActive()?syncPanel():""}<h2>① 選擇本場${syncActive()?"我方":"雙方"}小隊</h2><p>在這裡決定${syncActive()?"我方":"雙方"}小隊。進入下一步後就鎖定；若要修改，請按「上一步」回來。</p><div class="battle-team-picker-grid">${battleTeamPicker("my")}${syncActive()?syncPeerTeamBox():battleTeamPicker("enemy")}</div><button onclick="battleSetupNext()">確認小隊，下一步 →</button> <button onclick="cancelBattleSetup()">取消設定</button></div>`;
  if(d.step===3){
    return `<div class="battle-setup"><h2>${syncActive()?"③":"④"} 選擇本場裝備</h2><p>每方一般最多四項；部分特工（例如守望軍士、搬運士、引導手）可讓你多選一項。通用手雷等裝備需要完成內部選項。此步驟不會修改原本規則查詢頁的裝備清單。</p><div class="battle-review-grid">${battleEquipmentSide("my")}${syncActive()?"":battleEquipmentSide("enemy")}</div><div id="battleEquipmentDialogRoot"></div>${battleEquipmentError()?`<p class="battle-validation">${esc(battleEquipmentError())}</p>`:""}<button onclick="battleSetupBack()">上一步</button> <button onclick="battleSetupNext()" ${battleEquipmentError()?"disabled":""}>下一步 →</button> <button onclick="cancelBattleSetup()">取消設定</button></div>`;
  }
  if(d.step===4){
    return `<div class="battle-setup">${syncActive()?syncPanel():""}<h2>${syncActive()?"④":"⑤"} 確認本場編隊與裝備</h2><p>已檢查基本編成條件。${[rosterTeam("my"),rosterTeam("enemy")].includes("xv26")?"XV26 已檢查主武器二選一及融合砲最多兩把。":""}${[rosterTeam("my"),rosterTeam("enemy")].includes("aod")?"死亡天使已檢查目前支援的仲裁者步槍及軍士近戰武器選擇。":""}尚未支援的武器及特殊限制仍須依「編成規則」核對。</p>
    <div class="battle-review-grid">${battleSetupSummarySide("my")}${syncActive()?"":battleSetupSummarySide("enemy")}</div>
    <div class="battle-review-grid">${battleEquipmentReview("my")}${battleEquipmentReview("enemy")}</div>
    <div class="battle-review-grid">${chapterTacticsPicker("my")}${nobzKustomPicker("my")}${chapterTacticsPicker("enemy")}${nobzKustomPicker("enemy")}</div>
    ${matchMissionPanel()}
    ${tacOpPanel()}
    <p class="battle-review-note">請確認雙方特工及已設定的武器。尚未支援配置的職位會顯示預設武器資料，請自行核對合法性。</p>
    <button onclick="battleSetupBack()">返回修改</button> <button onclick="finishBattleSetup()" ${["my","enemy"].some(x=>chapterTacticsError(x)||nobzKustomError(x))?'disabled title="請先完成上方的必要選擇"':''}>${syncActive()?"準備好":"確認並開始對戰"}</button> <button onclick="cancelBattleSetup()">取消設定</button></div>`;
  }
  const ops=rosterOps(side),chosen=d[side];
  return `<div class="battle-setup"><h2>${d.step===1?"② 選擇我方出戰特工":"③ 選擇敵方出戰特工"}</h2>
  <p>${esc(TEAMS[rosterTeam(side)]?.name||"")} · 已選 ${chosen.length} 名。選擇的是本場快捷名單，不會修改原始資料。</p>
  ${d.step===2?`<label class="battle-skip"><input type="checkbox" ${d.enemySkipped?"checked":""} onchange="skipEnemyRoster()"> 暫不設定敵方特工（保留完整敵方規則查詢）</label>`:""}
  ${rosterRule(side)?`<div class="battle-xv26-tools"><small>${esc(rosterRule(side).note||"請自行選擇出戰特工，系統檢查基本編成條件。")}${rosterTeam(side)==="ci"?`<br><strong>焰滅者：${(battleDraft?.[side]||[]).filter(id=>id==="cremator").length} / 2</strong>`:""}${rosterTeam(side)==="ks"?`<br><strong>砲手／神射手：${(battleDraft?.[side]||[]).filter(id=>["gunner-flamer","gunner-grenade","gunner-volley","gunner-melta","gunner-plasma","sharpshooter"].includes(id)).length} / 4</strong>`:""}</small></div>`:""}
  <div class="battle-compact-layout"><section><h3>尚可加入的特工</h3><div class="battle-compact-options">${ops.filter(o=>canDraftAdd(side,o.id)).map(o=>draftVisualCard(side,o)).join("")||`<p class="battle-options-empty">目前沒有其他可加入的特工。需要調整時，請從「已加入隊伍」編輯或移除特工。</p>`}</div></section>${battleSelectedList(side)}</div>${battlePickerPanel()}
  ${rosterError(side)?`<p class="battle-validation">${esc(rosterError(side))}</p>`:""}
  <p class="battle-note">點擊特工開啟配置，確認後加入隊伍。點擊已加入名單可修改武器；非固定特工也可移除。已選且不可重複的職位會從可選列表隱藏；允許重複的職位則保留至編成上限。${rosterTeam(side)==="xv26"?"XV26 融合砲最多 2 把。":""}</p>
  <button onclick="battleSetupBack()">上一步</button> <button onclick="battleSetupNext()" ${!(d.step===2&&d.enemySkipped)&&rosterError(side)?'disabled title="請先完成基本編成"':""}>下一步 →</button> <button onclick="cancelBattleSetup()">取消設定</button></div>`;
}
function savedLegMarkLabel(side,id,index,ids){
 if((battleRoster?.[side+"Team"])!=="leg")return "";
 const occurrence=ids.slice(0,index).filter(x=>x===id).length;
 const key=`${id}#${occurrence}`;
 const mark=battleRoster?.marks?.[side]?.[key]||battleRoster?.marks?.[side]?.[String(index)]||"undivided";
 return ` · 印記：${esc(legMarkName(mark))}`;
}
function showRosterSide(side){
  const teamId=rosterTeam(side),t=TEAMS[teamId],ids=battleRoster?.[side];
  if(ids===null)return `<section><h3>${side==="my"?"我方":"敵方"} · ${esc(t.name)}</h3><p>未設定出戰名單，可使用上方完整小隊查詢。</p></section>`;
  const kustom=savedNobzKustom(side),referenceTeam=S.team;
  // opCard resolves team-specific weapon rules through S.team, which follows the
  // reference tab; point it at this roster's team while the cards are built.
  try{S.team=teamId;
  return `<section><h3>${side==="my"?"我方":"敵方"} · ${esc(t.name)}</h3><div class="battle-roster-cards">${ids.map((id,index)=>{
    const o=t.operatives.find(x=>x.id===id);
    const occurrence=ids.slice(0,index).filter(x=>x===id).length;
    const selected=battleRoster?.weapons?.[side]?.[`${id}#${occurrence}`]??battleRoster?.weapons?.[side]?.[String(index)];
    let shown=o&&Array.isArray(selected)?{...o,weapons:(o.weapons||[]).filter((_,i)=>selected.includes(i))}:o;
    const kustomised=kustom&&id==="boss-nob"&&shown.weapons.some(w=>w[0]===NOBZ_KUSTOM_WEAPON);
    if(kustomised)shown={...shown,weapons:shown.weapons.map(w=>w[0]===NOBZ_KUSTOM_WEAPON?[...w.slice(0,5),[...w[5],kustom],...w.slice(6)]:w)};
    return o?`<details class="battle-operative-fold"><summary>${o.image?`<img src="${esc(o.image)}" alt="" loading="lazy">`:""}<span class="battle-operative-title"><b>${esc(o.name)}</b><small>${esc(o.stats||"")}${savedLegMarkLabel(side,id,index,ids)}${kustomised?` · 自製：${esc(KW[kustom].name)}`:""}</small></span><span class="battle-fold-hint">展開數據卡</span></summary><div class="battle-operative-body">${opCard(shown)}</div></details>`:`<p>找不到特工資料：${esc(id)}</p>`;
  }).join("")}</div></section>`;
  }finally{S.team=referenceTeam}
}

function renderMatchHub(){
  const m=ensureMatchTracker();
  const root=document.querySelector("#content");
  if(syncSession?.readyNo){root.innerHTML=syncWaitingView();return}
  if(battleDraft){root.innerHTML=renderBattleSetup();return}
  root.innerHTML=matchHubMarkup();
  syncLockControls(root);
}
function matchHubMarkup(){
  const m=ensureMatchTracker();
  // Match roster remains tied to its original teams; team selectors are locked while active.
  const tabs=`<div class="match-hub-tabs"><button class="match-hub-tab ${S.matchTab==="roster"?"on":""}" onclick="setMatchTab('roster')">本場特工</button><button class="match-hub-tab ${S.matchTab==="mission"?"on":""}" onclick="setMatchTab('mission')">地圖任務</button><button class="match-hub-tab ${S.matchTab==="log"?"on":""}" onclick="setMatchTab('log')">戰鬥紀錄</button><button class="match-hub-tab ${S.matchTab==="equipment"?"on":""}" onclick="setMatchTab('equipment')">雙方裝備</button><button class="match-hub-tab ${S.matchTab==="public"?"on":""}" onclick="setMatchTab('public')">公開資訊</button></div>`;
  let body="";
  if(S.matchTab==="roster"){
    body=battleRoster?`<div class="battle-roster-actions"><button onclick="beginBattleSetup()">重新選擇出戰特工</button></div><div class="battle-roster-grid">${showRosterSide("my")}${showRosterSide("enemy")}</div>`:`<div class="battle-setup"><h2>建立本場出戰名單</h2><p>從建立對戰開始選擇雙方小隊，再挑選本場使用的特工。敵方可以略過。</p><button onclick="beginBattleSetup()">開始設定對戰 →</button></div>`;
  }else if(S.matchTab==="mission"){
    body=matchMissionPanel()+tacOpPanel();
  }else if(S.matchTab==="equipment"){
    body=`<div class="match-equipment-grid">${matchEquipmentSide("my")}${matchEquipmentSide("enemy")}</div>`;
  }else if(S.matchTab==="public"){
    body=`<div class="match-public"><div class="battle-chapter-public-grid">${liveChapterTacticsPanel("my")}${liveNobzKustomPanel("my")}${liveChapterTacticsPanel("enemy")}${liveNobzKustomPanel("enemy")}</div><div class="tracker-toolbar"><div class="tracker-tp"><b>TP ${m.tp}</b><button onclick="nextTurningPoint()" ${m.tp>=4?"disabled":""}>下一轉折點 →</button></div><button class="tracker-reset" onclick="startNewMatch()">開始新對戰</button></div><div class="tracker-sides">${trackerSidePanel("my")}${trackerSidePanel("enemy")}</div></div>`;
  }else{
    const logs=m.log.map(e=>`<div class="battle-log-row"><span class="battle-log-tp">TP${e.tp}</span><div class="battle-log-text">${esc(e.text)}</div><div class="battle-log-meta"><small>${esc(e.at||"")}</small>${e.remote&&syncPlaying()?"":`<button class="battle-log-remove" onclick="removeMatchLog('${e.id}')" aria-label="移除這筆紀錄" title="移除紀錄">移除</button>`}</div></div>`).join("");
    body=`<div class="battle-log-summary"><span>我方 ${m.sides.my.vp} VP · ${m.sides.my.cp} CP</span><span>敵方 ${m.sides.enemy.vp} VP · ${m.sides.enemy.cp} CP</span><span>共 ${m.log.length} 筆</span></div><div class="manual-log"><input id="manualMatchLog" maxlength="120" placeholder="手動記錄事件…" onkeydown="if(event.key==='Enter')addManualMatchLog()"><button onclick="addManualMatchLog()">＋ 新增紀錄</button></div><div class="battle-log-list">${logs||'<div class="tracker-empty battle-log-empty">尚無戰鬥紀錄。你可以手動記事，或調整 VP、CP、先手與戰略計謀讓系統自動記錄。</div>'}</div>`;
  }
  return `<div class="match-hub"><div class="match-hub-head"><div><div class="flow-eyebrow">MATCH</div><h2>本局對戰</h2><p>戰鬥紀錄、雙方所選裝備與對戰公開資訊集中在這裡，桌邊不必再往上找。</p></div><div class="match-hub-status"><b>TP ${m.tp} · ${trackerSideName(m.initiative)}先手</b><span>我 ${m.sides.my.vp}VP / ${m.sides.my.cp}CP · 敵 ${m.sides.enemy.vp}VP / ${m.sides.enemy.cp}CP</span>${missionSummary()?`<span>${esc(missionSummary())}</span>`:""}</div></div>${syncPanel()}${battleRoster?"":`<div class="battle-start-cta"><button onclick="beginBattleSetup()">開始新對戰・選擇出戰特工</button></div>`}${tabs}${body}</div>`;
}

function globalRuleItems(){
 const original=S.team,all=[],shared=new Set();
 try{
  Object.keys(TEAMS).forEach(teamId=>{
   S.team=teamId;
   items().forEach(item=>{
    const universal=["核心","武器規則","對戰流程","Crit Ops","Kill Op","Tac Ops","地圖","通用裝備"].includes(item.kind);
    const key=item.kind+":"+item.id;
    if(universal&&shared.has(key))return;
    if(universal)shared.add(key);
    all.push({...item,_teamId:teamId,_teamName:TEAMS[teamId].name,_universal:universal});
   });
  });
 }finally{S.team=original}
 return all;
}
function openGlobalRule(teamId,kind,id){
 S.team=teamId;
 localStorage.setItem("ktTeam",teamId);
 S.view="team";S.tab="全部";S.subtab="全部";S.globalFocusId=id;
 S.q="";
 const input=document.querySelector("#q");if(input)input.value="";
 document.querySelectorAll(".nav").forEach(b=>b.classList.toggle("on",b.dataset.view==="team"));
 render();
 const card=[...document.querySelectorAll("#content .card[data-result-id]")].find(x=>x.dataset.resultId===id);
 card?.scrollIntoView({block:"center"});
}
function ruleSearchSnippet(data){
 const values=Array.isArray(data)?data:(data&&typeof data==="object"?Object.values(data):[data]);
 return String(values.filter(y=>typeof y==="string").slice(0,3).join(" · ")).slice(0,180);
}
function loadMoreGlobalRules(){S.globalResultLimit=(S.globalResultLimit||20)+20;render()}
function renderGlobalRules(){
 const groups=NAV_GROUPS.all,tabs=Object.keys(groups);
 if(!tabs.includes(S.tab)){S.tab="全部";S.subtab="全部"}
 const subs=groups[S.tab]||[];
 if(S.subtab!=="全部"&&!subs.includes(S.subtab))S.subtab="全部";
 document.querySelector("#tabs").innerHTML=
  `<div class="main-tabs">${tabs.map(t=>`<button class="tab ${S.tab===t?"on":""}" onclick="tab('${t}')">${t}</button>`).join("")}</div>`+
  (subs.length?`<div class="subtabs">${["全部",...subs].map(t=>`<button class="subtab ${S.subtab===t?"on":""}" onclick="subtab('${t}')">${t}</button>`).join("")}</div>`:"");
 let results=globalRuleItems();
 if(S.tab!=="全部"){
  const active=S.subtab!=="全部"?[S.subtab]:groups[S.tab];
  if(active.length)results=results.filter(x=>active.includes(x.kind));
 }
 if(S.q)results=results.map((x,i)=>({...x,_rank:searchRank(x,S.q),_order:i}))
  .filter(x=>x._rank>=0).sort((a,b)=>b._rank-a._rank||a._order-b._order);
 const total=results.length;
 const limit=S.globalResultLimit||20;
 const shown=results.slice(0,limit);
 const rendered=shown.map(x=>{
  const title=itemTitle(x),source=itemSource(x);
  const attrs=` data-result-id="${esc(x.id)}" data-result-title="${esc(title)}" data-result-source="${esc(source)}" data-global-team="${esc(x._teamId)}"`;
  return x.html.replace(/<div class="([^"]*\\bcard\\b[^"]*)"/,(_,classes)=>`<div class="${classes}"${attrs}`);
 }).join("");
 const more=total>shown.length?`<button type="button" class="global-load-more" onclick="loadMoreGlobalRules()">載入更多（目前 ${shown.length}／${total} 筆）</button>`:"";
 document.querySelector("#content").innerHTML=`<div class="global-rule-search">
 ${!S.q?'<div class="global-rule-hint">搜尋全部已收錄隊伍與共通規則；也可以透過上方分類篩選。下方顯示部分規則，輸入關鍵字可縮小範圍。</div>':""}
 <div class="count">${total} 筆結果${S.q?' · 已依相關度排序':''}</div>
 ${shown.length?`<div class="grid">${rendered}</div>${more}`:'<div class="empty">找不到符合的規則</div>'}
 </div>`;
 renderRecentViewed();
}
function render(){
  const isFlow=S.view==="flow";
  const isMatch=S.view==="match";
  document.querySelector(".sticky").classList.toggle("flow-hidden",isFlow||isMatch);
  document.querySelector(".matchup").classList.toggle("flow-hidden",S.view!=="team");
  document.querySelector("#tabs").classList.toggle("flow-hidden",isFlow||isMatch);
  const myReferenceTeam=battleRoster?.myTeam||S.myTeam;
  const enemyReferenceTeam=battleRoster?.enemyTeam||S.enemyTeam;
  document.querySelector("#referenceTeamSelect").value=S.team;
  document.querySelector("#myTeamName").textContent=TEAMS[myReferenceTeam]?.name||myReferenceTeam;
  document.querySelector("#enemyTeamName").textContent=TEAMS[enemyReferenceTeam]?.name||enemyReferenceTeam;
  document.querySelectorAll("#sideSwitch button").forEach(b=>{
    const target=b.dataset.side==="my"?myReferenceTeam:enemyReferenceTeam;
    b.classList.toggle("on",S.team===target);
    b.setAttribute("aria-pressed",String(S.team===target));
  });
  document.querySelector("#navTeamName").textContent=team().name;
  if(isFlow){ renderFlow(); return; }
  if(isMatch){ renderMatchHub(); return; }
  if(S.view==="all"){renderGlobalRules();return;}
  const groups=NAV_GROUPS[S.view==="team"?"team":"all"];
  const tabs=Object.keys(groups);
  if(!tabs.includes(S.tab)){S.tab="全部";S.subtab="全部";}
  const subs=groups[S.tab]||[];
  if(S.subtab!=="全部"&&!subs.includes(S.subtab))S.subtab="全部";
  document.querySelector("#tabs").innerHTML=
    `<div class="main-tabs">${tabs.map(t=>`<button class="tab ${S.tab===t?"on":""}" onclick="tab('${t}')">${t}</button>`).join("")}</div>`+
    (subs.length?`<div class="subtabs">${["全部",...subs].map(t=>`<button class="subtab ${S.subtab===t?"on":""}" onclick="subtab('${t}')">${t}</button>`).join("")}</div>`:"");
  let a=items();
  if(S.view==="team")a=a.filter(x=>["小隊資訊","陣營規則","戰略計謀","交戰計謀","Tac Ops","通用裝備","陣營裝備","特工"].includes(x.kind)||x.id===S.globalFocusId);
  if(S.view==="fav")a=a.filter(x=>S.fav.has(S.team+":"+x.id));
  if(S.tab!=="全部"){
    const kinds=groups[S.tab]||[];
    const active=S.subtab!=="全部"?[S.subtab]:kinds;
    if(active.length)a=a.filter(x=>active.includes(x.kind));
  }
  if(S.q){
    a=a.map((x,index)=>({...x,_rank:searchRank(x,S.q),_order:index})).filter(x=>x._rank>=0).sort((a,b)=>b._rank-a._rank||a._order-b._order);
  }
  const rendered=a.map(x=>{
    const title=itemTitle(x),source=itemSource(x);
    const attrs=` data-result-id="${esc(x.id)}" data-result-title="${esc(title)}" data-result-source="${esc(source)}"`;
    let html=x.html.replace(/<div class="([^"]*\bcard\b[^"]*)"/,(_,classes)=>`<div class="${classes}"${attrs}`);
    if(S.q) html=html.replace(/(<h3[^>]*>[\s\S]*?<\/h3>)/i,`$1<div class="search-result-source">${esc(source)}</div>`);
    return html;
  }).join("");
  document.querySelector("#content").innerHTML=a.length
    ? `<div class="count"><span class="team-accent">${esc(team().name)}</span> · ${a.length} 筆結果${S.q?' · 已依相關度排序':''}</div><div class="grid">${rendered}</div>`
    : `<div class="empty">找不到符合的規則</div>`;
  renderRecentViewed();
}

function tab(t){S.tab=t;S.subtab="全部";S.open.clear();S.globalResultLimit=20;render()}
function subtab(t){S.subtab=t;S.open.clear();S.globalResultLimit=20;render()}
function openRule(instance,teamId=S.team){
  // Every explanation uses one shared selection state. A weapon profile is
  // the only permitted parent; at most one nested rule may be expanded.
  // Re-rendering used to destroy native <details> open state (including
  // equipment descriptions), making keyword clicks appear to collapse them.
  const openDetails=[...document.querySelectorAll("#content details")]
    .map((node,index)=>node.open?index:-1).filter(index=>index>=0);
  const contentNode=document.querySelector("#content");
  const contentScroll=contentNode?.scrollTop||0;
  const pageScroll=window.scrollY;
  const key=teamId+":"+instance;
  const wasOpen=S.open.has(key);
  const isProfile=instance.startsWith("weapon-profile:");
  const parent=(!isProfile&&instance.startsWith("wp:"))?[...S.open].find(x=>x.startsWith(S.team+":weapon-profile:")):null;
  S.open.clear();
  if(isProfile){
    if(!wasOpen)S.open.add(key);
  }else{
    if(parent)S.open.add(parent);
    if(!wasOpen)S.open.add(key);
  }
  render();
  const details=document.querySelectorAll("#content details");
  openDetails.forEach(index=>{if(details[index])details[index].open=true;});
  if(contentNode)contentNode.scrollTop=contentScroll;
  window.scrollTo({top:pageScroll,behavior:"instant"});
}
function fav(id,teamId=S.team){const k=teamId+":"+id;S.fav.has(k)?S.fav.delete(k):S.fav.add(k);localStorage.setItem("ktFav",JSON.stringify([...S.fav]));render()}

function setActiveSide(side,{resetOpen=true}={}){
  S.side=side==="enemy"?"enemy":"my";
  S.team=(battleRoster?.[S.side+"Team"])||(S.side==="enemy"?S.enemyTeam:S.myTeam);
  localStorage.setItem("ktSide",S.side);
  localStorage.setItem("ktTeam",S.team);
  if(resetOpen){S.open.clear();S.flowOpen.clear();}
  render();
}

function bindUI(){
  document.querySelector("#q").addEventListener("input",e=>{S.q=e.target.value;S.globalResultLimit=20;render()});
  document.querySelector("#content").addEventListener("click",e=>{
    const globalCard=e.target.closest(".card[data-global-team]");
    if(globalCard&&S.view==="all"){
      S.team=globalCard.dataset.globalTeam;
    }
  },true);
  document.querySelector("#content").addEventListener("click",e=>{
    const card=e.target.closest(".card[data-result-id]");
    if(card) rememberViewed(card.dataset.resultId,card.dataset.resultTitle,card.dataset.resultSource);
  });
  document.querySelector("#referenceTeamSelect").addEventListener("change",e=>{
    S.team=e.target.value;
    localStorage.setItem("ktTeam",S.team);
    S.open.clear();
    S.flowOpen.clear();
    render();
  });
  document.querySelectorAll("#sideSwitch button").forEach(b=>b.addEventListener("click",()=>setActiveSide(b.dataset.side)));
  document.querySelectorAll(".nav").forEach(b=>b.onclick=()=>{
    document.querySelectorAll(".nav").forEach(x=>x.classList.remove("on"));
    b.classList.add("on");
    S.view=b.dataset.view;
    S.globalFocusId=null;
    S.tab="全部";
    S.subtab="全部";
    render();
    if(S.view==="match") document.querySelector("#content")?.scrollIntoView({block:"start"});
  });
}

function setupPWA(){
  let deferredPrompt=null;
  const installBtn=document.querySelector("#installBtn");
  const installNote=document.querySelector("#installNote");

  window.addEventListener("beforeinstallprompt",e=>{
    e.preventDefault();
    deferredPrompt=e;
    installBtn.style.display="block";
  });

  installBtn.addEventListener("click",async()=>{
    if(deferredPrompt){
      deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      deferredPrompt=null;
      installBtn.style.display="none";
    }else{
      installNote.textContent="iPhone / iPad：Safari 分享 → 加入主畫面。";
      installNote.classList.add("show");
    }
  });

  document.querySelector("#appVersion").textContent=`v${APP_VERSION}`;
  document.querySelector("#updateBtn").addEventListener("click",()=>checkForUpdate(true));
  document.querySelector("#updateNow").addEventListener("click",applyUpdate);
  document.querySelector("#updateLater").addEventListener("click",()=>{document.querySelector("#updateBanner").hidden=true});
  if(!("serviceWorker" in navigator))return;
  let hadController=Boolean(navigator.serviceWorker.controller),reloading=false;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{
    // The first install also takes control of the page; only a replacement needs a reload.
    if(!hadController){hadController=true;return}
    if(reloading)return;
    reloading=true;location.reload();
  });
  window.addEventListener("load",async()=>{
    try{
      swRegistration=await navigator.serviceWorker.register("./service-worker.js",{updateViaCache:"none"});
      const watch=worker=>worker?.addEventListener("statechange",showUpdateIfReady);
      watch(swRegistration.installing);
      swRegistration.addEventListener("updatefound",()=>watch(swRegistration.installing));
      checkForUpdate();
    }catch(err){console.error(err)}
  });
  // An installed app is usually resumed, not reloaded, so check again whenever it comes back to the front.
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&Date.now()-lastUpdateCheck>60000)checkForUpdate()});
}

// Keep in step with VERSION.txt and the cache name in service-worker.js.
const APP_VERSION="2.21.0";
let swRegistration=null,lastUpdateCheck=0,updateLabelTimer=0;
function setUpdateLabel(text,temporary=false){
  const btn=document.querySelector("#updateBtn");
  clearTimeout(updateLabelTimer);
  btn.textContent=text;
  if(temporary)updateLabelTimer=setTimeout(()=>{btn.textContent="檢查更新"},3000);
}
function showUpdateIfReady(){
  if(!swRegistration?.waiting||!navigator.serviceWorker.controller)return false;
  document.querySelector("#updateBanner").hidden=false;
  setUpdateLabel("有新版本");
  return true;
}
function workerSettled(worker){
  return new Promise(resolve=>{
    const done=()=>{if(worker.state!=="installing")resolve(worker.state)};
    worker.addEventListener("statechange",done);done();
  });
}
async function checkForUpdate(manual=false){
  if(!swRegistration){if(manual)setUpdateLabel("此瀏覽器不支援",true);return}
  lastUpdateCheck=Date.now();
  if(manual)setUpdateLabel("檢查中…");
  try{
    await swRegistration.update();
    const worker=swRegistration.installing;
    if(worker){
      if(manual)setUpdateLabel("下載新版本中…");
      if(await workerSettled(worker)==="redundant")throw new Error("update download failed");
    }
    if(!showUpdateIfReady()&&manual)setUpdateLabel("已是最新版本",true);
  }catch(err){
    if(!showUpdateIfReady()&&manual)setUpdateLabel(navigator.onLine?"檢查失敗，請再試":"目前離線",true);
  }
}
function applyUpdate(){
  if(battleDraft&&!confirm("正在建立對戰，現在更新會遺失尚未完成的設定。要更新嗎？"))return;
  const btn=document.querySelector("#updateNow");
  btn.disabled=true;btn.textContent="更新中…";
  swRegistration?.waiting?.postMessage("SKIP_WAITING");
  // controllerchange normally reloads at once; this covers an update another tab already applied.
  setTimeout(()=>location.reload(),4000);
}

(()=>{
  try{
    loadData();
    bindUI();
    setupPWA();
    syncInit();
    render();
  }catch(err){
    console.error(err);
    document.querySelector("#content").innerHTML='<div class="empty">規則資料載入失敗，請重新整理頁面。</div>';
  }
})();