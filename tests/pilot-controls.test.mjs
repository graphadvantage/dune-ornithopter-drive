import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
function setup(){
  const hooks=[],effects=[];let cursor=0,tree;
  const jsx=(type,props)=>({type,props});
  const context={THREE:{},jsx,jsxs:jsx,Slider:'Slider',Button:'Button',Switch:'Switch',ToggleGroup:'ToggleGroup',ToggleGroupItem:'ToggleGroupItem',
    document:{addEventListener(){},removeEventListener(){},body:{style:{}}},window:{},
    useState(initial){const i=cursor++;if(!(i in hooks))hooks[i]={value:initial};return[hooks[i].value,v=>hooks[i].value=typeof v==='function'?v(hooks[i].value):v];},
    useRef(initial){const i=cursor++;if(!(i in hooks))hooks[i]={current:initial};return hooks[i];},
    useEffect(callback,deps){const i=cursor++,old=hooks[i];if(!old||deps.some((d,j)=>d!==old.deps[j]))effects.push(()=>{old?.cleanup?.();hooks[i]={deps,cleanup:callback()};});}
  };
  const Widget=vm.runInNewContext(html.slice(html.indexOf('const wingPlanform ='),html.indexOf('window.__WIDGET_ID__'))+'\nWidget;',context);
  const nodes=tree=>tree&&typeof tree==='object'?[tree,...[tree.props?.children, typeof tree.props?.label === "object" ? tree.props.label : null].flat(Infinity).flatMap(nodes)]:[];
  const render=()=>{cursor=0;tree=Widget();while(effects.length)effects.shift()();return tree;};
  const control=(type,label)=>nodes(tree).find(n=>n.type===type&&(n.props.label===label||n.props['aria-label']===label))?.props;
  render();return {hooks,render,control,nodes:()=>nodes(tree),setFlight(value){hooks.find(h=>h?.value&&typeof h.value==='object'&&'frequencyHz'in h.value).value=value;render();}};
}
test('pilot controls are unitless power inputs and their existing value slots show computed speeds',()=>{
  const app=setup();let forward=app.control('Slider','Forward / Reverse');
  assert.equal(forward.min,-1);assert.equal(forward.max,1);forward.onValueChange([.75]);app.render();
  assert.equal(app.control('Slider','Forward / Reverse').value[0],.75);
  assert.ok(app.nodes().some(n=>n.props?.children==='0.0 m/s'));
  app.setFlight({frequencyHz:12,forwardSpeedMps:17.34,climbSpeedMps:-2.16,peakTipSpeedMps:120});
  assert.ok(app.nodes().some(n=>n.props?.children==='+17.3 m/s'));
  assert.ok(app.nodes().some(n=>n.props?.children==='-2.2 m/s'));
  assert.ok(!app.nodes().some(n=>typeof n.props?.children==='string'&&/\((Fwd|Rev|Hover|Climb|Desc)\)/.test(n.props.children)));
  assert.equal(app.control('Slider','Forward / Reverse').value[0],.75);
  for(const text of ['-50.0 m/s','+50.0 m/s','-10.0 m/s','+10.0 m/s'])assert.ok(!app.nodes().some(n=>n.props?.children===text));
});
test('automatic frequency is displayed, manual frequency overrides it, and a pilot edit restores automatic control',()=>{
  const app=setup();app.setFlight({frequencyHz:14.5,forwardSpeedMps:10,climbSpeedMps:0,peakTipSpeedMps:90});
  assert.equal(app.control('Slider','Flap frequency').value[0],14.5);
  assert.equal(app.control('Slider','Flap frequency').max,60);
  app.control('Slider','Flap frequency').onValueChange([45]);app.render();
  assert.equal(app.control('Slider','Flap frequency').value[0],45);
  assert.ok(app.hooks.some(h=>h?.value===45));
  app.control('Slider','Climb / Descend').onValueChange([.25]);app.render();
  assert.ok(!app.hooks.some(h=>h?.value===45));
});
test('the tip limit replaces thrust limit, carries the tooltip, and kg labels use one decimal',()=>{
  const app=setup(),cap=app.control('Slider','Wing tip speed limit');
  assert.equal(cap.min,0);assert.equal(cap.max,340);assert.equal(cap.value[0],340);
  assert.equal(app.control('Slider','Thrust limit'),undefined);
  const tooltip=app.nodes().find(n=>n.props?.role==='tooltip');
  assert.equal(tooltip.props.children,'speeds > 340 m/s are supersonic');
  const help=app.control('button','Wing tip speed limit information');
  assert.equal(help['aria-describedby'],tooltip.props.id);
  let focused=false;help.onClick({currentTarget:{focus(){focused=true;}}});
  assert.equal(focused,true,'Tapping the help button opens the focus tooltip on touch devices');
  assert.ok(app.nodes().filter(n=>Array.isArray(n.props?.children)).some(n=>n.props.children.includes('0.0 kg')));
});
test('jet, JATO and weight readouts show the solved values, and the blade angle reaches the renderer',()=>{
  const app=setup(),text=name=>{const node=app.nodes().find(n=>n.props?.className?.split(' ').includes(name));return node&&[node.props.children].flat(Infinity)[1].props;};
  const point={frequencyHz:12,forwardSpeedMps:80,climbSpeedMps:0,peakTipSpeedMps:300,patternScale:1,bladeAngleDeg:27.25,loadFraction:1,jetTiltDeg:52.3,jatoKg:4.2};
  app.setFlight(point);
  assert.equal(text('viewport-jet-tilt').children,'+52°');assert.equal(text('viewport-jato').children,'4 kg');
  assert.equal(text('viewport-weight').children,'100%');assert.ok(!text('viewport-weight').className.includes('is-overspeed'));
  assert.ok(app.hooks.some(h=>h?.current===27.25),'Renderer reads the solved blade angle');
  app.setFlight({...point,forwardSpeedMps:-80,jetTiltDeg:-52.3,loadFraction:.42});
  assert.equal(text('viewport-jet-tilt').children,'-52°');assert.equal(text('viewport-weight').children,'42%');
  assert.ok(text('viewport-weight').className.includes('is-overspeed'));
  app.control('Switch','Stow wing').onCheckedChange(true);app.render();
  for(const name of ['viewport-jet-tilt','viewport-jato','viewport-weight'])assert.equal(text(name),undefined);
});
test('stow retains length, provides a separated toggle, and disables flight controls',()=>{
  const app=setup();app.control('Slider','Wing length').onValueChange([7]);app.render();
  app.control('Switch','Stow wing').onCheckedChange(true);app.render();
  assert.equal(app.control('Switch','Unstow wing').checked,true);
  assert.equal(app.control('Slider','Wing length').value[0],7);
  assert.equal(app.control('Slider','Forward / Reverse').disabled,true);
  assert.ok(app.nodes().some(n=>n.props?.style?.gridTemplateColumns==='1fr 1rem 1fr'));
  // Simulate the renderer completing the three-second stow.
  const ref=app.hooks.find(h=>h?.current&&typeof h.current==='object'&&'beginWingTransition'in h.current);
  assert.ok(ref);
});

test('the real slider component keeps a text accessibility label when its visible label contains the info icon',()=>{
  const jsx=(type,props)=>({type,props}),label=jsx('span',{children:'Wing tip speed limit'});
  const component=html.slice(html.indexOf('const Slider = React.forwardRef('),html.indexOf('Slider.displayName ='));
  const Slider=vm.runInNewContext(component+'\nSlider;',{
    React:{forwardRef:fn=>fn,useState:initial=>[initial,()=>{}],useRef:initial=>({current:initial})},
    jsx,jsxs:jsx,SliderPrimitive:{Root:'root',Track:'track',Range:'range',Thumb:'thumb'},
    formatSliderValue:value=>String(value),computeSliderMaxChars:()=>7,MIN_READOUT_CHARS:3,
    useIsomorphicLayoutEffect(){},cn:(...values)=>values.filter(Boolean).join(' '),sanitizeLayoutClassName:value=>value
  });
  const tree=Slider({label,'aria-label':'Wing tip speed limit',value:[340],min:0,max:340},null);
  const nodes=tree=>tree&&typeof tree==='object'?[tree,...[tree.props?.children].flat(Infinity).flatMap(nodes)]:[];
  assert.equal(nodes(tree).find(n=>n.type==='thumb').props['aria-label'],'Wing tip speed limit');
});
