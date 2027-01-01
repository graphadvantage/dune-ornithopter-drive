import {pairKeys,pairTiltLimits,axisRange,clampAngles,readSavedOverrides,overrideSnapshot,overrideStorageKey} from './pair-overrides.js';

export function createOverridePanel({mounts,getProgress,onApply}){
  const $=s=>document.querySelector(s),limits=pairTiltLimits(mounts),inputs=new Map(),ranges=new Map(),outputs=new Map();
  let stored=null,storageAvailable=true;
  try{stored=readSavedOverrides(localStorage.getItem(overrideStorageKey),limits);}catch{storageAvailable=false;}
  const state=stored||{enabled:false,progress:0,pairs:Object.fromEntries(pairKeys.map(key=>[key,{x:0,y:0,z:0}]))};
  const format=n=>`${(Math.abs(n)<.0005?0:n).toFixed(1)}°`;
  for(const key of pairKeys){
    const field=document.createElement('fieldset');field.className='override-pair';const legend=document.createElement('legend');legend.textContent=key.replace(/\b\w/g,c=>c.toUpperCase());field.append(legend);
    for(const axis of ['x','y','z']){
      const id=`pair-${key.replaceAll(' ','-')}-${axis}`,row=document.createElement('div');row.className='override-row';
      const label=document.createElement('label');label.className=`override-axis ${axis}`;label.htmlFor=id;label.textContent=axis.toUpperCase();
      const input=document.createElement('input');input.id=id;input.type='range';input.step='.1';input.setAttribute('aria-label',`${key} ${axis.toUpperCase()} rotation`);
      const output=document.createElement('output');output.htmlFor=id;output.id=`${id}-value`;input.setAttribute('aria-describedby',`${id}-range`);
      const range=document.createElement('p');range.className='override-range';range.id=`${id}-range`;
      row.append(label,input,output);field.append(row,range);inputs.set(`${key}:${axis}`,input);ranges.set(`${key}:${axis}`,range);outputs.set(`${key}:${axis}`,output);
      input.addEventListener('input',()=>{
        const value=Number(input.value);state.enabled=true;state.pairs[key]=clampAngles({...state.pairs[key],[axis]:value},limits[key],axis);
        onApply();save();
      });
    }
    $('#override-sliders').append(field);
  }
  function render(){
    $('#overrides-enabled').checked=state.enabled;
    for(const key of pairKeys)for(const axis of ['x','y','z']){
      const id=`${key}:${axis}`,[min,max]=axisRange(state.pairs[key],axis,limits[key]),input=inputs.get(id);
      input.min=String(min);input.max=String(max);input.value=String(state.pairs[key][axis]);
      outputs.get(id).value=format(state.pairs[key][axis]);ranges.get(id).textContent=`${format(min)} to ${format(max)}`;
    }
    $('#override-values').value=JSON.stringify(overrideSnapshot(state,getProgress()),null,2);
  }
  function save(){
    render();
    if(storageAvailable){try{localStorage.setItem(overrideStorageKey,$('#override-values').value);$('#override-save-status').textContent='Saved in this browser. Tell me when the settings are ready.';}catch{storageAvailable=false;}}
    if(!storageAvailable)$('#override-save-status').textContent='Browser storage is unavailable. Use Copy settings to keep this pose.';
  }
  $('#overrides-enabled').addEventListener('change',event=>{state.enabled=event.target.checked;onApply();save();});
  $('#overrides-reset').addEventListener('click',()=>{state.enabled=false;onApply();save();});
  $('#overrides-copy').addEventListener('click',async()=>{
    save();try{await navigator.clipboard.writeText($('#override-values').value);$('#override-save-status').textContent='Settings copied.';}
    catch{$('#override-values').focus();$('#override-values').select();$('#override-save-status').textContent='Settings selected. Copy them to keep this pose.';}
  });
  render();if(!storageAvailable)$('#override-save-status').textContent='Browser storage is unavailable. Use Copy settings to keep this pose.';
  return {initialProgress:state.progress,get enabled(){return state.enabled;},rotations:()=>state.enabled?state.pairs:null,
    useAutomatic(){state.enabled=false;onApply();save();},
    sync(actual){if(!state.enabled)state.pairs=Object.fromEntries(pairKeys.map(key=>[key,{...actual[key]}]));render();},save};
}
