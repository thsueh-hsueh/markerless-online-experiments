import {mount as visual} from './partial-diagonal-v2.js';
let current=null;
function silence(){
 const old=current;current=null;
 if(old){old.pause();old.removeAttribute('src');old.load()}
}
function say(name){
 silence();
 if(typeof Audio==='undefined')return null;
 const version=name==='lesson'?'v9':['card','timing'].includes(name)?'v7':'v6';
 const clip=new Audio(new URL('../assets/partial-voice-'+version+'/'+name+'.mp3',import.meta.url).href);
 current=clip;clip.preload='auto';// Practice clips measure -23.1 LUFS, constraints -25.1 LUFS.
 clip.volume=name.startsWith('practice') ? .85*Math.pow(10,-2/20) : .85;
 clip.setAttribute('playsinline','');
 const failed=()=>{if(current===clip)silence()};
 clip.addEventListener('error',failed,{once:true});
 try{Promise.resolve(clip.play()).catch(failed)}catch{failed()}
 return clip;
}
export function mount9(stage,mapping,done){
 silence();
 const end=()=>{silence();done()};
 if(stage==='composition')return composition(mapping,end);
 if(stage==='cardinal-probe')return cardinal(mapping,end);
 const ui=visual(stage,mapping,end);
 // Legacy <main> lessons inherit the motor stage width. Keep the fixed
 // backdrop edge to edge without resizing the centered content panel.
 const overlay=document.getElementById('fi-v25-overlay');
 if(overlay?.tagName==='MAIN'){
   overlay.style.cssText+=';inset:0!important;width:auto!important;max-width:none!important;margin:0!important;height:auto!important;max-height:none!important;border-radius:0!important;';
 }
 const prompt={'baseline-left':'left','baseline-right':'right',ready:'ready','diagonal-probe':'probe'}[stage];
 if(prompt)say(prompt);
 return {...ui,dispose(){silence();ui.dispose()}};
}
import {drawOpenSourcePalm as palm,drawGem as gem,drawTreasureCompassCursor as cursor} from '../assets/v25-full-instruction/task-art.js?v=6';
const gold='#f4d38a',blue='#94d7f6';
export function composition(mapping,done,timingPreview=false){
 if(!document.querySelector('link[data-fi-v25-style]')){
  const css=document.createElement('link');css.dataset.fiV25Style='1';css.rel='stylesheet';
  css.href=new URL('../assets/v25-full-instruction/instruction.css?v=15',import.meta.url).href;document.head.append(css);
 }
 const now=()=>performance.now(),started=now(),elapsed=t=>Math.round(now()-t);
 const data={stage:'composition',mapping,completed:false,passed:null,replayCount:0,answerLog:[],quizRounds:[],lessonViews:[]};
 let raf=0,attempt=0;
 function el(p,tag,cls='',text=''){const n=document.createElement(tag);n.className=cls;n.textContent=text;p.append(n);return n}
 const root=el(document.body,'div');root.id='fi-v25-overlay';root.setAttribute('role','main');
 const panel=el(root,'section','fi-panel');
 function reset(title){silence();cancelAnimationFrame(raf);panel.replaceChildren();el(panel,'h1','',title)}
 function btn(p,label,click,cls=''){const b=el(p,'button',cls,label);b.type='button';b.onclick=click;return b}
 function primary(label,fn){return btn(el(panel,'div','fi-controls'),label,fn,'fi-primary')}
 function art(hand=false){
  const box=el(panel,'div','fi-card');box.style.cssText='align-self:center;position:relative;padding:0;width:min(100%, '+(hand?'52vh,480px':'54vh,460px')+')';
  const canvas=el(box,'canvas');canvas.width=840;canvas.height=hand?420:840;
  canvas.style.cssText='width:100%;height:auto;max-width:none;aspect-ratio:'+(hand?'2/1':'1/1');
  const c=canvas.getContext('2d');c.scale(2,2);return {box,c};
 }
 function caption(text){const p=el(panel,'p','fi-question',text);p.style.color=gold;return p}
 function dispose(){silence();cancelAnimationFrame(raf);root.remove()}
 function finish(){data.completed=true;dispose();done()}
 const points={up:[210,54,0],right:[366,210,1],down:[210,366,2],left:[54,210,3]};
 function ring(c,x,y,r,color,width=2){
  c.beginPath();c.strokeStyle=color;c.lineWidth=width;c.arc(x,y,r,0,2*Math.PI);c.stroke();
 }
 function board(c,active,diagonal=0,progress=0,quiz=false){
  c.clearRect(0,0,420,420);ring(c,210,210,156,'#435671');
  for(const [key,[x,y,i]] of Object.entries(points)){
   const lit=active.includes(key);
   gem(c,x,y,lit?26:22,i,0);
   if(lit)ring(c,x,y,34,gold,3);
   else if(!quiz){c.beginPath();c.arc(x,y,39,0,2*Math.PI);c.fillStyle='rgba(14,30,53,.75)';c.fill()}
  }
  const dx=diagonal*156/Math.SQRT2;
  if(diagonal){
   gem(c,210+dx,210-dx,29,4,0);
   ring(c,210+dx,210-dx,36,gold,quiz?3:1.5);
  }
  if(progress>0){
   c.beginPath();c.moveTo(210,210);c.lineTo(210+dx*progress,210-dx*progress);
   c.lineWidth=4;c.strokeStyle=gold;c.stroke();
  }
  cursor(c,210+dx*progress,210-dx*progress);
 }
 function lesson(replay=false){
  reset('Remember how you reached these gems?');
  const title=panel.firstChild,{c}=art(),hint=caption('Recall the movement you used to reach this gem.');
  const row=el(panel,'div','fi-controls'),again=btn(row,'Replay',()=>{data.replayCount++;lesson(true)}),next=btn(row,'Continue',timingCheck,'fi-primary');
  next.disabled=true;again.hidden=true;
  hint.style.minHeight='1.35em';const start=now();data.lessonViews.push({attempt:attempt+1,replay,startMs:elapsed(started)});
  const log=data.lessonViews.at(-1),clip=say('lesson');
  let last=0,changed=now(),fallback=clip?null:start;
  log.audioMode=clip?'recorded':'visual';
  function tick(){
   const clock=now();
   if(fallback===null){
    const sample=clip.currentTime*1000;
    if(sample>last){last=sample;changed=clock}
    if(clip.ended)last=18770;
    else if(current!==clip||clock-changed>4500){
     if(current===clip)silence();
     fallback=clock-last;log.audioMode='visual_fallback';
    }
   }
   const t=fallback===null?last:clock-fallback;
   if(t<7950)board(c,['up']);
   else if(t<12750){hint.textContent='Now recall the movement for this gem.';board(c,['right'])}
   else{
    title.textContent='Use those same two movements together.';
    hint.textContent=t<15050?'':'Move both hands at the same time to reach the diagonal target.';
    hint.style.minHeight='1.35em';
    const u=Math.max(0,Math.min(1,(t-15950)/2000));
    board(c,t>=15050?[]:['right','up'],t>=15050?1:0,u*u*(3-2*u));
   }
   if(t<18650)raf=requestAnimationFrame(tick);else{again.hidden=false;next.disabled=false}
  }tick();
 }
 function gemCheck(){
  reset('Which two movements would you combine?');
  const {box,c}=art();board(c,[],-1,0,true);
  caption('Select two gems to reach the gold gem.');say('pair');
  const start=now(),changes=[],buttons={},selected=new Set();
  for(const [key,[x,y]] of Object.entries(points)){
   const b=btn(box,'',()=>{
    if(selected.has(key))selected.delete(key);
    else if(selected.size<2)selected.add(key);
    else return;
    changes.push({value:key,selected:selected.has(key),rtMs:elapsed(start)});
    for(const [k,node] of Object.entries(buttons)){
     node.setAttribute('aria-pressed',String(selected.has(k)));
     node.disabled=selected.size===2&&!selected.has(k);
    }
    confirm.disabled=selected.size!==2;
   },'fi-target-choice');
   b.style.left=x/4.2+'%';b.style.top=y/4.2+'%';
   b.setAttribute('aria-label',key+' gem');b.setAttribute('aria-pressed','false');buttons[key]=b;
  }
  const confirm=primary('Confirm',()=>{
   data.answerLog.push({attempt:++attempt,type:'cardinal_pair',target:'downLeft',response:[...selected],correctResponse:['left','down'],correct:selected.has('left')&&selected.has('down'),selectionHistory:changes,responseTimeMs:elapsed(start)});
   const score=data.answerLog.slice(-2).filter(x=>x.correct).length;
   data.quizRounds.push({attempt,score,total:2,passed:score===2});
   if(score<2){reset('Let’s review again.');say('review');primary('Review',()=>lesson());return}
   data.passed=true;data.comprehensionFailed=false;
   reset('Ready for the diagonal gems?');caption('Keep aiming for the gem, even when the cursor disappears.');say('start');primary('Start',finish);
  });confirm.disabled=true;
 }
 function timingCheck(){
  reset('How should you move your hands to reach a diagonal gem?');
  const row=el(panel,'div','fi-scene fi-hands-only');
  row.style.cssText='max-width:760px;gap:clamp(8px,2vw,20px)';
  const order=Math.random()<.5?['together','sequential']:['sequential','together'];
  const changes=[],items=[];let selected=null;
  for(const key of order){
   const b=btn(row,'',()=>{
    selected=key;changes.push({value:key,rtMs:elapsed(start)});
    items.forEach(o=>{o.b.setAttribute('aria-pressed',String(o.key===key));o.b.style.background=o.key===key?'#273953':'#10213a';o.b.style.borderColor=o.key===key?gold:'#435671'});
    confirm.disabled=false;
   });
   b.style.cssText='color:#f5f7ff;padding:0 0 16px;min-width:0;border-radius:18px;background:#10213a;border-width:3px;opacity:1';
   b.setAttribute('aria-label',key==='together'?'At the same time':'One at a time');b.setAttribute('aria-pressed','false');
   const canvas=el(b,'canvas');canvas.width=720;canvas.height=400;canvas.style.cssText='width:100%;max-width:none;height:auto;aspect-ratio:9/5';
   const c=canvas.getContext('2d');c.scale(2,2);items.push({key,b,c});
   const label=el(b,'span','',key==='together'?'At the same time':'One at a time');
   label.style.cssText='display:block;font-size:clamp(14px,3.6vw,23px);line-height:1.35';
  }
  const controls=el(panel,'div','fi-controls'),again=btn(controls,'Replay',()=>{data.timingReplays=(data.timingReplays||0)+1;play()}),confirm=btn(controls,'Confirm',()=>{
   if(timingPreview){finish();return}
   data.answerLog.push({attempt:attempt+1,type:'hand_timing',response:selected,order,correctResponse:'together',correct:selected==='together',selectionHistory:changes,responseTimeMs:elapsed(start)});
   gemCheck();
  },'fi-primary');
  confirm.disabled=true;
  const start=now();
  function play(){
   say('timing');const origin=now();again.hidden=true;
   items.forEach(o=>o.b.disabled=true);confirm.disabled=true;
   function tick(){
    const t=elapsed(origin),phase=t%2500;
    for(const {key,c} of items){
     c.clearRect(0,0,360,252);
     for(const [i,h] of ['Left','Right'].entries()){
      const x=94+172*i,delay=key==='together'?650:150+1040*i;
      const a=Math.max(0,Math.min(1,(phase-delay)/900));
      const glow=Math.min(1,Math.sin(Math.PI*a)*2.4);
      c.save();c.shadowColor=gold;c.shadowBlur=32*glow;
      palm(c,x,100,116+glow*12,h,t>=5000?.9:.33+.67*glow);c.restore();
     }
    }
    if(t<5000)raf=requestAnimationFrame(tick);
    else{again.hidden=false;items.forEach(o=>o.b.disabled=false);confirm.disabled=!selected}
   }tick();
  }play();
 }
 if(timingPreview)timingCheck();else lesson();
 return {dispose,summary:()=>({...data,elapsedMs:elapsed(started)})};
}
export function build(base,mapping,practiceEngine){
 const id=base.id.replace(/-v8$/,'-v9'),protocolVersion=mapping+'_partial320_diagonal_v9';
 const experiment={...base,id,
  qualityControl:{...base.qualityControl,evaluateTrial(ctx){
   if(ctx.trial.instructionStage==='composition'&&
     !(ctx.summary?.passed===true && ctx.summary.quizRounds?.at(-1)?.score===2)){
    return {action:'terminate',status:'instruction_check_incomplete',failureReason:'incomplete_lesson',reasons:['incomplete_lesson']};
   }
   return base.qualityControl.evaluateTrial(ctx);
  }},
  onTrialStart(t,ctx){
   if(t.kind!=='partial_lesson'){
    // Use the pre-narration engine for practice, even with cached V6-V8 modules.
    if(t.kind==='v25_axis_practice' && practiceEngine){
      const state=practiceEngine.onTrialStart(t,ctx);
      say('practice'+t.hand);
      return state;
    }
    return base.onTrialStart(t,ctx);
   }
   const badge=document.getElementById('v22-study-percent');if(badge)badge.style.display='none';
   const state={finished:false};state.ui=mount9(t.instructionStage,mapping,()=>state.finished=true);return state;
  },
  onFrame(args){
   const before=args.state.reaches?.length||0,result=base.onFrame(args);
   if(args.trial.v14Study)for(const r of args.state.reaches.slice(before))r.protocolVersion=protocolVersion;
   return args.trial.kind==='partial_lesson'?{...result,protocolVersion}:result;
  },
  onTrialEnd(args){
   silence();const s=base.onTrialEnd(args);
   if(args.trial.v14Study)s.formalProtocol=protocolVersion;
   return {...s,protocolVersion};
  }
 };
 return {experiment,makeTrials:base.trials};
}

// Isolated Full-style probe. Share question generation and scoring keys,
// but do not add corrective trials or an intermediate completion screen.
import {makeFinalQuestions,outwardProgress} from '../assets/v25-full-instruction/instruction.js?v=15';
import narration from '../assets/v25-full-instruction/narration.js?v=15';
const ASSET=new URL('../assets/v25-full-instruction/',import.meta.url);
const drawOpenSourcePalm=palm,drawGem=gem,drawTreasureCompassCursor=cursor;
const GOLD='#f4d38a', MUTED='#7287a4';
const DIRECTIONS=['up','down','left','right'];
const HANDS=['Left','Right'];
const DIR={up:{x:0,y:-1,s:'↑'},down:{x:0,y:1,s:'↓'},left:{x:-1,y:0,s:'←'},right:{x:1,y:0,s:'→'}};
const AX={vertical:{x:0,y:1,s:'↕'},horizontal:{x:1,y:0,s:'↔'}};
const SIZE=300, CENTER=150, SPAN=96;
// Render vector-style diagrams at a high backing resolution, not as scaled screenshots.
const RESOLUTION=Math.min(4,Math.max(3,globalThis.devicePixelRatio||1));
 const time=()=>performance.now();
const ms=v=>Math.round(v);
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls) node.className=cls;if(text!==undefined)node.textContent=text;return node};
const button=(text,fn,cls='')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b};
const setPressed=(b,on)=>b.setAttribute('aria-pressed',String(on));
const axisOf=d=>['up','down'].includes(d)?'vertical':'horizontal';
const vec=(d,m=1)=>({x:DIR[d].x*m,y:DIR[d].y*m});
function ensureStyle(){
  if(document.querySelector('link[data-fi-v25-style]'))return;
  const l=el('link'); l.rel='stylesheet';l.href=new URL('instruction.css?v=15',ASSET).href;l.dataset.fiV25Style='1';document.head.append(l);
}
function cnv(cls=''){
  const c=el('canvas',cls);c.width=Math.round(SIZE*RESOLUTION);c.height=c.width;c.setAttribute('aria-hidden','true');return c;
}
function ctxFor(c){const ctx=c.getContext('2d');ctx.setTransform(c.width/SIZE,0,0,c.height/SIZE,0,0);ctx.clearRect(0,0,SIZE,SIZE);return ctx}
function dot(ctx,x,y,r=7){ctx.save();ctx.strokeStyle='#7187a4';ctx.lineWidth=1.6;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();ctx.restore()}
function arrow(ctx,x1,y1,x2,y2,color=GOLD,heads=1){
  const angle=Math.atan2(y2-y1,x2-x1),hs=13;
  ctx.save();ctx.strokeStyle=color;ctx.lineWidth=4.2;ctx.lineCap='round';ctx.lineJoin='round';
  ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
  function head(x,y,a){ctx.beginPath();ctx.moveTo(x-hs*Math.cos(a-.5),y-hs*Math.sin(a-.5));ctx.lineTo(x,y);ctx.lineTo(x-hs*Math.cos(a+.5),y-hs*Math.sin(a+.5));ctx.stroke()}
  if(heads>=1)head(x2,y2,angle); if(heads===2)head(x1,y1,angle+Math.PI);ctx.restore();
}
function drawHand(c,hand,{axis=null,direction=null,offset=0,axisOffset=0,active=true,showHome=true,size=122}={}){
  const ctx=ctxFor(c), opacity=active?1:.34;
  const movement=direction?DIR[direction]:axis?AX[axis]:{x:0,y:0};
  const distance=direction?offset:axisOffset,dx=movement.x*distance,dy=movement.y*distance;
  ctx.globalAlpha=opacity;
  if(showHome){ctx.save();ctx.setLineDash([5,5]);dot(ctx,CENTER,CENTER,25);ctx.restore()}
  if(axis){
    const v=AX[axis];
    // Deliberately spatially separated from the palm and well inside canvas margins.
    const x=CENTER+(axis==='vertical'?78:0),y=CENTER+(axis==='horizontal'?78:0);
    arrow(ctx,x-v.x*SPAN,y-v.y*SPAN,x+v.x*SPAN,y+v.y*SPAN,GOLD,2);
  }
  if(direction){
    const v=DIR[direction],x=CENTER+(v.y!==0?78:0),y=CENTER+(v.x!==0?78:0);
    arrow(ctx,x,y,x+v.x*SPAN,y+v.y*SPAN,GOLD,1);
  }
  drawOpenSourcePalm(ctx,CENTER+dx,CENTER+dy,size,hand,opacity);
  ctx.globalAlpha=1;
}
function drawTask(c,{axis=null,target=null,offset=0,forward=false,emphasis=false}={}){
  const ctx=ctxFor(c);
  const targets=forward?DIRECTIONS:target?[target]:[];
  for(const d of targets){const v=DIR[d];drawGem(ctx,CENTER+v.x*SPAN,CENTER+v.y*SPAN,18,4,0)}
  if(axis){const v=AX[axis];arrow(ctx,CENTER-v.x*SPAN,CENTER-v.y*SPAN,CENTER+v.x*SPAN,CENTER+v.y*SPAN,GOLD,2)}
  const d=target?DIR[target]:{x:0,y:0};
  const x=CENTER+d.x*offset,y=CENTER+d.y*offset;
  if(emphasis){
    ctx.save();ctx.translate(x,y);ctx.scale(1.45,1.45);drawTreasureCompassCursor(ctx,0,0);ctx.restore();
  }else drawTreasureCompassCursor(ctx,x,y);
}
function panelTitle(card,label){card.append(el('div','fi-card-title',label))}
function handCard(hand,cls='fi-hand-demo'){
  const box=el('div','fi-card');panelTitle(box,hand.toUpperCase()+' HAND');
  const c=cnv(cls);box.append(c);return {box,c}
}
function taskCard(){
  const box=el('div','fi-card fi-task');
  const map=el('div','fi-task-map');const c=cnv();map.append(c);box.append(map);return{box,c,map}
}
function scene(handsOnly=false,stacked=false){
  const grid=el('div','fi-scene'+(handsOnly?' fi-hands-only':'')+(stacked?' fi-stacked':''));
  return grid;
}
function centerHand(hand){
  const c=cnv('fi-center-hand'); drawHand(c,hand,{size:230,showHome:false});return c;
}
function movementError(q,response){
  if(q.type==='inverse'){
    const [h,d]=String(response).split(':'),[ch,cd]=q.correct.split(':');
    if(h!==ch)return 'wrong_hand';if(axisOf(d)!==axisOf(cd))return 'wrong_axis';if(d!==cd)return 'wrong_direction';
  }
  if(q.type==='axis'){
    const [h,a]=String(response).split(':'),[ch,ca]=q.correct.split(':');
    if(h!==ch)return 'wrong_hand';if(a!==ca)return 'wrong_axis';
  }
  return response===q.correct?'correct':'incorrect';
}
function questionRecord(q,response,t0,changes=[]){
  return {type:q.type,target:q.target??null,movement:q.movement??null,axis:q.axis??null,hand:q.hand??null,
    response,correctResponse:q.correct,correct:response===q.correct,errorType:movementError(q,response),
    responseTimeMs:ms(time()-t0),selectionHistory:changes.map(x=>({...x}))};
}
export function cardinal(mappingId,onFinish){
  const stage='cardinal-probe';
  ensureStyle();
  const existing=document.getElementById('fi-v25-overlay');existing?.remove();
  const overlay=el('div');overlay.id='fi-v25-overlay';overlay.setAttribute('role','main');
  const panel=el('section','fi-panel');overlay.append(panel);document.body.append(overlay);
  const data={stage,mapping:mappingId,startedAt:new Date().toISOString(),lessonViews:[],quizRounds:[],answerLog:[],passed:false,completed:false,failureReason:null};
  const started=time();
  let raf=0, audio=null, closed=false, cleanupAudio=null;
  const stop=()=>{cancelAnimationFrame(raf);raf=0;if(cleanupAudio)cleanupAudio();cleanupAudio=null; if(audio){audio.pause();audio.removeAttribute('src');audio.load();audio.remove();audio=null}};
  const dispose=()=>{if(closed)return;silence();closed=true;stop();overlay.remove()};
  const finish=(passed=true,failureReason=null)=>{if(closed)return;data.completed=true;data.passed=passed;data.failureReason=failureReason;data.elapsedMs=ms(time()-started);dispose();onFinish(data)};
  function reset(){stop();panel.replaceChildren();panel.classList.toggle('fi-visual-lesson',false)}
  function title(s){panel.append(el('h1','',s))}
  function primary(label,handler,disabled=false){const row=el('div','fi-controls');const b=button(label,handler,'fi-primary');b.disabled=disabled;row.append(b);panel.append(row);return b}
  function playPrompt(key){
    const prompt=narration.prompts?.[key];if(!prompt)return;
    const clip=new Audio(new URL(prompt.file,ASSET).href);audio=clip;clip.preload='auto';clip.volume=.85;
 clip.hidden=true;
    clip.setAttribute('playsinline','');overlay.append(clip);
    clip.addEventListener('ended',()=>{if(audio===clip)audio=null;clip.remove()},{once:true});
    try{Promise.resolve(clip.play()).catch(()=>{})}catch{}
  }
  function logAnswer(type,answer){data.answerLog.push({roundType:type,round:data.quizRounds.length+1,...answer});return answer}
  function markRound(type,answers){
    const score=answers.filter(a=>a.correct).length;
    const round={type,round:data.quizRounds.length+1,answers,score,total:answers.length,passed:score===answers.length,submittedAt:new Date().toISOString()};
    data.quizRounds.push(round);
    return round;
  }
  function inverseChoice(q,onAnswer,index,total){
    reset();title('Click the correct hand movement to move the cursor to the gem.');
    const g=scene(false,true),t0=time(),changes=[];let selected=null;const all=[];
    const task=taskCard();task.map.setAttribute('role','img');task.map.setAttribute('aria-label','Gem at '+q.target+' target');drawTask(task.c,{target:q.target});g.append(task.box);
    for(const hand of HANDS){
      const box=el('div','fi-card');panelTitle(box,hand.toUpperCase()+' HAND');
      const grid=el('div','fi-choice-grid');
      for(const d of [null,'up',null,'left','center','right',null,'down',null]){
        if(d===null){grid.append(el('span'));continue}
        if(d==='center'){grid.append(centerHand(hand));continue}
        const key=hand+':'+d,b=button(DIR[d].s,()=>{selected=key;changes.push({value:key,rtMs:ms(time()-t0)});all.forEach(o=>setPressed(o.b,o.key===key));confirm.disabled=false});
        b.setAttribute('aria-label',hand+' hand '+d);setPressed(b,false);all.push({b,key});grid.append(b);
      }box.append(grid);g.append(box)
    }
    panel.append(g);playPrompt('inverse');
    const confirm=primary('Confirm',()=>onAnswer(questionRecord(q,selected,t0,changes)),true);
  }
  function forwardChoice(q,onAnswer,index,total){
    reset();title('Click one gem to show where the cursor will move.');
    const [moving,d]=q.movement.split(':'),l=handCard('Left'),r=handCard('Right'),task=taskCard(),g=scene(false,true),changes=[];
    g.setAttribute('aria-label',moving+' hand moving '+d);task.map.setAttribute('role','group');task.map.setAttribute('aria-label','Select one gem to show where the cursor will move');g.append(task.box,l.box,r.box);panel.append(g);drawTask(task.c,{forward:true});
    const t0=time();let selected=null;const all=[];
    for(const target of DIRECTIONS){
      const b=button('',()=>{selected=target;changes.push({value:target,rtMs:ms(time()-t0)});all.forEach(o=>setPressed(o.b,o.key===target));confirm.disabled=false},'fi-target-choice');
      b.style.left=(100*(CENTER+DIR[target].x*SPAN)/SIZE)+'%';b.style.top=(100*(CENTER+DIR[target].y*SPAN)/SIZE)+'%';
      b.setAttribute('aria-label',target+' gem');setPressed(b,false);all.push({b,key:target});task.map.append(b)
    }
    const animate=()=>{const duration=2.4,elapsed=Math.min(duration,(time()-t0)/1000),p=outwardProgress(elapsed,duration);
      drawHand(l.c,'Left',moving==='Left'?{direction:d,offset:SPAN*.72*p}:{active:false});
      drawHand(r.c,'Right',moving==='Right'?{direction:d,offset:SPAN*.72*p}:{active:false});
      if(elapsed<duration)raf=requestAnimationFrame(animate)};
    animate();playPrompt('forward');
    const confirm=primary('Confirm',()=>onAnswer(questionRecord(q,selected,t0,changes)),true);
  }
  function postCheck(){
    const qs=makeFinalQuestions(mappingId),answers=[];
    function ask(){const index=answers.length;if(index===qs.length){
      const round=markRound('post',answers);data.postScore=round.score;data.postTotal=round.total;
      finish(null);return;
    }
      const q=qs[index],reply=a=>{answers.push(logAnswer('post',a));ask()};
      if(q.type==='inverse')inverseChoice(q,reply,index,qs.length);else forwardChoice(q,reply,index,qs.length)
    }
    ask();
  }
  title('Think back to how you used each hand to control the cursor.');
  panel.firstChild.style.cssText='max-width:800px;align-self:center;text-wrap:balance';
  say('card');primary('Begin',()=>{silence();postCheck()});
  return {data,dispose,summary:()=>({...data,replayCount:0,playbackCount:0,elapsedMs:ms(time()-started),endedAt:new Date().toISOString()})};
}
