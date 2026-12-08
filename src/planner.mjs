import {drumLimit,stops} from './drive.mjs';
import {defaultMoves,defaultWear,goal,previewCatch} from './kit.mjs';

function checkPosition(value) {
  if (!Number.isInteger(value)||value<0||value>drumLimit) throw new RangeError('Enter two whole downstream load positions from 0 through 10.');
}

// Pure forward simulation of a kitted continuation, replaying the same physical rules.
function simulate(base,route) {
  let {handle,wheel,worn,movesLeft,wearLeft}=base;
  let seated=null; // tooth carrying the current load after a release; null after a lift
  let bearing=null; // consumed-face exception from a real positive drop only
  let lastSwept=0;
  const rows=[];
  for(const to of route){
    if(!stops.includes(to)||to===handle) return null;
    if(movesLeft<=0) return null;
    const swept=to-handle;
    const loaded=wheel+Math.max(0,swept);
    if(loaded>drumLimit) return null;
    const releasing=swept<0;
    let held;
    if(!releasing){held=loaded;seated=null;bearing=null;}
    else if(lastSwept<0&&seated!==null){
      // Consecutive release on a load that was never lifted: no new seating, wheel stays.
      held=seated;
    } else{
      const available=[2,4,6,7,8].filter(t=>t<=loaded&&!worn.includes(t));
      held=available.length?Math.max(...available):0;
      seated=held;
      if(held>0&&held<loaded){
        if(worn.includes(held)) return null;
        if(wearLeft<=0) return null;
        worn=[...worn,held];
        wearLeft-=1;
        bearing=held; // positive drop: consumed face now carries the current load
      } else {
        bearing=null; // exact seat or zero floor: no consumed-face exception
      }
    }
    rows.push({to,swept,previousWheel:wheel,loaded,held,lost:loaded-held});
    handle=to;wheel=held;movesLeft-=1;lastSwept=swept;
  }
  return {handle,wheel,worn,rows};
}

// Every executable continuation from the real current scene. Nothing is prefixed or canned:
// the search starts from the actual wheel, handle, worn faces and remaining budget every call.
export function plans(bench,{positions=[5,9],moveLimit=bench.kit?.moveLimit??defaultMoves,wearLimit=defaultWear}={}) {
  if(!bench.kit||bench.kit.transferred) throw new RangeError('Plan only from an active kitted source bench.');
  if(!Array.isArray(positions)||positions.length!==2) throw new RangeError('Enter exactly two downstream load positions.');
  positions.forEach(checkPosition);
  // The move limit is fixed when the game opens: planning can only reason within it, never beyond.
  const fixedLimit=bench.kit.moveLimit;
  if(moveLimit>fixedLimit) throw new RangeError('The move limit was fixed at the game start and cannot be raised.');
  const usedMoves=bench.rows.length;
  const usedWear=bench.kit.worn.length;
  if(usedMoves>moveLimit||usedWear>wearLimit) throw new RangeError('The real scene already exceeds the stated budget.');
  const base={handle:bench.handle,wheel:bench.wheel,worn:[...bench.kit.worn],
    movesLeft:moveLimit-usedMoves,wearLeft:wearLimit-usedWear};
  const found=new Map();
  const walk=route=>{
    const currentHandle=route.length?route.at(-1):base.handle;
    for(const to of stops){
      if(to===currentHandle) continue; // never plan a no-op stroke into the stop already held
      const candidate=[...route,to];
      const end=simulate(base,candidate);
      if(end===null) continue;
      if(end.handle===0&&end.wheel===goal){
        const key=candidate.join('-');
        if(!found.has(key)){
          const catches=positions.map(p=>previewCatch({kit:{worn:end.worn}},p));
          found.set(key,{route:candidate,moves:candidate.length,
            worn:[...end.worn].sort((a,b)=>a-b),wear:end.worn.length,
            catches,catchPositions:[...positions],
            next:candidate[0]});
        }
      }
      if(candidate.length<base.movesLeft) walk(candidate);
    }
  };
  walk([]);
  const all=[...found.values()];
  // Pareto frontier on the two protected downstream catch teeth (higher is better).
  const dominates=(a,b)=>a.catches[0].held>=b.catches[0].held&&a.catches[1].held>=b.catches[1].held
    &&(a.catches[0].held>b.catches[0].held||a.catches[1].held>b.catches[1].held);
  const frontier=all.filter(p=>!all.some(q=>dominates(q,p)));
  return {all,frontier};
}

// Declared default preference: protect the first load position; the second breaks ties,
// then fewer moves, then an executable first stroke, then the lexicographically smaller route.
export function choose(frontier,preference=0,baseHandle=0) {
  if(!frontier.length) return null;
  if(preference!==0&&preference!==1) throw new RangeError('Pick one of the two declared downstream positions.');
  const ordered=[...frontier].sort((a,b)=>
    (b.catches[preference].held-a.catches[preference].held)||
    (b.catches[1-preference].held-a.catches[1-preference].held)||
    (a.moves-b.moves)||
    // a route whose first stroke moves off the current handle is always executable first
    (a.route[0]===baseHandle?1:0)-(b.route[0]===baseHandle?1:0)||
    (a.route.join(',').localeCompare(b.route.join(','))));
  return ordered[0];
}
