export const stops=Object.freeze([0,2,5]);
export const teeth=Object.freeze([0,2,4,6,7,8]);
export const drumLimit=10;

export function seatedAt(supports, loadedIndex) {
  const prior=supports.filter(tooth=>tooth<=loadedIndex);
  return prior.length?Math.max(...prior):null;
}

export function wind(position,request) {
  if (!stops.includes(request)||request===position.handle) throw new RangeError('Move to a different marked physical stop.');
  const swept=request-position.handle;
  const loaded=position.wheel+Math.max(0,swept);
  if (loaded>drumLimit) throw new RangeError('The drum would pass its end stop. The stroke was not run.');
  const held=swept>0?loaded:seatedAt(teeth,loaded);
  return {previousHandle:position.handle,handle:request,swept,previousWheel:position.wheel,loaded,held,lost:loaded-held};
}
