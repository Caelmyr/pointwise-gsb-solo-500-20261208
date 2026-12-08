import {advance,issue,mount} from './bench.mjs';
import {fit,letGo,load,testPositions} from './collar.mjs';

export function start(mode,number) {
  return {bench:mount(mode,number),collar:null,receipts:[],events:[]};
}

export function act(session,event) {
  if (!Array.isArray(event)||session.events.length>=120) throw new RangeError('Cannot read this raw bench action.');
  const [op,arg]=event;
  if (event.length!==(op==='wind'||op==='fit'?2:1)) throw new RangeError('Unexpected raw action arguments.');
  let {bench,collar,receipts}=session;
  if (op==='wind') bench=advance(bench,arg);
  else if (op==='issue') bench=issue(bench);
  else if (op==='fit') collar=fit(bench,arg);
  else if (op==='load') collar=load(collar,bench);
  else if (op==='release') collar=letGo(collar,bench);
  else if (op==='retain') {
    if (!collar||collar.rows.length!==testPositions) throw new RangeError('Finish the physical trial before retaining its record.');
    receipts=[...receipts.filter(r=>r.serial!==collar.serial),collar];
  } else throw new RangeError('Unknown raw bench action.');
  return {bench,collar,receipts,events:[...session.events,event]};
}

export function pack(session) {
  return JSON.stringify({format:'ratchet-deck-v1',mode:session.bench.mode,number:session.bench.number,actions:session.events},null,2)+'\n';
}

export function unpack(text) {
  const input=JSON.parse(text);
  if (input?.format!=='ratchet-deck-v1'||!Array.isArray(input.actions)||input.actions.length>120) throw new RangeError('Choose a native Ratchet Deck draft.');
  return input.actions.reduce(act,start(input.mode,input.number));
}
