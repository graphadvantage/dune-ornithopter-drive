// UI entry helpers; the rig remains authoritative for bounds and pose precision.
export function parseControlValue(text){
  const value=text.trim().replaceAll('−','-');
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value))return null;
  const number=Number(value);return Number.isFinite(number)?number:null;
}
export function formatControlValue(value,kind){
  const places=kind==='prismatic'?3:1;
  return Math.abs(Number(value.toFixed(places))-value)<1e-8?value.toFixed(places):String(Number(value.toFixed(4)));
}
export function rangeStep(value,control){
  const ticks=(value-control.min)/control.step;
  // Preserve an exact typed override rather than letting the native range snap
  // it silently. Pointer dragging returns to the normal configured increments.
  return Math.abs(ticks-Math.round(ticks))<1e-7?String(control.step):'any';
}
