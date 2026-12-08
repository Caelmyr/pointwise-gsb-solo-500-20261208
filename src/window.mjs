export const work=Object.freeze({moves:8,wear:2,goal:8});
export const lesson=Object.freeze({goal:7});

export function tally(rows) {
  return rows.reduce((sum,row)=>({
    moves:sum.moves+1, wear:sum.wear+row.lost,
    forward:sum.forward+Math.max(0,row.swept), back:sum.back+Math.max(0,-row.swept),
  }),{moves:0,wear:0,forward:0,back:0});
}

export function remaining(rows, limits=work) {
  const sum=tally(rows);
  return {moves:limits.moves-sum.moves,wear:limits.wear-sum.wear};
}

export function ready(bench,limits=work) {
  const budget=remaining(bench.rows,limits);
  return bench.mode==='work'&&bench.handle===0&&bench.wheel===limits.goal&&budget.moves>=0&&budget.wear>=0;
}

export function legacyLesson(bench) {
  return bench.rows.length&&bench.handle===0 ? (tally(bench.rows).forward>=lesson.goal?'旧行程签收':'旧行程未达') : '旧行程未完';
}
