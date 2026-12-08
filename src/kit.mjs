import {drumLimit,seatedAt,stops,teeth} from './drive.mjs';

export const defaultMoves=6;
export const defaultWear=2;
export const goal=8;
const positiveTeeth=teeth.filter(t=>t>0); // 2,4,6,7,8; 0 is the permanent floor and never wears

export function checkMoveLimit(moves) {
  if (!Number.isInteger(moves)||moves<1||moves>8) throw new RangeError('Set a whole move limit from 1 through 8 before the run starts.');
}

// A kitted bench starts from a genuine blank zero work bench and keeps its original number.
export function installKit(bench,moveLimit=defaultMoves) {
  if (bench.mode!=='work') throw new RangeError('The disposable tooth kit fits a Shop shift bench only.');
  if (bench.kit) throw new RangeError('This bench already carries a one-time tooth kit.');
  if (bench.seal) throw new RangeError('A sealed source cannot start a new kitted run.');
  if (bench.handle!==0||bench.wheel!==0||bench.rows.length!==0) {
    throw new RangeError('A new kitted run only accepts a genuine blank zero shop draft.');
  }
  checkMoveLimit(moveLimit);
  // seated: tooth currently carrying the load after a release (cleared by a real lift).
  // bearing: the subset created by a real positive drop; its face is consumed but still holds this load.
  return {...bench,kit:{moveLimit,wearLimit:defaultWear,worn:[],seated:null,bearing:null,transferred:false}};
}

export function kitState(bench) {
  if (!bench.kit) return null;
  const moves=bench.rows.length;
  return {
    moveLimit:bench.kit.moveLimit,wearLimit:bench.kit.wearLimit,
    movesLeft:bench.kit.moveLimit-moves,
    wearUsed:bench.kit.worn.length, // budget counts real positive seating events, not aggregate travel
    wearLeft:bench.kit.wearLimit-bench.kit.worn.length,
    worn:[...bench.kit.worn],seated:bench.kit.seated,bearing:bench.kit.bearing,transferred:bench.kit.transferred,
    done:bench.handle===0&&bench.wheel===goal,
  };
}

export function kitAdvance(bench,to) {
  if (!bench.kit) throw new RangeError('Install the one-time tooth kit before running a kitted stroke.');
  if (bench.kit.transferred) throw new RangeError('The ring was unloaded and transferred; the source bench can no longer move.');
  if (bench.seal) throw new RangeError('The issued source is frozen.');
  if (!stops.includes(to)||to===bench.handle) throw new RangeError('Move to a different marked physical stop.');
  if (bench.rows.length+1>bench.kit.moveLimit) throw new RangeError('This stroke would exceed the move budget. The stroke was not run.');
  const swept=to-bench.handle;
  const loaded=bench.wheel+Math.max(0,swept);
  if (loaded>drumLimit) throw new RangeError('The drum would pass its end stop. The stroke was not run.');
  const worn=[...bench.kit.worn];
  const last=bench.rows.at(-1);
  const releasing=swept<0;
  const stillOnSameFace=releasing&&last?.swept<0&&bench.kit.seated!==null;
  let held;
  let caughtNow=false;
  let seated;
  let bearing;
  if (!releasing) {
    // Lifting: the wheel physically advances and the load leaves every current bearing face.
    held=loaded;
    seated=null;
    bearing=null;
  } else if (stillOnSameFace) {
    // Consecutive release while THIS load has never been lifted off: not a new seating.
    // The same carrying face keeps holding the load, the wheel does not move again.
    held=bench.kit.seated;
    seated=bench.kit.seated;
    bearing=bench.kit.bearing;
  } else {
    // A genuine fall after lift-off (or the first release): settle on the highest tooth
    // still available for a fresh seating.
    const available=positiveTeeth.filter(t=>t<=loaded&&!worn.includes(t));
    held=available.length?Math.max(...available):0;
    seated=held;
    if (held>0&&held<loaded) {
      // Real positive seating on a fresh physical face: consume it, but it still holds THIS load.
      worn.push(held);
      caughtNow=true;
      if (worn.length>bench.kit.wearLimit) throw new RangeError('This drop would exceed the rollback budget. The stroke was not run.');
      bearing=held;
    } else {
      // Zero rollback (exact seat) or the permanent zero floor: zero drops never wear.
      bearing=null;
    }
  }
  const row={step:bench.rows.length+1,previousHandle:bench.handle,handle:to,swept,
    previousWheel:bench.wheel,loaded,held,lost:loaded-held,
    caught:caughtNow,bearing,bearingWorn:caughtNow};
  return {...bench,handle:to,wheel:held,rows:[...bench.rows,row],
    kit:{...bench.kit,worn,seated,bearing}};
}

// Preview a release at a downstream load position without touching the bench.
// Returns the tooth that would catch and the rollback distance under the current worn set.
export function previewCatch(bench,loadPosition) {
  if (!Number.isInteger(loadPosition)||loadPosition<0||loadPosition>drumLimit) throw new RangeError('Enter a whole load position from 0 through 10.');
  const available=teeth.filter(t=>t<=loadPosition&&!(t>0&&bench.kit.worn.includes(t)));
  const held=available.length?Math.max(...available):0;
  return {loaded:loadPosition,held,rollback:loadPosition-held};
}

export function canTransfer(bench) {
  return Boolean(bench.kit)&&!bench.kit.transferred&&bench.handle===0&&bench.wheel===goal;
}

// The user physically unloads the ring. The source bench keeps its worn faces but loses the
// current-load bearing exception; the downstream clamp takes the ring over at an unloaded zero.
export function transfer(bench) {
  if (!canTransfer(bench)) throw new RangeError('First finish at wheel eight with the handle home, then unload the ring.');
  return {...bench,kit:{...bench.kit,seated:null,bearing:null,transferred:true}};
}

export {seatedAt};
