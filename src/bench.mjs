import {wind} from './drive.mjs';
import {ready,remaining} from './window.mjs';

export function mount(mode,number) {
  if (!['lesson','work'].includes(mode)||typeof number!=='string'||!/^[A-Z0-9-]{4,64}$/i.test(number)) {
    throw new RangeError('Use a native bench and a valid original number.');
  }
  return {mode,number,handle:0,wheel:0,rows:[],seal:null};
}

export function advance(bench,to) {
  if (bench.seal) throw new RangeError('The issued source is frozen.');
  const row=wind(bench,to);
  const rows=[...bench.rows,{step:bench.rows.length+1,...row}];
  const limit=remaining(rows);
  if (bench.mode==='work'&&(limit.moves<0||limit.wear<0)) throw new RangeError('This stroke would exceed the real shop budget.');
  return {...bench,handle:to,wheel:row.held,rows};
}

export function issue(bench) {
  if (bench.seal||!ready(bench)) throw new RangeError('First finish a real work run at tooth eight with the handle home.');
  return {...bench,seal:`${bench.number}-${bench.rows.map(row=>row.handle).join('')}-W${bench.wheel}`};
}
