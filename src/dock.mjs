import {drumLimit,seatedAt,teeth} from './drive.mjs';

const positiveTeeth=teeth.filter(t=>t>0);

// A fresh empty independent clamp. It never inherits page memory: its state is only ever
// reached by replaying recorded physical events.
export function emptyDock(serial) {
  if (typeof serial!=='string'||!/^[A-Z0-9-]{3,64}$/.test(serial)) throw new RangeError('Use a marked independent clamp serial.');
  return {serial,ring:null,wheel:0,worn:[],seated:null,bearing:null,top:null,trials:[],state:'empty'};
}

// Take over the same ring and its worn faces at an unloaded zero after the source unloaded it.
export function receiveTransfer(dock,bench) {
  if (!dock||dock.state!=='empty'||dock.ring) throw new RangeError('Open an empty independent clamp before taking the ring over.');
  if (!bench?.kit?.transferred) throw new RangeError('Transfer a physically unloaded kitted ring first.');
  if (bench.kit.bearing!==null||bench.kit.seated!==null) throw new RangeError('The source bearing exception must be gone after unloading.');
  return {...dock,ring:bench.number,wheel:0,worn:[...bench.kit.worn],seated:null,bearing:null,top:null,state:'idle'};
}

// Real top-load. Pushing to the exact current wheel without lifting does NOT clear a bearing.
export function push(dock,position) {
  if (!dock?.ring) throw new RangeError('Fit a ring on this clamp before pushing a load.');
  if (dock.state==='accepted') throw new RangeError('An accepted ring cannot be pushed again.');
  if (dock.state==='lifted') throw new RangeError('Release the current top load before pushing again.');
  if (!Number.isInteger(position)||position<0||position>drumLimit) throw new RangeError('Enter a whole load position from 0 through 10.');
  if (position<dock.wheel) throw new RangeError('A top load cannot sit below the clamp wheel position.');
  const lifted=position>dock.wheel;
  return {...dock,top:position,seated:lifted?null:dock.seated,bearing:lifted?null:dock.bearing,state:'lifted'};
}

// Real release. Without a true lift the load never left its carrying face, so there is no new
// seating. A genuine positive drop consumes a fresh face; acceptance uses the real rollback.
export function release(dock,allowedRollback) {
  if (!dock?.ring) throw new RangeError('Fit a ring on this clamp first.');
  if (dock.state!=='lifted'||dock.top===null) throw new RangeError('Stage a real top load before releasing it.');
  if (!Number.isInteger(allowedRollback)||allowedRollback<0) throw new RangeError('Enter a non-negative whole allowed rollback distance.');
  const lifted=dock.top>dock.wheel;
  if (!lifted) {
    // Equal to the current wheel: the load was never truly lifted, so the carrying face and
    // bearing exception stay; the release records zero physical rollback and always accepts.
    const held=dock.seated??dock.wheel;
    const trial={index:dock.trials.length+1,from:dock.top,held,
      rollback:0,allowedRollback,accepted:true,caught:false};
    return {...dock,top:null,state:'accepted',trials:[...dock.trials,trial]};
  }
  const available=positiveTeeth.filter(t=>t<=dock.top&&!dock.worn.includes(t));
  const held=available.length?Math.max(...available):0;
  const rollback=dock.top-held;
  const worn=[...dock.worn];
  let caughtNow=false;
  if (held>0&&held<dock.top) {worn.push(held);caughtNow=true;}
  const accepted=rollback<=allowedRollback;
  const trial={index:dock.trials.length+1,from:dock.top,held,rollback,allowedRollback,accepted,caught:caughtNow};
  // seated always tracks the carrying tooth; bearing only exists after a real positive drop.
  const seated=held;
  const bearing=caughtNow?held:null;
  if (accepted) {
    return {...dock,wheel:held,seated,bearing,top:null,worn,state:'accepted',
      trials:[...dock.trials,trial]};
  }
  // Rejected: the physical drop still happened and its worn face stays; the clamp keeps its state.
  return {...dock,wheel:held,seated,bearing,top:null,worn,state:'idle',
    trials:[...dock.trials,trial]};
}

// Return a failed/pending ring. The same-numbered ring can never refresh its worn faces.
export function sendBack(dock) {
  if (!dock?.ring) throw new RangeError('There is no ring on this clamp to return.');
  if (dock.state==='lifted') throw new RangeError('Release the top load before returning the ring.');
  if (dock.state==='accepted') throw new RangeError('An accepted ring cannot be returned.');
  return {number:dock.ring,worn:[...dock.worn],trials:[...dock.trials]};
}

export function hasBearing(dock) {
  return dock?.bearing!==null&&dock?.bearing!==undefined;
}

export {seatedAt};
