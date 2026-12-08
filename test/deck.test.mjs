import test from 'node:test';
import assert from 'node:assert/strict';
import {seatedAt,stops,teeth,wind} from '../src/drive.mjs';
import {advance,issue,mount} from '../src/bench.mjs';
import {legacyLesson,ready,remaining,tally} from '../src/window.mjs';
import {fit,legacy,letGo,load} from '../src/collar.mjs';
import {act,pack,start,unpack} from '../src/archive.mjs';
import {clickWav,receiverCsv,sourceCsv,view} from '../src/app.mjs';

const on=(route,mode='work')=>route.reduce(advance,mount(mode,'NATIVE-510'));
const fixed=[2,0,2,0,5,0];
const sealed=()=>issue(on(fixed));
const probe=(item,bench)=>letGo(load(item,bench),bench);
const complete=(item,bench)=>Array.from({length:3}).reduce(current=>probe(current,bench),item);
const whole=()=>[...fixed.map(n=>['wind',n]),['issue']].reduce(act,start('work','NATIVE-510'));

test('drive | marked stops and physical teeth are different tracks',()=>{
 assert.deepEqual(stops,[0,2,5]);assert.deepEqual(teeth,[0,2,4,6,7,8]);
});
test('drive | forward reaches actual unsupported tooth five without a drop',()=>{
 const r=wind({handle:0,wheel:0},5);assert.deepEqual([r.swept,r.loaded,r.held,r.lost],[5,5,5,0]);
});
test('drive | releasing drive seats at original lower tooth rather than moving the handle distance',()=>{
 const r=wind({handle:5,wheel:5},0);assert.deepEqual([r.swept,r.loaded,r.held,r.lost],[-5,5,4,1]);
});
test('drive | an exact holding tooth has measured zero rollback',()=>{
 const r=wind({handle:5,wheel:7},2);assert.equal(r.held,7);assert.equal(r.lost,0);assert.equal(seatedAt([4,7,8],6),4);
});
test('drive | stroke beyond real end or unmarked hole is refused',()=>{
 assert.throws(()=>wind({handle:0,wheel:8},5),/end stop/);assert.throws(()=>wind({handle:2,wheel:4},3),/marked/);
});

test('bench | real first stop records one action and both indexed positions',()=>{
 const b=on([2]);assert.deepEqual([b.rows.length,b.wheel,b.handle],[1,2,2]);
});
test('bench | two aggregate-equal actual lessons end on distinct physical teeth',()=>{
 const a=on([2,0,5,0],'lesson'),b=on([5,0,2,0],'lesson');
 assert.deepEqual([a.wheel,b.wheel],[7,6]);assert.deepEqual([a.handle,b.handle],[0,0]);
});
test('bench | real middle route signs while a partial route cannot',()=>{
 assert.match(sealed().seal,/NATIVE-510-202050-W8/);assert.throws(()=>issue(on([2,0])),/finish/);
});
test('bench | too much wear is refused before the raw bench changes',()=>{
 const b=on([2,5,0,5,0]);const after=advance(b,2);
 assert.equal(after.wheel,10);assert.throws(()=>advance(after,0),/budget/);assert.equal(after.rows.length,6);
});
test('bench | issued original continues frozen after receiver work',()=>{
 const b=sealed();assert.throws(()=>advance(b,2),/frozen/);assert.equal(b.wheel,8);
});

test('window | old aggregate returns two same signatures from unequal native seats',()=>{
 const a=on([2,0,5,0],'lesson'),b=on([5,0,2,0],'lesson');
 assert.deepEqual([tally(a.rows).forward,tally(b.rows).forward],[7,7]);assert.equal(legacyLesson(a),legacyLesson(b));
});
test('window | known true cost choices count real wear across every release',()=>{
 const routes=[[2,5,0,5,0],fixed,[2,0,2,0,2,0,2,0]];
 assert.deepEqual(routes.map(n=>{const costs=tally(on(n).rows);return [costs.moves,costs.wear];}),[[5,2],[6,1],[8,0]]);
});
test('window | leaving the handle raised is not a closed bench even at target',()=>{
 const b=on([2,0,2,0,2,0,2]);assert.equal(b.wheel,8);assert.equal(ready(b),false);
});
test('window | tighter requirements preserve past real costs',()=>{
 const b=on(fixed);assert.equal(ready(b,{moves:6,wear:1,goal:8}),true);
 assert.equal(ready(b,{moves:6,wear:0,goal:8}),false);assert.deepEqual(remaining(b.rows),{moves:2,wear:1});
});
test('window | partial cold work still owes the actual remaining budget',()=>{
 assert.deepEqual(remaining(on([2]).rows),{moves:7,wear:2});assert.equal(legacyLesson(on([2],'lesson')),'旧行程未完');
});

test('collar | independent collars give equal old receipts but different native rollbacks',()=>{
 const b=sealed(),a=complete(fit(b,'even'),b),c=complete(fit(b,'offset'),b);
 assert.equal(legacy(a),'旧承孔票签收');assert.equal(legacy(c),legacy(a));
 assert.deepEqual(a.rows.map(r=>r.rollback),[0,1,0]);assert.deepEqual(c.rows.map(r=>r.rollback),[0,0,2]);
});
test('collar | covered third reading stays unresolved instead of zero',()=>{
 const b=sealed(),r=complete(fit(b,'covered'),b);
 assert.deepEqual(r.rows.map(row=>row.rollback),[0,1,null]);assert.equal(r.rows[2].caught,null);
});
test('collar | each lifted measure must be physically let go once',()=>{
 const b=sealed(),raw=fit(b,'even'),staged=load(raw,b);
 assert.equal(staged.start,8);assert.throws(()=>load(staged,b),/position/);assert.throws(()=>letGo(raw,b),/before/);
});
test('collar | physical starts are relative to the same true seal tooth',()=>{
 const b=sealed(),r=complete(fit(b,'even'),b);assert.deepEqual(r.rows.map(row=>row.from),[8,7,6]);
 assert.throws(()=>load(r,b),/position/);
});
test('collar | an open original or changed seal cannot feed the next sample',()=>{
 assert.throws(()=>fit(on([2]),'even'),/issued/);
 const b=sealed(),raw=fit(b,'offset');assert.throws(()=>load(raw,{...b,seal:'NEW'}),/source/);
});

test('archive | first true move remains the only committed stroke after cold open',()=>{
 const run=act(start('work','NATIVE-510'),['wind',2]);assert.deepEqual(unpack(pack(run)),run);
});
test('archive | a partly staged load can reopen and be released from its own start',()=>{
 const work=act(act(whole(),['fit','even']),['load']);const resumed=unpack(pack(work));
 assert.equal(resumed.collar.start,8);assert.equal(act(resumed,['release']).collar.rows[0].caught,8);
});
test('archive | a changed collar cannot inherit actual samples',()=>{
 const run=[['fit','even'],['load'],['release'],['fit','offset']].reduce(act,whole());
 assert.equal(unpack(pack(run)).collar.rows.length,0);assert.equal(run.collar.serial,'OC-478');
});
test('archive | independent full proof records stay tied to one real sealed wheel',()=>{
 const both=['even','offset'].flatMap(k=>[['fit',k],['load'],['release'],['load'],['release'],['load'],['release'],['retain']]);
 const run=both.reduce(act,whole()), value=unpack(pack(run));
 assert.deepEqual(value.receipts.map(r=>r.serial),['EC-408','OC-478']);assert.equal(new Set(value.receipts.map(r=>r.source)).size,1);
});
test('archive | an unrecognized or incomplete action never becomes real evidence',()=>{
 assert.throws(()=>act(start('work','NATIVE-510'),['wind',2,5]),/arguments/);
 assert.throws(()=>act(act(whole(),['fit','even']),['retain']),/physical trial/);
});

test('app | current visible state separates loaded and released controls',()=>{
 const dock=act(whole(),['fit','even']);assert.equal(view(dock).canLoad,true);assert.equal(view(dock).canRelease,false);
 const live=act(dock,['load']);assert.equal(view(live).canRelease,true);assert.equal(view(live).canLoad,false);
});
test('app | actual covered CSV keeps read absence empty and true zero filled',()=>{
 const b=sealed(),r=complete(fit(b,'covered'),b),csv=receiverCsv(r);
 assert.match(csv,/CC-468,1,8,8,0\n/);assert.match(csv,/CC-468,3,6,,\n/);
});
test('app | native row displays real holding tooth and drop after reverse stroke',()=>{
 const csv=sourceCsv(on([5,0,2,0],'lesson'));
 assert.match(csv,/NATIVE-510,2,5,0,-5,5,5,4,1/);
});
test('app | WAV has true length and the extra physical drop click',()=>{
 const plain=on([2,0,5,0],'lesson'),lost=on([5,0,2,0],'lesson');
 const a=clickWav(plain.rows),b=clickWav(lost.rows);
 assert.equal(new DataView(a).getUint32(40,true),8800);assert.notDeepEqual(a,b);
 const samples=new Int16Array(b,44);assert.notEqual(samples[1100+180],0);
});
test('app | only complete trial evidence becomes a retained separate ticket',()=>{
 let run=act(whole(),['fit','even']);assert.equal(view(run).canRetain,false);
 for(let i=0;i<3;i++){run=act(run,['load']);run=act(run,['release']);}
 assert.equal(view(run).canRetain,true);assert.equal(view(run).canLoad,false);
});
