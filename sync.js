// Two-phone match sync. One player opens a room and acts as host; the phones then talk directly over WebRTC
// (vendor/peerjs.min.js). The public PeerJS broker only introduces them; match data is never stored there.
//
// Each phone owns its own side and always sends a whole snapshot of it, never what it received from the other
// player. Reconnects therefore converge by simply sending the snapshot again. State both players may change
// (turning point, initiative, map and Crit Op) carries a revision number; on a tie the host wins.
const SYNC_KEY="ktSyncSession";
// Sent to the public broker, so it deliberately says nothing about this app.
const SYNC_ID_PREFIX="r7m2q9-";
// A room nobody has connected to for this long is over; without this it would keep the opponent's side locked.
const SYNC_EXPIRE_MS=12*60*60*1000;
const SYNC_RETRY_MS=3000,SYNC_PING_MS=8000,SYNC_SILENT_MS=26000,SYNC_CONNECT_MS=15000;
// PeerJS's default relay servers no longer exist, so the phones must be able to reach each other directly.
const SYNC_ICE={iceServers:[{urls:"stun:stun.l.google.com:19302"}]};
let syncSession=null;
let syncNet={gen:0,status:"off",peer:null,conn:null,retry:0,attempts:0,lastSent:"",lastRaw:"",lastSeen:0,pushTimer:0,notice:""};
let syncJoinCode="";

const syncActive=()=>Boolean(syncSession);
const syncPlaying=()=>Boolean(syncSession?.playingNo);
// While a synced match runs, the opponent's side belongs to the opponent's phone.
function syncLocked(side){return side==="enemy"&&syncPlaying()}
const syncOnline=()=>syncNet.status==="online";
function syncSave(){
  if(syncSession)localStorage.setItem(SYNC_KEY,JSON.stringify(syncSession));
  else localStorage.removeItem(SYNC_KEY);
}
function syncRandom(bytes=12){return [...crypto.getRandomValues(new Uint8Array(bytes))].map(x=>x.toString(16).padStart(2,"0")).join("")}
function syncNewCode(){return String(crypto.getRandomValues(new Uint32Array(1))[0]%900000+100000)}

/* ---------- what this phone sends ---------- */
function syncMissionState(){const m=ensureMatchMission();return {zones:[...m.zones],group:m.group,zone:m.zone||null,map:Number.isInteger(m.map)?m.map:null,crit:m.crit||null}}
function syncTurnState(){
  const m=ensureMatchTracker(),mine=m.initiative==="my";
  return {tp:m.tp,initiative:mine===(syncSession.role==="host")?"host":"guest"};
}
function syncOwnRoster(roster=battleRoster){
  return {team:roster.myTeam,ops:roster.my||[],weapons:roster.weapons?.my||{},marks:roster.marks?.my||{},chapterTactics:roster.chapterTactics?.my||{},kustom:roster.kustom?.my||"",equipment:roster.equipment?.my||[],equipmentOptions:roster.equipmentOptions?.my||{}};
}
function syncOwnTeam(){return battleDraftTeams?.my||syncSession.pending?.roster.team||(syncPlaying()&&battleRoster?.myTeam)||S.myTeam}
// Raise the revision when this player changed shared state since the last snapshot.
function syncTrackShared(){
  const s=syncSession,now={mission:JSON.stringify(syncMissionState())};
  if(syncPlaying())now.turn=JSON.stringify(syncTurnState());
  for(const key of Object.keys(now))if(now[key]!==s.shared[key]){s.shared[key]=now[key];s.rev[key]++}
}
function syncSnapshot(){
  const s=syncSession,out={type:"state",version:APP_VERSION,team:syncOwnTeam(),readyNo:s.readyNo,playingNo:s.playingNo,mission:{rev:s.rev.mission,...syncMissionState()},rosters:{}};
  // A prepared roster is secret until both players are ready for the same match.
  if(s.readyNo&&s.pending&&(s.peer?.readyNo===s.readyNo||s.peer?.playingNo===s.readyNo))out.rosters[s.readyNo]=s.pending.roster;
  if(syncPlaying()){
    const m=ensureMatchTracker(),x=m.sides.my;
    out.rosters[s.playingNo]=syncOwnRoster();
    out.turn={rev:s.rev.turn,...syncTurnState()};
    // An unrevealed Tac Op is only reported as chosen; its name never leaves this phone.
    out.side={cp:x.cp,vp:x.vp,cards:x.cards,usedPloys:x.usedPloys,usedFirefightPloys:x.usedFirefightPloys,usedStrategicGambits:x.usedStrategicGambits,lugger:Boolean(x.hearthkynLuggerCPGranted),tacOpChosen:Boolean(x.tacOp),tacOp:x.tacOpRevealed?x.tacOp:""};
    out.log=m.log.filter(e=>!e.remote).slice(0,200).map(({id,tp,text,at})=>({id,tp,text,at}));
  }
  return out;
}
function syncPush(){
  if(!syncSession||syncNet.pushTimer)return;
  syncNet.pushTimer=setTimeout(()=>{syncNet.pushTimer=0;syncFlush()},60);
}
function syncFlush(){
  if(!syncSession)return;
  syncTrackShared();syncSave();
  if(!syncOnline())return;
  syncSession.usedAt=Date.now();
  const text=JSON.stringify(syncSnapshot());
  if(text===syncNet.lastSent)return;
  syncNet.lastSent=text;
  syncNet.conn.send(text);
}

/* ---------- checking what the other phone sent ----------
   Everything below comes from another device, so only values that exist in this app's own data are accepted. */
const syncInt=(v,max)=>Number.isInteger(v)&&v>=0?Math.min(v,max):0;
const syncObject=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const syncKnownTeam=id=>typeof id==="string"&&Object.hasOwn(TEAMS,id);
function syncCleanRoster(r){
  r=syncObject(r);
  if(!syncKnownTeam(r.team)||!Array.isArray(r.ops)||!r.ops.length||r.ops.length>20)return null;
  const team=TEAMS[r.team],byId=new Map(team.operatives.map(o=>[o.id,o]));
  if(!r.ops.every(id=>byId.has(id)))return null;
  const keys=r.ops.map((id,i)=>[`${id}#${r.ops.slice(0,i).filter(x=>x===id).length}`,byId.get(id)]);
  const weapons={},marks={},tactics=syncObject(r.chapterTactics),rawWeapons=syncObject(r.weapons),rawMarks=syncObject(r.marks);
  for(const [key,op] of keys){
    if(Array.isArray(rawWeapons[key]))weapons[key]=rawWeapons[key].filter(i=>Number.isInteger(i)&&op.weapons?.[i]);
    if(LEG_MARKS.some(([m])=>m===rawMarks[key]))marks[key]=rawMarks[key];
  }
  const tactic=v=>AOD_CHAPTER_TACTICS.includes(v)?v:"";
  const known=new Set([...(team.equipment||[]).map(e=>`e:${e[0]}`),...UNIVERSAL_EQUIPMENT.map(e=>`ue:${e[0]}`)]);
  const equipment=Array.isArray(r.equipment)?[...new Set(r.equipment)].filter(k=>known.has(k)).slice(0,8):[];
  const equipmentOptions={};
  for(const key of equipment){
    const names=Object.entries(syncObject(syncObject(r.equipmentOptions)[key])).filter(([n,q])=>n.length<=40&&Number.isInteger(q)&&q>0&&q<=9).slice(0,12);
    if(names.length)equipmentOptions[key]=Object.fromEntries(names);
  }
  return {team:r.team,ops:[...r.ops],weapons,marks,chapterTactics:{primary:tactic(tactics.primary),secondary:tactic(tactics.secondary)},kustom:NOBZ_KUSTOM_RULES.includes(r.kustom)?r.kustom:"",equipment,equipmentOptions};
}
function syncCleanLog(list){
  if(!Array.isArray(list))return [];
  return list.slice(0,200).filter(e=>e&&/^\d{10,16}-[a-z0-9]{0,10}$/.test(e.id)&&typeof e.text==="string").map(e=>({
    id:e.id,tp:Math.max(1,syncInt(e.tp,4)),at:String(e.at||"").slice(0,12),remote:true,
    // The other player's phone wrote this from their point of view.
    text:e.text.slice(0,200).replace(/我方|敵方/g,x=>x==="我方"?"敵方":"我方")
  }));
}
function syncCleanMission(m){
  const zones=Array.isArray(m.zones)?OPS_MAPS.map(z=>z.id).filter(id=>m.zones.includes(id)):[];
  const zone=OPS_MAPS.find(z=>z.id===m.zone);
  const ok=zone&&Number.isInteger(m.map)&&m.map>=0&&m.map<zone.maps.length;
  // Keep the sender's order so both phones produce the same text for the same choice.
  zones.sort((a,b)=>m.zones.indexOf(a)-m.zones.indexOf(b));
  return {zones,group:syncInt(m.group,3),zone:ok?zone.id:null,map:ok?m.map:null,crit:CRIT_OPS.some(x=>x[0]===m.crit)?m.crit:null};
}

/* ---------- applying it ---------- */
function syncSharedIsNewer(key,rev){return Number.isInteger(rev)&&(rev>syncSession.rev[key]||(rev===syncSession.rev[key]&&syncSession.role==="guest"))}
function syncApplyState(msg){
  const s=syncSession;
  s.peer={team:syncKnownTeam(msg.team)?msg.team:"",version:String(msg.version||"").slice(0,20),readyNo:syncInt(msg.readyNo,9999),playingNo:syncInt(msg.playingNo,9999)};
  if(battleDraftTeams&&s.peer.team){battleDraftTeams.enemy=s.peer.team;if(battleDraft)battleDraft.enemy=[]}
  syncTrackShared();
  const mission=syncObject(msg.mission);
  let missionChanged=false;
  if(syncSharedIsNewer("mission",mission.rev)){
    const before=s.shared.mission;
    matchMission=syncCleanMission(mission);
    localStorage.setItem(MISSION_KEY,JSON.stringify(ensureMatchMission()));
    s.rev.mission=mission.rev;s.shared.mission=JSON.stringify(syncMissionState());
    missionChanged=before!==s.shared.mission;
  }
  const rosters=syncObject(msg.rosters);
  let started=false;
  if(s.readyNo&&s.pending&&rosters[s.readyNo]){
    const roster=syncCleanRoster(rosters[s.readyNo]);
    if(roster){syncStartMatch(roster);started=true}
    else syncNet.notice="讀不到對手的隊伍，請雙方都更新到最新版本後再試。";
  }
  if(syncPlaying()&&s.peer.playingNo===s.playingNo)syncApplyMatch(msg,rosters[s.playingNo]);
  syncSave();
  syncPush();
  if(started)render();else syncRefresh(missionChanged);
}
function syncApplyMatch(msg,rawRoster){
  const s=syncSession,m=ensureMatchTracker(),x=m.sides.enemy,side=syncObject(msg.side),turn=syncObject(msg.turn);
  const roster=syncCleanRoster(rawRoster);
  if(roster)syncSetEnemyRoster(roster);
  const strings=v=>Array.isArray(v)?v.filter(id=>typeof id==="string"&&id.length<=120).slice(0,60):[];
  x.cp=syncInt(side.cp,99);x.vp=syncInt(side.vp,99);
  INITIATIVE_CARDS.forEach(c=>x.cards[c]=syncInt(syncObject(side.cards)[c],9));
  x.usedPloys=strings(side.usedPloys);x.usedFirefightPloys=strings(side.usedFirefightPloys);x.usedStrategicGambits=strings(side.usedStrategicGambits);
  x.hearthkynLuggerCPGranted=side.lugger===true;
  const revealed=(TAC_ARCHETYPES[battleRoster.enemyTeam]||[]).length&&TAC_OPS.some(op=>op[3]===side.tacOp&&TAC_ARCHETYPES[battleRoster.enemyTeam].includes(op[0]));
  x.tacOp=revealed?side.tacOp:"";x.tacOpRevealed=Boolean(revealed);x.tacOpHidden=side.tacOpChosen===true&&!revealed;
  if(syncSharedIsNewer("turn",turn.rev)&&["host","guest"].includes(turn.initiative)){
    const tp=Math.max(1,syncInt(turn.tp,4));
    if(tp>m.tp)clearTurnMarks(m.sides.my);
    m.tp=tp;m.initiative=turn.initiative===s.role?"my":"enemy";
    s.rev.turn=turn.rev;s.shared.turn=JSON.stringify(syncTurnState());
  }
  m.log=[...m.log.filter(e=>!e.remote),...syncCleanLog(msg.log)].sort((a,b)=>parseInt(b.id)-parseInt(a.id));
  localStorage.setItem("ktMatchTracker",JSON.stringify(m));
}
function syncSetEnemyRoster(roster){
  battleRoster.enemyTeam=roster.team;battleRoster.enemy=roster.ops;
  for(const key of ["weapons","marks","chapterTactics","kustom","equipment","equipmentOptions"])battleRoster[key]={...battleRoster[key],enemy:roster[key]};
  localStorage.setItem(ROSTER_KEY,JSON.stringify(battleRoster));
}
// Called when this player's setup is finished: hold the roster back until the opponent is ready too.
function syncSetReady(roster,tacOp){
  const s=syncSession,theirs=s.peer?.playingNo||0;
  s.pending={roster:syncOwnRoster(roster),tacOp};
  s.readyNo=theirs>s.playingNo?theirs:s.playingNo+1;
  syncSave();syncPush();render();
}
function syncCancelReady(){
  if(!syncSession?.readyNo)return;
  syncSession.readyNo=0;syncSession.pending=null;
  syncSave();syncPush();
  if(battleDraft)render();else beginBattleSetup();
}
function syncStartMatch(enemy){
  const s=syncSession,{roster:my,tacOp}=s.pending;
  const both=key=>({my:my[key],enemy:enemy[key]});
  s.playingNo=s.readyNo;s.readyNo=0;s.pending=null;
  commitBattle({myTeam:my.team,enemyTeam:enemy.team,my:my.ops,enemy:enemy.ops,weapons:both("weapons"),marks:both("marks"),chapterTactics:both("chapterTactics"),kustom:both("kustom"),equipment:both("equipment"),equipmentOptions:both("equipmentOptions")},{my:tacOp,enemy:""},s.role==="host"?"my":"enemy",s.role==="host");
  s.rev.turn=1;s.shared.turn=JSON.stringify(syncTurnState());
  syncNet.notice="";
}

/* ---------- connection ---------- */
function syncLoadLibrary(){
  if(window.Peer)return Promise.resolve();
  return syncNet.library||(syncNet.library=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="vendor/peerjs.min.js";
    script.onload=resolve;
    script.onerror=()=>{syncNet.library=null;script.remove();reject(new Error("PeerJS did not load"))};
    document.head.append(script);
  }));
}
function syncTeardown(){
  syncNet.gen++;clearTimeout(syncNet.retry);
  const {peer,conn}=syncNet;
  syncNet.peer=syncNet.conn=null;syncNet.lastSent=syncNet.lastRaw="";
  try{conn?.close()}catch{}
  try{peer?.destroy()}catch{}
}
function syncSetStatus(status){if(syncNet.status!==status){syncNet.status=status;syncRefresh()}}
function syncRetry(){
  if(!syncSession)return;
  syncTeardown();
  syncNet.attempts++;
  syncSetStatus("retry");
  syncNet.retry=setTimeout(syncConnect,Math.min(SYNC_RETRY_MS*syncNet.attempts,15000));
}
async function syncConnect(){
  const s=syncSession;if(!s)return;
  syncTeardown();
  const gen=syncNet.gen,current=()=>gen===syncNet.gen&&syncSession===s;
  if(syncNet.status!=="retry")syncSetStatus("connecting");
  try{await syncLoadLibrary()}catch(err){console.error(err);if(current())syncRetry();return}
  if(!current())return;
  const id=SYNC_ID_PREFIX+s.code;
  // A fixed broker token lets the host take the same room id back at once after the phone was locked or reloaded.
  const peer=syncNet.peer=new Peer(s.role==="host"?id:`${id}-${syncRandom(6)}`,{debug:0,token:s.brokerToken,config:SYNC_ICE,...window.KT_SYNC_PEER_OPTIONS});
  if(s.role==="guest")setTimeout(()=>{if(current()&&!syncOnline())syncRetry()},SYNC_CONNECT_MS);
  peer.on("open",()=>{
    if(!current())return;
    if(s.role==="guest")syncAttach(peer.connect(id,{reliable:true}),gen);
    else if(!syncOnline()){syncNet.attempts=0;syncSetStatus("waiting")}
  });
  peer.on("connection",conn=>{if(current()&&s.role==="host")syncAttach(conn,gen)});
  peer.on("disconnected",()=>{
    if(!current())return;
    // Only the introduction service was lost. Keep an open match connection and register again quietly.
    if(syncOnline())setTimeout(()=>{if(current()&&peer.disconnected&&!peer.destroyed)peer.reconnect()},SYNC_RETRY_MS);
    else syncRetry();
  });
  peer.on("error",err=>{
    if(!current()||(syncOnline()&&err.type!=="unavailable-id"))return;
    if(err.type==="unavailable-id"&&s.role==="host"&&!s.peerToken){s.code=syncNewCode();syncSave();syncConnect();return}
    if(err.type==="peer-unavailable"&&!s.peerToken){syncEnd("找不到這個房間。請確認房號，並請對手先開好房間。");return}
    syncRetry();
  });
}
function syncAttach(conn,gen){
  const s=syncSession,live=()=>gen===syncNet.gen&&syncSession===s;
  const hello=()=>conn.send(JSON.stringify({type:"hello",token:s.token,version:APP_VERSION}));
  // The guest introduces itself; the host answers only a guest it accepts.
  conn.on("open",()=>{if(live()&&s.role==="guest")hello()});
  conn.on("data",data=>{
    if(!live()||typeof data!=="string"||data.length>200000)return;
    let msg;try{msg=syncObject(JSON.parse(data))}catch{return}
    if(msg.type==="hello"){syncWelcome(conn,msg,hello);return}
    if(msg.type==="full"&&s.role==="guest"){syncEnd("這個房間已經有兩位玩家。");return}
    if(syncNet.conn!==conn)return;
    syncNet.lastSeen=Date.now();
    if(msg.type==="ping"){conn.send('{"type":"pong"}');return}
    if(msg.type==="bye"){syncPeerLeft();return}
    if(msg.type==="state"&&data!==syncNet.lastRaw){syncNet.lastRaw=data;syncApplyState(msg)}
  });
  const lost=()=>{if(live()&&syncNet.conn===conn)syncDropped()};
  conn.on("close",lost);conn.on("error",lost);
}
// The first guest to join keeps the room: later connections must present the same token.
function syncWelcome(conn,msg,hello){
  const s=syncSession;
  if(typeof msg.token!=="string"||!/^[0-9a-f]{24}$/.test(msg.token))return;
  if(s.peerToken&&s.peerToken!==msg.token){
    if(s.role==="host"){conn.send('{"type":"full"}');setTimeout(()=>conn.close(),1000)}
    return;
  }
  s.peerToken=msg.token;s.usedAt=Date.now();syncSave();
  if(s.role==="host")hello();
  const old=syncNet.conn;
  syncNet.conn=conn;syncNet.lastSeen=Date.now();syncNet.lastSent=syncNet.lastRaw="";syncNet.attempts=0;syncNet.notice="";
  if(old&&old!==conn)old.close();
  syncSetStatus("online");
  syncFlush();
}
function syncDropped(){
  // The host stays registered and simply waits; the guest dials again.
  if(syncSession.role==="host"&&syncNet.peer?.open){const old=syncNet.conn;syncNet.conn=null;syncNet.lastSent=syncNet.lastRaw="";old?.close();syncSetStatus("waiting")}
  else syncRetry();
}
function syncPeerLeft(){
  if(syncSession.role==="guest"){syncEnd("對手已關閉房間，本局改為單機紀錄。");return}
  Object.assign(syncSession,{peerToken:"",peer:null,playingNo:0,readyNo:0,pending:null});
  syncNet.notice="對手已離開房間，本局改為單機紀錄。";
  syncSave();syncDropped();render();
}
function syncEnd(notice=""){
  syncTeardown();
  syncSession=null;syncNet.status="off";syncNet.attempts=0;syncNet.notice=notice;
  syncSave();render();
}
function syncBegin(role,code){
  syncNet.notice="";
  syncSession={role,code,token:syncRandom(),brokerToken:syncRandom(),peerToken:"",readyNo:0,playingNo:0,pending:null,peer:null,rev:role==="host"?{mission:1,turn:1}:{mission:0,turn:0},shared:{mission:JSON.stringify(syncMissionState()),turn:""},usedAt:Date.now()};
  syncSave();syncConnect();render();
}
function syncOpenRoom(){if(!syncSession)syncBegin("host",syncNewCode())}
function syncJoinRoom(){
  if(syncSession)return;
  const code=(document.querySelector("#syncCode")?.value||"").replace(/\D/g,"");
  if(!/^\d{6}$/.test(code)){syncNet.notice="請輸入 6 位數房號。";syncJoinCode=code;syncRefresh();return}
  syncJoinCode="";syncBegin("guest",code);
}
function syncLeave(){
  if(!syncSession||!confirm("離開房間？本局紀錄會保留在這支手機，之後改為自己記錄雙方。"))return;
  const {conn}=syncNet;
  if(conn&&syncOnline()){try{conn.send('{"type":"bye"}')}catch{}syncNet.conn=null;const {peer}=syncNet;syncNet.peer=null;setTimeout(()=>{conn.close();peer?.destroy()},400)}
  syncEnd();
}
async function syncShare(){
  const url=`${location.origin}${location.pathname}#room=${syncSession.code}`,text=`Kill Team 對戰房號：${syncSession.code}`;
  try{
    if(navigator.share){await navigator.share({text,url});return}
    await navigator.clipboard.writeText(`${text}\n${url}`);
    syncNet.notice="已複製房號與連結。";
  }catch(err){if(err?.name==="AbortError")return;syncNet.notice=`請直接告訴對手房號：${syncSession.code}`}
  syncRefresh();
}
// A phone freezes the page while locked, so check the connection as soon as the player is back.
function syncWake(){
  if(!syncSession||document.hidden)return;
  if(!syncOnline()){if(syncNet.status!=="waiting"||!syncNet.peer?.open||syncNet.peer.disconnected){syncNet.attempts=0;syncConnect()}return}
  const asked=Date.now(),conn=syncNet.conn;
  try{conn.send('{"type":"ping"}')}catch{}
  setTimeout(()=>{if(syncSession&&syncNet.conn===conn&&syncNet.lastSeen<asked)syncDropped()},4000);
}
function syncInit(){
  try{const x=JSON.parse(localStorage.getItem(SYNC_KEY)||"null");if(x&&/^\d{6}$/.test(x.code)&&["host","guest"].includes(x.role)&&x.rev&&x.shared)syncSession=x}catch{}
  if(syncSession&&!(Date.now()-syncSession.usedAt<SYNC_EXPIRE_MS)){
    syncSession=null;syncSave();
    syncNet.notice="上次的房間已過期，之後改為單機紀錄。";
  }
  const room=location.hash.match(/^#room=(\d{6})$/);
  if(room){
    history.replaceState(null,"",location.pathname+location.search);
    if(!syncSession){syncJoinCode=room[1];S.view="match";document.querySelectorAll(".nav").forEach(b=>b.classList.toggle("on",b.dataset.view==="match"))}
  }
  setInterval(()=>{
    if(!syncOnline())return;
    if(Date.now()-syncNet.lastSeen>SYNC_SILENT_MS){syncDropped();return}
    try{syncNet.conn.send('{"type":"ping"}')}catch{}
  },SYNC_PING_MS);
  document.addEventListener("visibilitychange",syncWake);
  window.addEventListener("online",syncWake);
  if(syncSession)syncConnect();
}

/* ---------- screen ---------- */
function syncStatusText(){
  const s=syncSession,met=Boolean(s.peerToken);
  if(syncOnline())return "已連線";
  if(syncNet.status==="waiting")return met?"等待對手重新連線…":"等待對手加入…";
  return met?"連線中斷，正在重新連線…":"連線中…";
}
function syncHint(){
  const s=syncSession,p=s.peer;
  if(s.readyNo)return p?.readyNo===s.readyNo?"雙方都準備好了，正在開始…":"你已準備好，等待對手完成設定。";
  if(!syncOnline()){
    const direct=syncNet.attempts?"兩支手機請連同一個 Wi-Fi，或由一人開熱點給另一人連。":"";
    return (syncPlaying()?"可以繼續記錄自己這邊，連上後會自動補上。":"")+direct;
  }
  if(p&&(p.readyNo>s.playingNo||p.playingNo>s.playingNo))return syncPlaying()?"對手已準備好下一場，請按「重新選擇出戰特工」設定你的隊伍。":"對手已準備好，等你完成設定。";
  if(syncPlaying())return "";
  return battleDraft?"只要設定自己的部分，對手的內容會自動帶入。":`雙方各自按「${battleRoster?"重新選擇出戰特工":"開始設定對戰"}」，只要設定自己的隊伍。`;
}
function syncPanel(){
  const s=syncSession,notice=syncNet.notice?`<p class="sync-notice" role="status">${esc(syncNet.notice)}</p>`:"";
  if(!s)return `<section id="syncPanel" class="match-mission sync-panel"><h3>雙人同步</h3><p class="mission-empty">兩支手機各填各的，對手的隊伍、VP、CP 會自動帶入。雙方都要有網路，建議連同一個 Wi-Fi 或手機熱點。</p><p class="mission-empty">不開房間就是單機模式：由你設定並記錄雙方，沒有網路也能用。</p>${notice}<div class="mission-actions"><button type="button" class="mission-draw" onclick="syncOpenRoom()">開房間</button><input id="syncCode" inputmode="numeric" autocomplete="off" maxlength="6" placeholder="6 位數房號" aria-label="房號" value="${esc(syncJoinCode)}" onkeydown="if(event.key==='Enter')syncJoinRoom()"><button type="button" onclick="syncJoinRoom()">加入</button></div></section>`;
  const versions=s.peer?.version&&s.peer.version!==APP_VERSION?'<p class="sync-notice" role="status">雙方的 App 版本不同，請都按右上角「檢查更新」，以免資料對不上。</p>':"";
  const hint=syncHint(),alone=!s.peerToken;
  return `<section id="syncPanel" class="match-mission sync-panel ${syncOnline()?"is-online":""}"><div class="sync-line"><span class="sync-dot" aria-hidden="true"></span><span><b>${syncStatusText()}</b>${s.peer?.team&&TEAMS[s.peer.team]?` · 對手：${esc(TEAMS[s.peer.team].name)}`:""}</span><button type="button" onclick="syncLeave()">離開</button></div>
    ${alone&&s.role==="host"?`<p class="sync-code">房號 <b>${esc(s.code)}</b></p><div class="mission-actions"><button type="button" onclick="syncShare()">分享房號</button></div>`:""}${hint?`<p class="mission-empty">${esc(hint)}</p>`:""}${versions}${notice}</section>`;
}
function syncWaitingView(){
  return `<div class="battle-setup"><h2>已準備好</h2><p>雙方都準備好之後，會同時公開隊伍與裝備並開始對戰。</p>${syncPanel()}<button onclick="syncCancelReady()">返回修改</button></div>`;
}
function syncPeerTeamBox(){
  const team=TEAMS[syncSession?.peer?.team];
  return `<div id="syncPeerTeam" class="battle-team-picker"><b>敵方小隊</b><p>${team?esc(team.name):"由對手在自己的手機選擇"}</p></div>`;
}
// Disable the opponent's controls but keep every "show effect" button usable.
function syncLockControls(root){
  if(syncPlaying())root.querySelectorAll('.tracker-side[data-side="enemy"] :is(.tracker-cp button,.tracker-stepper button,.tracker-ploy,.tracker-lugger-bonus button)').forEach(b=>{b.disabled=true});
}
// Redraw after a remote change without closing what the player is reading or typing.
function syncRefresh(missionChanged=false){
  if(S.view!=="match"){renderMatchTracker();return}
  const swap=(selector,html)=>{const el=document.querySelector(selector);if(el)el.outerHTML=html};
  if(syncSession?.readyNo){renderMatchHub();return}
  if(battleDraft){
    swap("#syncPanel",syncPanel());swap("#syncPeerTeam",syncPeerTeamBox());
    if(missionChanged)refreshMatchMission();
    return;
  }
  const root=document.querySelector("#content"),next=document.createElement("template");
  next.innerHTML=matchHubMarkup();
  if(["roster","equipment"].includes(S.matchTab)){
    for(const selector of [".match-hub-head","#syncPanel"]){const from=next.content.querySelector(selector),to=root.querySelector(selector);if(from&&to)to.replaceWith(from)}
    return;
  }
  const state=()=>({details:[...root.querySelectorAll("details")],effects:[...root.querySelectorAll(".tracker-ploy-entry")]});
  const old=state(),open=old.details.map(d=>d.open),shown=old.effects.map(e=>e.querySelector(".tracker-ploy-effect")?.hidden===false);
  const typed=[...root.querySelectorAll("input[id]")].map(i=>[i.id,i.value,i===document.activeElement]),top=window.scrollY;
  root.replaceChildren(next.content);
  const now=state();
  if(now.details.length===open.length)now.details.forEach((d,i)=>{d.open=open[i]});
  if(now.effects.length===shown.length)now.effects.forEach((e,i)=>{const b=e.querySelector(".tracker-ploy-view");if(shown[i]&&b&&e.querySelector(".tracker-ploy-effect")?.hidden)publicPloyDetail(b)});
  for(const [id,value,focused] of typed){const i=document.getElementById(id);if(i){i.value=value;if(focused)i.focus()}}
  syncLockControls(root);
  window.scrollTo(0,top);
}
