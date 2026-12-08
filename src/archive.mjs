import {advance,issue,mount} from './bench.mjs';
import {fit,letGo,load,testPositions} from './collar.mjs';
import {installKit,kitAdvance,transfer} from './kit.mjs';
import {emptyDock,push,receiveTransfer,release,sendBack} from './dock.mjs';
import {sha256Hex} from './digest.mjs';

export function start(mode,number) {
  return {bench:mount(mode,number),kit:null,collar:null,dock:null,accepted:[],receipts:[],blocked:[],events:[]};
}

// Accepted physical pieces and returned numbers are durable records; events still reconstruct
// every live bench/clamp state, and the digest binds the whole file together.
export function restoreRecords(session,{accepted=[],blocked=[]}={}) {
  return {...session,accepted:accepted.map(item=>({
    serial:String(item.serial),ring:String(item.ring),
    worn:Array.isArray(item.worn)?item.worn:[],
    trials:Array.isArray(item.trials)?item.trials:[]})),blocked:[...blocked]};
}

export function recordsOf(session) {
  return {accepted:session.accepted,blocked:session.blocked};
}

// Every derived fact is reconstructed from the raw event list. No snapshot, seal label,
// legacy PNG or aggregate travel is trusted on cold open.
export function act(session,event) {
  if (!Array.isArray(event)||session.events.length>=120) throw new RangeError('Cannot read this raw bench action.');
  const [op,arg]=event;
  const arity={wind:2,kitInstall:2,fit:2,dockOpen:2,push:2,dockRelease:2};
  if (event.length!==(arity[op]??1)) throw new RangeError('Unexpected raw action arguments.');
  let {bench,collar,dock,accepted,receipts,blocked}=session;
  if(!Array.isArray(receipts))receipts=[];
  if (op==='wind') {
    bench=bench.kit?kitAdvance(bench,arg):advance(bench,arg);
  } else if (op==='kitInstall') {
    if (blocked.includes(bench.number)) throw new RangeError('This numbered ring was returned; its worn faces cannot be refreshed.');
    bench=installKit(bench,arg);
  } else if (op==='issue') {
    if (bench.kit) throw new RangeError('A kitted source unloads into the tooth dock instead of the old seal.');
    bench=issue(bench);
  } else if (op==='fit') {
    collar=fit(bench,arg);
  } else if (op==='load') {
    collar=load(collar,bench);
  } else if (op==='release-collar'||op==='release') {
    collar=letGo(collar,bench);
  } else if (op==='retain') {
    if (!collar||collar.rows.length!==testPositions) throw new RangeError('Finish the physical trial before retaining its record.');
    receipts=[...receipts.filter(r=>r.serial!==collar.serial),collar];
  } else if (op==='transfer') {
    bench=transfer(bench);
  } else if (op==='dockOpen') {
    if (dock&&(dock.state!=='empty'||dock.ring)) throw new RangeError('The current clamp still holds a ring.');
    dock=emptyDock(arg);
  } else if (op==='dockTake') {
    dock=receiveTransfer(dock,bench);
  } else if (op==='push') {
    dock=push(dock,arg);
  } else if (op==='dockRelease') {
    dock=release(dock,arg);
    if (dock.state==='accepted') {
      // Accepted physical evidence is appended; pending/rejected rings never overwrite it.
      accepted=[...accepted.filter(r=>!(r.serial===dock.serial&&r.ring===dock.ring)),
        {serial:dock.serial,ring:dock.ring,worn:[...dock.worn],trials:[...dock.trials]}];
    }
  } else if (op==='dockReturn') {
    const returned=sendBack(dock);
    if (blocked.includes(returned.number)) throw new RangeError('This numbered ring was already returned; its worn faces cannot be refreshed.');
    blocked=[...blocked,returned.number];
    dock=emptyDock(dock.serial);
  } else throw new RangeError('Unknown raw bench action.');
  return {bench,kit:bench.kit,collar,dock,accepted,receipts,blocked,events:[...session.events,event]};
}

export function pack(session) {
  const body={format:'ratchet-deck-v2',mode:session.bench.mode,number:session.bench.number,
    actions:session.events,blocked:session.blocked,accepted:session.accepted};
  const text=JSON.stringify(body);
  return JSON.stringify({...body,digest:sha256Hex(text)},null,2)+'\n';
}

function replay(mode,number,events,records) {
  // Replay starts from an empty live scene and rebuilds EVERY live fact from raw events.
  // Stored receiver records accumulate across games; the events in THIS file must reproduce
  // every accepted piece they themselves created, and cannot contradict the durable history.
  let session=start(mode,number);
  const storedBlocked=[...records.blocked];
  const storedAccepted=records.accepted;
  for(const event of events) session=act(session,event);
  if (JSON.stringify(session.blocked)!==JSON.stringify(storedBlocked)) {
    throw new RangeError('The return record does not match the replayed physical actions.');
  }
  const key=item=>`${item.serial}|${item.ring}`;
  const storedKeys=new Set(storedAccepted.map(key));
  for(const item of session.accepted) {
    const match=storedAccepted.find(x=>key(x)===key(item));
    if (!match||JSON.stringify(match)!==JSON.stringify(item)) {
      throw new RangeError('The accepted-piece record does not match the replayed physical receiving.');
    }
  }
  // Replay must never silently drop a stored accepted piece that belongs to this file's ring.
  session.accepted=[...storedAccepted];
  return session;
}

export function unpack(text) {
  const input=JSON.parse(text);
  if (input?.format==='ratchet-deck-v1') return unpackV1(input);
  if (input?.format!=='ratchet-deck-v2'||!Array.isArray(input.actions)||input.actions.length>120) {
    throw new RangeError('Choose a native Ratchet Deck draft.');
  }
  if (!Array.isArray(input.blocked)||!Array.isArray(input.accepted)) throw new RangeError('This draft is missing its receiver records.');
  const {digest,...body}=input;
  if (sha256Hex(JSON.stringify(body))!==digest) throw new RangeError('This draft was changed outside the real bench; reopen refused.');
  return replay(input.mode,input.number,input.actions,{accepted:input.accepted,blocked:input.blocked});
}

function unpackV1(input) {
  if (!Array.isArray(input.actions)||input.actions.length>120) throw new RangeError('Choose a native Ratchet Deck draft.');
  return input.actions.map(mapV1).reduce(act,start(input.mode,input.number));
}

function mapV1(event) {
  return event[0]==='release'?['release-collar']:event;
}
