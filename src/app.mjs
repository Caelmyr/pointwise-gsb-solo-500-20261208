import {drumLimit,teeth} from './drive.mjs';
import {legacyLesson,ready,remaining,tally} from './window.mjs';
import {collars,legacy,testPositions} from './collar.mjs';
import {act,pack,start,unpack,restoreRecords} from './archive.mjs';
import {canTransfer,defaultMoves,defaultWear,kitState,previewCatch} from './kit.mjs';
import {choose,plans} from './planner.mjs';

export function view(session) {
  const clock=session.collar?.rows.length??0, staging=session.collar?.start;
  const kit=kitState(session.bench);
  const dock=session.dock;
  return {canIssue:!session.bench.seal&&!session.bench.kit&&ready(session.bench), canFit:Boolean(session.bench.seal)&&!session.bench.kit,
    canLoad:Boolean(session.collar)&&staging===null&&clock<testPositions,
    canRelease:staging!==null&&staging!==undefined, canRetain:clock===testPositions,
    hasStrokes:Boolean(session.bench.rows.length), hasMeasures:clock>0,
    kit, canInstall:!kit&&!session.bench.seal&&session.bench.rows.length===0&&session.bench.mode==='work',
    canTransfer:canTransfer(session.bench),
    canWind:!session.bench.seal&&!(kit?.transferred),
    dock,
    canOpenDock:!dock||dock.state==='empty',
    canTake:Boolean(dock)&&dock.state==='empty'&&session.bench.kit?.transferred===true,
    canPush:Boolean(dock?.ring)&&dock.state==='idle',
    canDockRelease:Boolean(dock?.ring)&&dock.state==='lifted',
    canReturn:Boolean(dock?.ring)&&(dock.state==='idle'),
    accepted:session.accepted};
}

export function sourceCsv(bench) {
  return ['source,step,former_handle,handle,swept,former_wheel,loaded,held,rollback',...bench.rows.map(r=>[
    bench.number,r.step,r.previousHandle,r.handle,r.swept,r.previousWheel,r.loaded,r.held,r.lost].join(','))].join('\n')+'\n';
}

export function receiverCsv(collar) {
  return ['seal,serial,probe,loaded,held,rollback',...collar.rows.map(r=>[
    collar.source,collar.serial,r.index+1,r.from,r.caught??'',r.rollback??''].join(','))].join('\n')+'\n';
}

export function dockCsv(dock) {
  return ['serial,ring,trial,loaded,held,rollback,allowed,result',...dock.trials.map(r=>[
    dock.serial,dock.ring,r.index,r.from,r.held,r.rollback,r.allowedRollback,r.accepted?'accepted':'rejected'].join(','))].join('\n')+'\n';
}

export function paintOld(canvas,bench) {
  const ctx=canvas.getContext('2d'), info=tally(bench.rows);
  ctx.fillStyle='#f6ebc9';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='#47362e';ctx.font='14px monospace';
  ctx.fillText(`LEVER ${bench.handle}  STROKES ${info.moves}`,13,19);
  for (const [value,label,y,tone] of [[info.forward,'FWD',42,'#a04d33'],[info.back,'RET',77,'#456965']]) {
    ctx.fillStyle='#47362e';ctx.fillText(`${label} ${String(value).padStart(2)}`,13,y+14);
    ctx.fillStyle='#dcd0b0';ctx.fillRect(78,y,141,19);
    ctx.fillStyle=tone;ctx.fillRect(78,y,Math.min(value,15)*9,19);
  }
}

export function clickWav(rows) {
  const count=rows.length*1100, bytes=new ArrayBuffer(44+count*2),data=new DataView(bytes);
  const put=(offset,label)=>[...label].forEach((char,i)=>data.setUint8(offset+i,char.charCodeAt(0)));
  put(0,'RIFF');data.setUint32(4,36+count*2,true);put(8,'WAVE');put(12,'fmt ');data.setUint32(16,16,true);
  data.setUint16(20,1,true);data.setUint16(22,1,true);data.setUint32(24,8000,true);data.setUint32(28,16000,true);
  data.setUint16(32,2,true);data.setUint16(34,16,true);put(36,'data');data.setUint32(40,count*2,true);
  rows.forEach((r,i)=>{
    const clicks=r.swept>0?r.swept:1+r.lost;
    for(let click=0;click<clicks;click++) for(let tick=0;tick<80;tick++) {
      const rate=r.swept>0?840:510-60*click;
      const phase=2*Math.PI*rate*tick/8000;
      const envelope=Math.exp(-tick/13);
      data.setInt16(44+2*(i*1100+click*175+tick),Math.round(9000*Math.sin(phase)*envelope),true);
    }
  });
  return bytes;
}

function startPage() {
  const ui=id=>document.getElementById(id);
  const el=(name,text)=>{const node=document.createElement(name);if(text!==undefined)node.textContent=text;return node;};
  let session=start('lesson',crypto.randomUUID());
  let audioUrl;
  let preview=null; // planner output is a preview only; it never moves the bench
  const localKey='ratchet-deck/save-v2';
  const blockKey='ratchet-deck/blocked-v2';
  const blocked=()=>{try{return JSON.parse(localStorage.getItem(blockKey)??'[]');}catch{return [];}};
  const persistBlocked=list=>localStorage.setItem(blockKey,JSON.stringify([...new Set(list)]));
  function download(data,filename,mime) {
    const url=URL.createObjectURL(new Blob([data],{type:mime}));
    const anchor=el('a');anchor.href=url;anchor.download=filename;anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),2500);
  }
  function updateAudio() {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl=URL.createObjectURL(new Blob([clickWav(session.bench.rows)],{type:'audio/wav'}));
    ui('audio').src=audioUrl;
  }
  function rows(id,records) {
    ui(id).replaceChildren(...records.map(record=>{
      const tr=el('tr');tr.append(...record.map(value=>el('td',value??'未读')));return tr;
    }));
  }
  function renderPlanner() {
    const state=view(session);
    const box=ui('planner-out');
    box.replaceChildren();
    if(!state.kit||state.kit.transferred){box.append(el('p','续局只在活动的承齿局内可用。'));return;}
    const p1=Number(ui('plan-p1').value),p2=Number(ui('plan-p2').value);
    const moveLimit=Number(ui('plan-budget').value);
    let result;
    try{result=plans(session.bench,{positions:[p1,p2],moveLimit,wearLimit:defaultWear});}
    catch(error){box.append(el('p',error.message));ui('plan-adopt').disabled=true;return;}
    if(!result.frontier.length){box.append(el('p','当前预算下无完整合法续局，现场保持有效，未做任何扳动。'));ui('plan-adopt').disabled=true;return;}
    const pref=Number(ui('plan-pref').value);
    const picked=choose(result.frontier,pref,session.bench.handle);
    preview=picked;
    const note=el('p',`声明默认保住第 ${pref+1} 项受载位（${[p1,p2][pref]}）的承托能力；自动采用合规安排并只实扳下一柄，另一偏好与手动操作保留。`);
    box.append(note);
    const table=el('table');
    table.append(el('thead'));table.querySelector('thead').append(el('tr'));
    for(const head of ['安排','后续扳位','耗齿',`受载${p1}承齿/退距`,`受载${p2}承齿/退距`])table.querySelector('tr').append(el('th',head));
    const body=el('tbody');
    for(const plan of result.frontier){
      const tr=el('tr');
      if(plan===picked)tr.style.fontWeight='700';
      tr.append(...[plan.route.join(' '),plan.worn.join(',')||'—',
        `${plan.catches[0].held} / ${plan.catches[0].rollback}`,`${plan.catches[1].held} / ${plan.catches[1].rollback}`]
        .map(v=>el('td',String(v))));
      body.append(tr);
    }
    table.append(body);box.append(table);
    ui('plan-adopt').disabled=false;
    ui('plan-adopt').textContent=`实扳下一柄 → ${picked.next}`;
  }
  function renderDock() {
    const state=view(session),dock=session.dock;
    ui('dock-state').textContent=dock?.ring
      ?`夹号 ${dock.serial} · 环号 ${dock.ring} · 真实轮位 ${dock.wheel} · 顶载 ${dock.top===null?'未顶载':dock.top} · 已耗面 ${dock.worn.join(',')||'无'} · 当前承载 ${dock.bearing===null?'无':dock.bearing} · 阶段 ${dock.state}`
      :(dock?`空夹 ${dock.serial}，等待接手真实卸载环。`:'先开一只独立验夹。');
    rows('dock-trials',(dock?.trials??[]).map(r=>[r.index,r.from,r.held,r.rollback,r.allowedRollback,r.accepted?'实收':'拒收']));
    ui('dock-serial').disabled=!state.canOpenDock;
    ui('dock-open').disabled=!state.canOpenDock;
    ui('dock-take').disabled=!state.canTake;
    ui('dock-push').disabled=!state.canPush;
    ui('dock-release').disabled=!state.canDockRelease;
    ui('dock-return').disabled=!state.canReturn;
    ui('accepted').replaceChildren(...state.accepted.map(item=>{
      const card=el('article');card.className='stored';
      const button=el('button','导这只收件实表');
      button.onclick=()=>download(dockCsv({serial:item.serial,ring:item.ring,trials:item.trials}),`${item.serial}-${item.ring}.csv`,'text/csv');
      card.append(el('strong',`${item.serial} · ${item.ring}`),el('span',`已耗面 ${item.worn.join(',')||'无'}`),button);return card;
    }));
  }
  function render() {
    const {bench,collar,blocked:blocks}=session, info=tally(bench.rows), state=view(session);
    ui('track').replaceChildren(...Array.from({length:drumLimit+1},(_,i)=>{
      const node=el('span',i);
      const worn=bench.kit?.worn.includes(i);
      const isBearing=bench.kit?.bearing===i;
      node.className=`mark${teeth.includes(i)?' tooth':''}${i===bench.wheel?' current':''}${worn?' worn':''}${isBearing?' bearing':''}`;
      return node;
    }));
    const kit=state.kit;
    if(kit){
      ui('plan-budget').max=String(kit.moveLimit);
      if(Number(ui('plan-budget').value)>kit.moveLimit||ui('plan-budget').value==='')ui('plan-budget').value=kit.moveLimit;
    }
    ui('position').textContent=kit
      ?`手柄 ${bench.handle} · 真轮位 ${bench.wheel} · 当前承载 ${kit.bearing===null?'无（已抬离/未落）':kit.bearing} · 已耗齿 ${kit.worn.join(',')||'无'} · 实步 ${bench.rows.length}/${kit.moveLimit} · 真实回落 ${kit.wearUsed}/${kit.wearLimit}`
      :`手柄 ${bench.handle} · 鼓轮 ${bench.wheel} · 实步 ${info.moves} · 累计回落 ${info.wear}`;
    ui('budget').textContent=kit
      ?`待用动作 ${kit.movesLeft} · 余可回落 ${kit.wearLeft} · 目标轮 8 且手柄归 0 · 0 为永久底床，零回落不耗齿`
      :(bench.mode==='work'?`待用动作 ${remaining(bench.rows).moves} · 余可回落 ${remaining(bench.rows).wear} · 目标原轮 8 并归柄 0`:'');
    ui('seal').textContent=bench.seal?`原封 ${bench.seal}`:(bench.kit?.transferred?'环已真实卸载并移交，源台锁定。':'');
    ui('legacy-source').textContent=legacyLesson(bench);
    rows('strokes',bench.rows.map(r=>[r.step,`${r.previousHandle} → ${r.handle}`,r.previousWheel,r.loaded,r.held,r.lost]));
    for(const button of document.querySelectorAll('[data-stop]'))button.disabled=!state.canWind||Number(button.dataset.stop)===bench.handle;
    ui('issue').disabled=!state.canIssue;
    for(const id of ['png','csv','wav'])ui(id).disabled=!state.hasStrokes;
    ui('kit-install').disabled=!state.canInstall;
    ui('kit-limit').disabled=!state.canInstall;
    ui('transfer').disabled=!state.canTransfer;
    ui('fit').disabled=!state.canFit;ui('load').disabled=!state.canLoad;ui('release').disabled=!state.canRelease;
    ui('retain').disabled=!state.canRetain;ui('receiving-csv').disabled=!state.hasMeasures;
    ui('collar-state').textContent=collar?`${collars[collar.key].name} · ${collar.serial} · ${collar.rows.length}/3 · ${collar.start===null?'未顶载':`当前载位 ${collar.start}`}`:'先封存真完成的普通原轮。';
    ui('legacy-collar').textContent=collar?`${legacy(collar)} · 旧记承孔 ${collars[collar.key].seats.length}`:legacy(collar);
    rows('measures',(collar?.rows??[]).map(r=>[r.index+1,r.from,r.caught,r.rollback]));
    ui('blocked-list').textContent=blocks.length?`已退件同号环（耗齿不可刷新）：${blocks.join('、')}`:'';
    renderPlanner();
    renderDock();
    paintOld(ui('old'),bench);
  }
  function use(event,label) {
    try {session=act(session,event);if(event[0]==='wind')updateAudio();ui('status').value=label;}
    catch(error){ui('status').value=error.message;}
    render();
  }
  function reopen(data) {
    try {
      const resumed=unpack(data);
      const local=blocked();
      if(local.some(n=>!resumed.blocked.includes(n))) throw new RangeError('Local return record is missing from this draft; reopen refused.');
      session=resumed;ui('mode').value=session.bench.mode;ui('collar').value=session.collar?.key??'even';
      updateAudio();ui('status').value='原档已按真实动作复演重开';
    }
    catch(error){ui('status').value=error.message;}
    render();
  }
  for(const button of document.querySelectorAll('[data-stop]'))button.onclick=()=>use(['wind',Number(button.dataset.stop)],'实际扳动已入账');
  ui('reset').onclick=()=>{
    const number=crypto.randomUUID();
    if(blocked().includes(number)){ui('status').value='This numbered ring was returned; it cannot start a new run.';render();return;}
    // A new game keeps durable receiver records (accepted pieces, returned numbers).
    session=restoreRecords(start(ui('mode').value,number),{accepted:session.accepted,blocked:[...new Set([...session.blocked,...blocked()])]});
    updateAudio();ui('status').value='已另开原台（空白零位新局，原号保留）';render();
  };
  ui('issue').onclick=()=>use(['issue'],'真轮已原封');
  ui('kit-install').onclick=()=>{
    const raw=Number(ui('kit-limit').value);
    const limit=Number.isInteger(raw)&&raw>=1&&raw<=8?raw:defaultMoves;
    use(['kitInstall',limit],'一次性承齿套件已在新局开头实装');
  };
  ui('transfer').onclick=()=>use(['transfer'],'环已真实卸载，源台承载例外消失');
  ui('fit').onclick=()=>use(['fit',ui('collar').value],'已实装验夹');
  ui('load').onclick=()=>use(['load'],'试验载位已顶起');
  ui('release').onclick=()=>use(['release-collar'],'已撤顶，实回座记录');
  ui('retain').onclick=()=>use(['retain'],'本夹的实读已存');
  ui('plan-adopt').onclick=()=>{
    if(!preview){ui('status').value='预览不是实动；当前没有可采用的安排。';return;}
    use(['wind',preview.next],`已按声明偏好实际扳下一柄到 ${preview.next}`);
  };
  for(const id of ['plan-p1','plan-p2','plan-pref','plan-budget'])ui(id).oninput=render;
  ui('plan-preview').onclick=()=>{render();ui('status').value='已按现场真实状态重算候选（预览未实动）';};
  ui('dock-open').onclick=()=>use(['dockOpen',ui('dock-serial').value||`DC-${crypto.randomUUID().slice(0,8).toUpperCase()}`],'独立空夹已开');
  ui('dock-take').onclick=()=>use(['dockTake'],'夹上从零位接手同一环及已耗齿');
  ui('dock-push').onclick=()=>{
    const pos=Number(ui('dock-pos').value);
    use(['push',pos],'已真实顶载');
  };
  ui('dock-release').onclick=()=>{
    const allow=Number(ui('dock-allow').value);
    use(['dockRelease',allow],'已真实撤顶并按实退距实收或拒收');
  };
  ui('dock-return').onclick=()=>{
    try{session=act(session,['dockReturn']);persistBlocked(session.blocked);ui('status').value='环已实际退件；同号环耗齿永久保留';}
    catch(error){ui('status').value=error.message;}
    render();
  };
  ui('save').onclick=()=>{localStorage.setItem(localKey,pack(session));persistBlocked(session.blocked);ui('status').value='本台原档已保存（含真实事件与摘要）';};
  ui('reopen').onclick=()=>reopen(localStorage.getItem(localKey)??'');
  ui('open').onchange=async()=>{const file=ui('open').files[0];if(file){reopen(await file.text());ui('open').value='';}};
  ui('file').onclick=()=>download(pack(session),'ratchet-deck-run.json','application/json');
  ui('csv').onclick=()=>download(sourceCsv(session.bench),'actual-wheel.csv','text/csv');
  ui('png').onclick=()=>ui('old').toBlob(blob=>download(blob,'legacy-lever.png','image/png'));
  ui('wav').onclick=()=>download(clickWav(session.bench.rows),'wheel-clicks.wav','audio/wav');
  ui('receiving-csv').onclick=()=>{
    if(!session.collar)return;
    download(receiverCsv(session.collar),`${session.collar.serial}-actual.csv`,'text/csv');
  };
  render();
}

if (typeof document!=='undefined') startPage();
