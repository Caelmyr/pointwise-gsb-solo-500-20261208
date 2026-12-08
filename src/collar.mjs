import {seatedAt} from './drive.mjs';

export const collars=Object.freeze({
  even:{name:'Even collar',serial:'EC-408',seats:[4,6,8],covered:[]},
  offset:{name:'Offset collar',serial:'OC-478',seats:[4,7,8],covered:[]},
  covered:{name:'Covered collar',serial:'CC-468',seats:[4,6,8],covered:[2]},
});
export const testPositions=3;

export function fit(bench,key) {
  if (!bench?.seal||bench.wheel!==8) throw new RangeError('Mount a truly issued eight-tooth source.');
  if (!Object.hasOwn(collars,key)) throw new RangeError('Select a marked independent test collar.');
  const {serial}=collars[key];
  return {source:bench.seal,key,serial,start:null,rows:[]};
}

export function load(collar,bench) {
  if (!collar||collar.source!==bench.seal||collar.start!==null||collar.rows.length===testPositions) {
    throw new RangeError('Fit this source and stage the next independent load position.');
  }
  return {...collar,start:bench.wheel-collar.rows.length};
}

export function letGo(collar,bench) {
  if (!collar||collar.source!==bench.seal||collar.start===null) throw new RangeError('Stage the actual test load before releasing it.');
  const {seats,covered}=collars[collar.key];
  const index=collar.rows.length;
  const caught=covered.includes(index)?null:seatedAt(seats,collar.start);
  const rollback=caught===null?null:collar.start-caught;
  return {...collar,start:null,rows:[...collar.rows,{index,from:collar.start,caught,rollback}]};
}

export function legacy(collar) {
  if (!collar||collar.rows.length!==testPositions) return '旧承孔票待录';
  return collars[collar.key].seats.length>=3?'旧承孔票签收':'旧承孔票退回';
}
