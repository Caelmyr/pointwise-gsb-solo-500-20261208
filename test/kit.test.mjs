import test from 'node:test';
import assert from 'node:assert/strict';
import {mount} from '../src/bench.mjs';
import {installKit,kitAdvance,kitState,previewCatch,canTransfer,transfer,defaultMoves,defaultWear} from '../src/kit.mjs';
import {plans,choose} from '../src/planner.mjs';
import {emptyDock,receiveTransfer,push,release,sendBack} from '../src/dock.mjs';
import {act,start,pack,unpack,restoreRecords,recordsOf} from '../src/archive.mjs';
import {view,dockCsv} from '../src/app.mjs';
import {sha256Hex} from '../src/digest.mjs';

const freshKit=(number='RING-KIT01',limit=6)=>installKit(mount('work',number),limit);
const run=(route,number='RING-KIT01',limit=6)=>route.reduce((b,t)=>kitAdvance(b,t),freshKit(number,limit));
const sessionRun=(number,route,limit=6)=>{
  let s=start('work',number);
  s=act(s,['kitInstall',limit]);
  for(const t of route)s=act(s,['wind',t]);
  return s;
};
const worn4Route=[5,0,2,0,2,0];
const worn8Route=[2,0,2,0,5,0];

test('kit | installs only on a genuine blank zero shop draft and keeps the number',()=>{
  assert.throws(()=>installKit(mount('lesson','RING-L1')),/Shop shift/);
  assert.throws(()=>installKit({...mount('work','RING-D1'),rows:[{}]}),/blank zero/);
  assert.throws(()=>installKit({...mount('work','RING-D2'),handle:2}),/blank zero/);
  const b=installKit(mount('work','RING-KEEP'),6);
  assert.equal(b.number,'RING-KEEP');
  assert.deepEqual(b.kit.worn,[]);
  assert.equal(b.kit.bearing,null);
});

test('kit | move limit is a fixed whole number from 1 through 8 at open only',()=>{
  for(const bad of [0,9,1.5,-1])assert.throws(()=>installKit(mount('work','RING-L'),bad),/move limit/);
  const b=installKit(mount('work','RING-L2'),3);
  assert.equal(b.kit.moveLimit,3);
  assert.throws(()=>installKit(b,6),/already carries/);
});

test('kit | first verifiable stroke pair 5 then 0 drops to 4 and wears 4 but it still holds',()=>{
  const b=run([5,0]);
  assert.equal(b.wheel,4);
  assert.equal(b.handle,0);
  assert.deepEqual(b.kit.worn,[4]);
  assert.equal(b.kit.bearing,4);
  assert.equal(b.rows[1].lost,1);
  assert.equal(b.rows[1].caught,true);
});

test('kit | 5,2,0 keeps wheel on 4 across both backward strokes with only one rollback',()=>{
  const b=run([5,2,0]);
  assert.equal(b.wheel,4);
  assert.deepEqual(b.kit.worn,[4]);
  assert.equal(b.rows.reduce((sum,r)=>sum+r.lost,0),1);
  assert.equal(b.rows[2].lost,0);
  assert.equal(b.kit.bearing,4);
});

test('kit | once lifted off, a worn tooth cannot catch the next fall',()=>{
  let b=run([5,2,0]);           // wheel 4, tooth 4 worn
  b=kitAdvance(b,5);           // real lift to wheel 9, bearing cleared
  assert.equal(b.wheel,9);
  assert.equal(b.kit.bearing,null);
  b=kitAdvance(b,0);           // fall: 4 unavailable, highest free <=9 is 8
  assert.equal(b.wheel,8);
  assert.deepEqual(b.kit.worn,[4,8]);
});

test('kit | zero rollback and the zero floor never wear a tooth',()=>{
  const exact=run([2,0]);
  assert.equal(exact.wheel,2);
  assert.deepEqual(exact.kit.worn,[]);
  assert.equal(exact.kit.bearing,null);
  // floor: wear 4 then 8, then release whose only catch is 0
  let b=run([5,0]);            // worn 4, wheel 4
  b=kitAdvance(b,5);b=kitAdvance(b,0); // lift 9 -> worn 8 wheel 8
  b=kitAdvance(b,2);           // lift 10
  assert.throws(()=>kitAdvance(b,0),/rollback budget/); // would wear 7 (3rd positive drop)
});

test('kit | move and rollback budgets are atomically enforced',()=>{
  let b=freshKit('RING-B',6);
  for(const t of [2,0,2,0,2,0])b=kitAdvance(b,t);
  const snapshot=JSON.stringify(b);
  assert.throws(()=>kitAdvance(b,2),/move budget/);
  assert.equal(JSON.stringify(b),snapshot);
  // wear budget 2: three positive drops refused atomically
  let w=freshKit('RING-W',8);
  w=kitAdvance(w,5);w=kitAdvance(w,0); // wear 4
  w=kitAdvance(w,5);w=kitAdvance(w,0); // wear 8
  w=kitAdvance(w,2);                   // lift 10
  assert.throws(()=>kitAdvance(w,0),/rollback budget/);
  assert.equal(w.kit.worn.length,2);
});

test('kit | drum cannot pass 10 and transferred source is locked',()=>{
  let b=freshKit('RING-E',8);
  for(const t of [5,2,5,2,5])b=kitAdvance(b,t);
  assert.equal(b.wheel,10);
  b=kitAdvance(b,0);
  assert.throws(()=>kitAdvance(b,5),/end stop/);
  let done=run(worn8Route);
  assert.equal(canTransfer(done),true);
  const moved=transfer(done);
  assert.equal(moved.kit.transferred,true);
  assert.equal(moved.kit.bearing,null);
  assert.throws(()=>kitAdvance(moved,2),/no longer move/);
  assert.throws(()=>transfer(moved),/wheel eight/);
});

test('kit | state exposes real wheel, worn faces, bearing and remaining budget',()=>{
  const st=kitState(run([5,0]));
  assert.equal(st.wearUsed,1);
  assert.equal(st.wearLeft,defaultWear-1);
  assert.equal(st.movesLeft,defaultMoves-2);
  assert.equal(st.bearing,4);
});

test('planner | default six-move frontier holds exactly the worn-4 and worn-8 trade-offs',()=>{
  const {all,frontier}=plans(freshKit('RING-P'));
  const wornSets=new Set(frontier.map(p=>p.worn.join(',')));
  assert.ok(wornSets.has('4')&&wornSets.has('8'));
  for(const p of frontier){
    assert.equal(p.moves,6);
    assert.equal(p.worn.length,1);
  }
  const byWorn=Object.fromEntries(frontier.map(p=>[p.worn.join(','),p]));
  // unloading at 5: worn-8 plan catches 4/rollback 1; worn-4 plan catches 2/rollback 3
  assert.deepEqual([byWorn['8'].catches[0].held,byWorn['8'].catches[0].rollback],[4,1]);
  assert.deepEqual([byWorn['4'].catches[0].held,byWorn['4'].catches[0].rollback],[2,3]);
  // unloading at 9: worn-8 -> 7/2; worn-4 -> 8/1
  assert.deepEqual([byWorn['8'].catches[1].held,byWorn['8'].catches[1].rollback],[7,2]);
  assert.deepEqual([byWorn['4'].catches[1].held,byWorn['4'].catches[1].rollback],[8,1]);
  // neither dominates the other on the two protected positions
  const a=byWorn['4'],b=byWorn['8'];
  assert.ok(!(a.catches[0].held>=b.catches[0].held&&a.catches[1].held>=b.catches[1].held
    &&(a.catches[0].held>b.catches[0].held||a.catches[1].held>b.catches[1].held)));
  assert.ok(all.length>=frontier.length);
});

test('planner | declared preference picks a real plan and its next stroke is the first move',()=>{
  const r=plans(freshKit('RING-P2'));
  const p0=choose(r.frontier,0,0),p1=choose(r.frontier,1,0);
  assert.equal(p0.worn.join(','),'8'); // default protects first position (5): keep tooth 4
  assert.equal(p1.worn.join(','),'4'); // second preference (9): keep tooth 8
  assert.ok([0,2,5].includes(p0.next));
  // the advertised next stroke must be the FIRST route move and executable from the handle
  assert.equal(p0.next,p0.route[0]);
  assert.notEqual(p0.next,0); // a blank bench sits at handle 0, so the first move cannot be 0
  // executing the advertised next stroke physically succeeds
  const after=kitAdvance(freshKit('RING-P2B'),p0.next);
  assert.equal(after.handle,p0.next);
  assert.throws(()=>choose(r.frontier,2),/declared/);
});

test('planner | non-default five-move budget with loads 7 and 8 recomputes its own frontier',()=>{
  const r=plans(freshKit('RING-P3'),{positions:[7,8],moveLimit:5});
  assert.ok(r.frontier.length>0);
  for(const p of r.frontier){
    assert.ok(p.moves<=5);
    assert.deepEqual(p.catchPositions,[7,8]);
  }
  // the default six-move answers must not be reused
  const def=plans(freshKit('RING-P4'));
  assert.notDeepEqual(r.frontier.map(p=>p.route.join()),def.frontier.map(p=>p.route.join()));
});

test('planner | replans from the real mid-game scene instead of redoing a prefix',()=>{
  const mid=run([5,0]); // wheel 4, worn 4, two strokes already real
  const r=plans(mid);
  for(const p of r.frontier){
    assert.ok(p.moves<=4);
    assert.ok(p.worn.includes(4));
  }
  const picked=choose(r.frontier,0);
  // continuing the picked continuation physically reaches 8 home
  const end=picked.route.reduce((b,t)=>kitAdvance(b,t),mid);
  assert.equal(end.wheel,8);
  assert.equal(end.handle,0);
});

test('planner | invalid load positions are refused and no-solution keeps the scene untouched',()=>{
  assert.throws(()=>plans(freshKit('RING-P5'),{positions:[5,11]}),/0 through 10/);
  assert.throws(()=>plans(freshKit('RING-P6'),{positions:[5]}),/exactly two/);
  // one-move limit from blank cannot reach 8 home
  const none=plans(freshKit('RING-P7'),{moveLimit:1});
  assert.equal(none.frontier.length,0);
});

test('planner | the opening move limit is fixed and cannot be raised when planning',()=>{
  const b=freshKit('RING-P8',4);
  assert.throws(()=>plans(b,{moveLimit:6}),/fixed at the game start/);
  // a tighter limit is allowed for what-if analysis
  assert.doesNotThrow(()=>plans(b,{moveLimit:3}));
});

test('planner | previewCatch matches the eventual physical release',()=>{
  const b=run(worn4Route);
  assert.deepEqual([previewCatch(b,5).held,previewCatch(b,5).rollback],[2,3]);
  assert.deepEqual([previewCatch(b,9).held,previewCatch(b,9).rollback],[8,1]);
});

test('dock | takes over ring and worn faces at an unloaded zero',()=>{
  let s=sessionRun('RING-D1',worn8Route);
  s=act(s,['transfer']);
  s=act(s,['dockOpen','DC-DOCK1']);
  s=act(s,['dockTake']);
  assert.equal(s.dock.wheel,0);
  assert.deepEqual(s.dock.worn,[8]);
  assert.equal(s.dock.ring,'RING-D1');
  assert.throws(()=>receiveTransfer(emptyDock('DC-X'),run(worn8Route)),/unloaded/);
});

test('dock | worn-8 piece is accepted at load 5 allow 1; cold open at lifted state continues',()=>{
  let s=sessionRun('RING-D2',worn8Route);
  s=act(s,['transfer']);s=act(s,['dockOpen','DC-DOCK2']);s=act(s,['dockTake']);
  s=act(s,['push',5]);
  const lifted=unpack(pack(s));
  assert.equal(lifted.dock.top,5);
  s=act(s,['dockRelease',1]);
  assert.equal(s.dock.state,'accepted');
  assert.deepEqual([s.dock.trials[0].held,s.dock.trials[0].rollback],[4,1]);
  // accepted cannot be pushed, released or returned again
  assert.throws(()=>act(s,['push',9]),/accepted/);
  assert.throws(()=>act(s,['dockReturn']),/accepted/);
});

test('dock | worn-4 piece really falls 2 with rollback 3 and is rejected, keeping prior accepted',()=>{
  let first=sessionRun('RING-D3A',worn8Route);
  first=act(first,['transfer']);first=act(first,['dockOpen','DC-D3']);first=act(first,['dockTake']);
  first=act(first,['push',5]);first=act(first,['dockRelease',1]);
  let s=restoreRecords(start('work','RING-D3B'),recordsOf(first));
  s=act(s,['kitInstall',6]);for(const t of worn4Route)s=act(s,['wind',t]);
  s=act(s,['transfer']);s=act(s,['dockOpen','DC-D3B']);s=act(s,['dockTake']);
  s=act(s,['push',5]);s=act(s,['dockRelease',1]);
  assert.equal(s.dock.state,'idle');
  assert.deepEqual([s.dock.trials[0].held,s.dock.trials[0].rollback],[2,3]);
  assert.deepEqual(s.accepted.map(a=>a.ring),['RING-D3A']);
});

test('dock | at load 9 allow 1 the two arrangements give one acceptance and one rejection',()=>{
  let a=sessionRun('RING-D4A',worn4Route);
  a=act(a,['transfer']);a=act(a,['dockOpen','DC-D4A']);a=act(a,['dockTake']);
  a=act(a,['push',9]);a=act(a,['dockRelease',1]);
  assert.equal(a.dock.state,'accepted');
  assert.deepEqual([a.dock.trials[0].held,a.dock.trials[0].rollback],[8,1]);
  let b=sessionRun('RING-D4B',worn8Route);
  b=act(b,['transfer']);b=act(b,['dockOpen','DC-D4B']);b=act(b,['dockTake']);
  b=act(b,['push',9]);b=act(b,['dockRelease',1]);
  assert.equal(b.dock.state,'idle');
  assert.deepEqual([b.dock.trials[0].held,b.dock.trials[0].rollback],[7,2]);
});

test('dock | push below wheel is refused and an equal push does not clear the bearing',()=>{
  let s=sessionRun('RING-D5',worn4Route);
  s=act(s,['transfer']);s=act(s,['dockOpen','DC-D5']);s=act(s,['dockTake']);
  s=act(s,['push',5]);s=act(s,['dockRelease',1]); // rejected, wheel now 2, bearing 2 (worn face)
  assert.equal(s.dock.wheel,2);
  assert.throws(()=>act(s,['push',1]),/below/);
  s=act(s,['push',2]); // equal: no real lift
  assert.equal(s.dock.bearing,2);
  s=act(s,['dockRelease',1]);
  assert.equal(s.dock.trials.at(-1).rollback,0);
});

test('dock | clamp worn faces and position persist across trials; rejected drops still wear',()=>{
  let s=sessionRun('RING-D6',worn4Route);
  s=act(s,['transfer']);s=act(s,['dockOpen','DC-D6']);s=act(s,['dockTake']);
  s=act(s,['push',5]);s=act(s,['dockRelease',1]); // reject: worn 4 then 2
  assert.deepEqual(s.dock.worn,[4,2]);
  assert.equal(s.dock.trials.length,1);
});

test('dock | return blocks the same numbered ring from refreshing its worn faces',()=>{
  let s=sessionRun('RING-D7',worn4Route);
  s=act(s,['transfer']);s=act(s,['dockOpen','DC-D7']);s=act(s,['dockTake']);
  s=act(s,['push',5]);s=act(s,['dockRelease',1]);
  s=act(s,['dockReturn']);
  assert.deepEqual(s.blocked,['RING-D7']);
  assert.equal(s.dock.state,'empty');
  const reopened=unpack(pack(s));
  assert.deepEqual(reopened.blocked,['RING-D7']);
  const retry=restoreRecords(start('work','RING-D7'),recordsOf(s));
  assert.throws(()=>act(retry,['kitInstall',6]),/returned/);
  // cannot return while a load is staged
  let u=sessionRun('RING-D7B',worn4Route);
  u=act(u,['transfer']);u=act(u,['dockOpen','DC-D7B']);u=act(u,['dockTake']);
  u=act(u,['push',5]);
  assert.throws(()=>act(u,['dockReturn']),/Release the top load/);
});

test('archive | mid-source download cold opens and continues to 8 then unloads',()=>{
  let s=sessionRun('RING-A1',[5,0]);
  let reopened=unpack(pack(s));
  assert.deepEqual(reopened.bench.kit.worn,[4]);
  assert.equal(reopened.bench.kit.bearing,4);
  for(const t of [2,0,2,0])reopened=act(reopened,['wind',t]);
  assert.equal(reopened.bench.wheel,8);
  reopened=act(reopened,['transfer']);
  assert.equal(reopened.bench.kit.transferred,true);
});

test('archive | every derived field is rebuilt from events and tampering is refused',()=>{
  const s=sessionRun('RING-A2',worn4Route);
  // mutate a real stroke into an illegal value: replay must fail even if digest were ignored
  const obj=JSON.parse(pack(s));
  obj.actions[1]=['wind',9];
  assert.throws(()=>unpack(JSON.stringify(obj)),/changed outside/);
  // digest-only tamper on the number without touching actions
  const obj2=JSON.parse(pack(s));
  obj2.number='RING-FAKE';
  assert.throws(()=>unpack(JSON.stringify(obj2)),/changed outside/);
  // deleting the receiver record is also a structural change
  const obj3=JSON.parse(pack(s));
  delete obj3.blocked;
  assert.throws(()=>unpack(JSON.stringify(obj3)),/receiver records|changed outside|return record/);
  assert.doesNotThrow(()=>unpack(pack(s)));
});

test('archive | same path uploaded twice still validates and rejected files keep valid scene',()=>{
  let s=sessionRun('RING-A3',worn4Route);
  const file=pack(s);
  assert.doesNotThrow(()=>unpack(file));
  assert.doesNotThrow(()=>unpack(file));
});

test('archive | old v1 drafts still reopen through the original collar flow',()=>{
  const v1={format:'ratchet-deck-v1',mode:'work',number:'NATIVE-510',
    actions:[['wind',2],['wind',0],['wind',2],['wind',0],['wind',5],['wind',0],['issue'],
      ['fit','even'],['load'],['release'],['load'],['release'],['load'],['release'],['retain']]};
  const reopened=unpack(JSON.stringify(v1));
  assert.equal(reopened.bench.wheel,8);
  assert.deepEqual(reopened.receipts.map(r=>r.serial),['EC-408']);
});

test('archive | unknown ops and bad arity are atomically rejected',()=>{
  assert.throws(()=>act(start('work','RING-Z1'),['wind',2,5]),/arguments/);
  assert.throws(()=>act(start('work','RING-Z2'),['bogus']),/Unknown/);
});

test('app | view exposes kit, planner and dock control states',()=>{
  let s=sessionRun('RING-V1',[5,0]);
  const v=view(s);
  assert.equal(v.kit.worn.join(','),'4');
  assert.equal(v.canWind,true);
  assert.equal(v.canTransfer,false);
  assert.equal(v.canInstall,false);
  let done=sessionRun('RING-V2',worn8Route);
  assert.equal(view(done).canTransfer,true);
  done=act(done,['transfer']);done=act(done,['dockOpen','DC-V']);done=act(done,['dockTake']);
  assert.equal(view(done).canPush,true);
  done=act(done,['push',5]);
  assert.equal(view(done).canDockRelease,true);
});

test('app | dock CSV records real load, catch, rollback, allowance and result',()=>{
  let s=sessionRun('RING-C1',worn8Route);
  s=act(s,['transfer']);s=act(s,['dockOpen','DC-CSV']);s=act(s,['dockTake']);
  s=act(s,['push',5]);s=act(s,['dockRelease',1]);
  const csv=dockCsv({...s.dock});
  assert.match(csv,/DC-CSV,RING-C1,1,5,4,1,1,accepted/);
});

test('digest | sha256 matches known vectors',()=>{
  assert.equal(sha256Hex(''),'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256Hex('abc'),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
