import {drawOpenSourcePalm as palm,drawGem as gem,drawTreasureCompassCursor as cursor} from '../assets/v25-full-instruction/task-art.js?v=6';
const gold='#f4d38a',blue='#94d7f6';
export function composition(mapping,done){
 if(!document.querySelector('link[data-fi-v25-style]')){
  const css=document.createElement('link');css.dataset.fiV25Style='1';css.rel='stylesheet';
  css.href=new URL('../assets/v25-full-instruction/instruction.css?v=15',import.meta.url).href;document.head.append(css);
 }
 const now=()=>performance.now(),started=now(),elapsed=t=>Math.round(now()-t);
 const data={stage:'composition',mapping,completed:false,passed:null,replayCount:0,answerLog:[],quizRounds:[],lessonViews:[]};
 let raf=0,attempt=0;
 function el(p,tag,cls='',text=''){const n=document.createElement(tag);n.className=cls;n.textContent=text;p.append(n);return n}
 const root=el(document.body,'main');root.id='fi-v25-overlay';
 const panel=el(root,'section','fi-panel');
 function reset(title){cancelAnimationFrame(raf);panel.replaceChildren();el(panel,'h1','',title)}
 function btn(p,label,click,cls=''){const b=el(p,'button',cls,label);b.type='button';b.onclick=click;return b}
 function primary(label,fn){return btn(el(panel,'div','fi-controls'),label,fn,'fi-primary')}
 function art(hand=false){
  const box=el(panel,'div','fi-card');box.style.cssText='align-self:center;position:relative;padding:0;width:min(100%, '+(hand?'52vh,480px':'54vh,460px')+')';
  const canvas=el(box,'canvas');canvas.width=840;canvas.height=hand?420:840;
  canvas.style.cssText='width:100%;height:auto;max-width:none;aspect-ratio:'+(hand?'2/1':'1/1');
  const c=canvas.getContext('2d');c.scale(2,2);return {box,c};
 }
 function caption(text){const p=el(panel,'p','fi-question',text);p.style.color=gold;return p}
 function dispose(){cancelAnimationFrame(raf);root.remove()}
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
  const row=el(panel,'div','fi-controls'),again=btn(row,'Replay',()=>{data.replayCount++;lesson(true)}),next=btn(row,'Continue',gemCheck,'fi-primary');
  next.disabled=true;again.hidden=true;
  const start=now();data.lessonViews.push({attempt:attempt+1,replay,startMs:elapsed(started)});
  function tick(){
   const t=elapsed(start);
   if(t<2850)board(c,['up']);
   else if(t<5550){hint.textContent='Now recall the movement for this gem.';board(c,['right'])}
   else{
    title.textContent='Use those same two movements together.';
    hint.textContent='Move both hands at the same time.';
    const u=Math.max(0,Math.min(1,(t-7400)/1450));
    board(c,['right','up'],t>=6450?1:0,u*u*(3-2*u));
   }
   if(t<9200)raf=requestAnimationFrame(tick);else{again.hidden=false;next.disabled=false}
  }tick();
 }
 function gemCheck(){
  reset('Which two movements would you combine?');
  const {box,c}=art();board(c,[],-1,0,true);
  caption('Select two gems to reach the gold gem.');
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
   data.answerLog.push({attempt:attempt+1,type:'cardinal_pair',target:'downLeft',response:[...selected],correctResponse:['left','down'],correct:selected.has('left')&&selected.has('down'),selectionHistory:changes,responseTimeMs:elapsed(start)});
   timingCheck();
  });confirm.disabled=true;
 }
 function timingCheck(){
  reset('When should you move each hand?');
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
   b.style.cssText='padding:0;min-width:0;border-radius:18px;background:#10213a;border-width:3px;opacity:1';
   b.setAttribute('aria-label',key==='together'?'Both hands together':'One hand at a time');b.setAttribute('aria-pressed','false');
   const canvas=el(b,'canvas');canvas.width=720;canvas.height=504;canvas.style.cssText='width:100%;max-width:none;height:auto;aspect-ratio:10/7';
   const c=canvas.getContext('2d');c.scale(2,2);items.push({key,b,c});
  }
  const controls=el(panel,'div','fi-controls'),again=btn(controls,'Replay',()=>{data.timingReplays=(data.timingReplays||0)+1;play()}),confirm=btn(controls,'Confirm',()=>{
   data.answerLog.push({attempt:++attempt,type:'hand_timing',response:selected,order,correctResponse:'together',correct:selected==='together',selectionHistory:changes,responseTimeMs:elapsed(start)});
   const score=data.answerLog.slice(-2).filter(x=>x.correct).length;
   data.quizRounds.push({attempt,score,total:2,passed:score===2});
   if(score<2&&attempt<3){reset('Let’s review again.');primary('Review',()=>lesson());return}
   data.passed=score===2;data.comprehensionFailed=!data.passed;
   reset('Ready for the diagonal gems?');caption('Keep aiming for the gem, even when the cursor disappears.');primary('Start',finish);
  },'fi-primary');
  confirm.disabled=true;
  const start=now();
  function play(){
   const origin=now();again.hidden=true;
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
      palm(c,x,110,116+glow*12,h,.33+.67*glow);c.restore();
      const y=209;
      c.lineCap='round';c.lineWidth=10;c.beginPath();c.moveTo(x-60,y);c.lineTo(x+60,y);c.strokeStyle='#354967';c.stroke();
      c.beginPath();c.moveTo(x-60+delay*.048,y);c.lineTo(x-60+(delay+900)*.048,y);c.strokeStyle=gold;c.stroke();
     }
    }
    if(t<5000)raf=requestAnimationFrame(tick);
    else{again.hidden=false;items.forEach(o=>o.b.disabled=false);confirm.disabled=!selected}
   }tick();
  }play();
 }
 lesson();
 return {dispose,summary:()=>({...data,elapsedMs:elapsed(started)})};
}
export function build(base,mapping){
 const id=base.id.replace(/-v3$/,'-v4'),protocolVersion=mapping+'_partial320_diagonal_v4';
 const experiment={...base,id,
  onTrialStart(t,ctx){
   if(t.instructionStage!=='composition')return base.onTrialStart(t,ctx);
   const badge=document.getElementById('v22-study-percent');if(badge)badge.style.display='none';
   const state={finished:false};state.ui=composition(mapping,()=>state.finished=true);return state;
  },
  onFrame(args){
   const before=args.state.reaches?.length||0,result=base.onFrame(args);
   if(args.trial.v14Study)for(const r of args.state.reaches.slice(before))r.protocolVersion=protocolVersion;
   return args.trial.kind==='partial_lesson'?{...result,protocolVersion}:result;
  },
  onTrialEnd(args){
   const s=base.onTrialEnd(args);
   if(args.trial.v14Study)s.formalProtocol=protocolVersion;
   return {...s,protocolVersion};
  }
 };
 return {experiment,makeTrials:base.trials};
}
