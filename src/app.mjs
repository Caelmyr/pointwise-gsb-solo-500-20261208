import {drumLimit,teeth} from './drive.mjs';
import {legacyLesson,ready,remaining,tally} from './window.mjs';
import {collars,legacy,testPositions} from './collar.mjs';
import {act,pack,start,unpack} from './archive.mjs';

export function view(session) {
  const clock=session.collar?.rows.length??0, staging=session.collar?.start;
  return {canIssue:!session.bench.seal&&ready(session.bench), canFit:Boolean(session.bench.seal),
    canLoad:Boolean(session.collar)&&staging===null&&clock<testPositions,
    canRelease:staging!==null&&staging!==undefined, canRetain:clock===testPositions,
    hasStrokes:Boolean(session.bench.rows.length), hasMeasures:clock>0};
}

export function sourceCsv(bench) {
  return ['source,step,former_handle,handle,swept,former_wheel,loaded,held,rollback',...bench.rows.map(r=>[
    bench.number,r.step,r.previousHandle,r.handle,r.swept,r.previousWheel,r.loaded,r.held,r.lost].join(','))].join('\n')+'\n';
}

export function receiverCsv(collar) {
  return ['seal,serial,probe,loaded,held,rollback',...collar.rows.map(r=>[
    collar.source,collar.serial,r.index+1,r.from,r.caught??'',r.rollback??''].join(','))].join('\n')+'\n';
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
  let session=start('lesson',crypto.randomUUID()), audio;
  const localKey='ratchet-deck/save-v1';
  function download(data,filename,mime) {
    const url=URL.createObjectURL(new Blob([data],{type:mime}));
    const anchor=el('a');anchor.href=url;anchor.download=filename;anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),2500);
  }
  function updateAudio() {
    if (audio) URL.revokeObjectURL(audio);
    audio=URL.createObjectURL(new Blob([clickWav(session.bench.rows)],{type:'audio/wav'}));ui('audio').src=audio;
  }
  function rows(id,records) {
    ui(id).replaceChildren(...records.map(record=>{
      const tr=el('tr');tr.append(...record.map(value=>el('td',value??'未读')));return tr;
    }));
  }
  function render() {
    const {bench,collar,receipts}=session, info=tally(bench.rows), limits=remaining(bench.rows), state=view(session);
    ui('track').replaceChildren(...Array.from({length:drumLimit+1},(_,i)=>{
      const node=el('span',i);node.className=`mark${teeth.includes(i)?' tooth':''}${i===bench.wheel?' current':''}`;return node;
    }));
    ui('position').textContent=`手柄 ${bench.handle} · 鼓轮 ${bench.wheel} · 实步 ${info.moves} · 累计回落 ${info.wear}`;
    ui('budget').textContent=bench.mode==='work'?`待用动作 ${limits.moves} · 余可回落 ${limits.wear} · 目标原轮 8 并归柄 0`:'';
    ui('seal').textContent=bench.seal?`原封 ${bench.seal}`:'';
    ui('legacy-source').textContent=legacyLesson(bench);
    rows('strokes',bench.rows.map(r=>[r.step,`${r.previousHandle} → ${r.handle}`,r.previousWheel,r.loaded,r.held,r.lost]));
    for(const button of document.querySelectorAll('[data-stop]'))button.disabled=Boolean(bench.seal)||Number(button.dataset.stop)===bench.handle;
    ui('issue').disabled=!state.canIssue;
    for(const id of ['png','csv','wav'])ui(id).disabled=!state.hasStrokes;
    ui('fit').disabled=!state.canFit;ui('load').disabled=!state.canLoad;ui('release').disabled=!state.canRelease;
    ui('retain').disabled=!state.canRetain;ui('receiving-csv').disabled=!state.hasMeasures;
    ui('collar-state').textContent=collar?`${collars[collar.key].name} · ${collar.serial} · ${collar.rows.length}/3 · ${collar.start===null?'未顶载':`当前载位 ${collar.start}`}`:'先封存真完成的原轮。';
    ui('legacy-collar').textContent=collar?`${legacy(collar)} · 旧记承孔 ${collars[collar.key].seats.length}`:legacy(collar);
    rows('measures',(collar?.rows??[]).map(r=>[r.index+1,r.from,r.caught,r.rollback]));
    ui('stored').replaceChildren(...receipts.map(item=>{
      const card=el('article');card.className='stored';
      const button=el('button','导这只实夹原表');button.onclick=()=>download(receiverCsv(item),`${item.serial}-actual.csv`,'text/csv');
      card.append(el('strong',item.serial),el('span',item.source),button);return card;
    }));
    paintOld(ui('old'),bench);
  }
  function use(event,label) {
    try {session=act(session,event);ui('status').value=label;if(event[0]==='wind')updateAudio();}
    catch(error){ui('status').value=error.message;}
    render();
  }
  function reopen(data) {
    try {session=unpack(data);ui('mode').value=session.bench.mode;ui('collar').value=session.collar?.key??'even';updateAudio();ui('status').value='原档已重开';}
    catch(error){ui('status').value=error.message;}
    render();
  }
  for(const button of document.querySelectorAll('[data-stop]'))button.onclick=()=>use(['wind',Number(button.dataset.stop)],'实际扳动已入账');
  ui('reset').onclick=()=>{session=start(ui('mode').value,crypto.randomUUID());updateAudio();ui('status').value='已另开原台';render();};
  ui('issue').onclick=()=>use(['issue'],'真轮已原封');
  ui('fit').onclick=()=>use(['fit',ui('collar').value],'已实装验夹');
  ui('load').onclick=()=>use(['load'],'试验载位已顶起');
  ui('release').onclick=()=>use(['release'],'已撤顶，实回座记录');
  ui('retain').onclick=()=>use(['retain'],'本夹的实读已存');
  ui('save').onclick=()=>{localStorage.setItem(localKey,pack(session));ui('status').value='本台原档已保存';};
  ui('reopen').onclick=()=>reopen(localStorage.getItem(localKey)??'');
  ui('open').onchange=async()=>{const file=ui('open').files[0];if(file){reopen(await file.text());ui('open').value='';}};
  ui('file').onclick=()=>download(pack(session),'ratchet-deck-run.json','application/json');
  ui('csv').onclick=()=>download(sourceCsv(session.bench),'actual-wheel.csv','text/csv');
  ui('png').onclick=()=>ui('old').toBlob(blob=>download(blob,'legacy-lever.png','image/png'));
  ui('wav').onclick=()=>download(clickWav(session.bench.rows),'wheel-clicks.wav','audio/wav');
  ui('receiving-csv').onclick=()=>download(receiverCsv(session.collar),`${session.collar.serial}-actual.csv`,'text/csv');
  render();
}

if (typeof document!=='undefined') startPage();
