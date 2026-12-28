import {drawOpenSourcePalm as palm,drawGem as gem,drawTreasureCompassCursor as cursor} from '../assets/v25-full-instruction/task-art.js?v=6';
const gold='#f4d38a',blue='#94d7f6';
const dirs={upRight:[1,-1],downRight:[1,1],downLeft:[-1,1],upLeft:[-1,-1]};
const labels=['Upper right','Lower right','Lower left','Upper left'];
function arrow(c,x,y,dx,dy,color){
 c.save();c.translate(x,y);c.rotate(Math.atan2(dy,dx));
 const r=Math.hypot(dx,dy);c.lineWidth=5;c.lineCap='round';c.strokeStyle=c.fillStyle=color;
 c.beginPath();c.moveTo(18,0);c.lineTo(r-10,0);c.stroke();
 c.beginPath();c.moveTo(r,0);c.lineTo(r-16,-9);c.lineTo(r-16,9);c.closePath();c.fill();c.restore();
}
function hands(c,pulse){
 c.clearRect(0,0,420,210);
 for(const [x,h] of [[108,'Left'],[312,'Right']]){
  c.save();c.shadowColor=blue;c.shadowBlur=30*pulse;palm(c,x,86,102+pulse*10,h);c.restore();
  c.textAlign='center';c.fillStyle='#f5f7ff';c.font='700 20px system-ui';c.fillText(h.toUpperCase()+' HAND',x,179);
 }
}
function diagram(c,t=null){
 const check=t===null;
 c.clearRect(0,0,420,420);c.lineWidth=2;c.strokeStyle='#435671';
 c.beginPath();c.arc(210,210,134*Math.SQRT2,0,2*Math.PI);c.stroke();
 Object.values(dirs).forEach(([x,y],i)=>{
  if(check||i===0)gem(c,210+x*134,210+y*134,25,i,0);
 });
 if(check){
  arrow(c,210,210,-97,0,blue);arrow(c,210,210,0,97,blue);cursor(c,210,210);return;
 }
 if(t>=450)arrow(c,210,210,0,-134,blue);
 if(t>=1600)arrow(c,210,210,134,0,blue);
 if(t>=3000){
  c.save();c.setLineDash([5,7]);c.strokeStyle='#7094b0';c.beginPath();
  c.moveTo(210,76);c.lineTo(344,76);c.lineTo(344,210);c.stroke();c.restore();
  arrow(c,210,210,114,-114,gold);
 }
 let p=Math.max(0,Math.min(1,(t-3100)/1350));p=p*p*(3-2*p);
 cursor(c,210+134*p,210-134*p);
}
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
 function lesson(replay=false){
  reset('Use the same hand movements you learned.');
  const {c}=art(true);caption('Move both hands at the same time.');
  primary('Continue',example);
  const start=now();data.lessonViews.push({attempt:attempt+1,replay,startMs:elapsed(started)});
  function tick(){
   const t=elapsed(start);hands(c,Math.sin(Math.PI*Math.min(1,t/1650)));
   if(t<1650)raf=requestAnimationFrame(tick);
  }tick();
 }
 function example(){
  reset('The arrows show cursor directions only.');
  const {c}=art(),hint=caption('Recall how you moved the cursor up.');
  const row=el(panel,'div','fi-controls'),again=btn(row,'Replay',()=>{data.replayCount++;lesson(true)}),next=btn(row,'Continue',ruleCheck,'fi-primary');
  next.disabled=true;again.hidden=true;
  const start=now();data.lessonViews.at(-1).exampleMs=elapsed(started);
  function tick(){
   const t=elapsed(start);
   if(t>=3000)hint.textContent='Use those two learned movements together.';
   else if(t>=1600)hint.textContent='Recall how you moved the cursor right.';
   diagram(c,t);
   if(t<4750)raf=requestAnimationFrame(tick);else{again.hidden=false;next.disabled=false}
  }tick();
 }
 function ruleCheck(){
  reset('How will you move your hands?');hands(art(true).c,0);caption('Choose one option in each row.');
  const selected={},changes=[],order={},start=now();
  for(const [key,options] of [['rules',[['same','Same rules'],['new','New rules']]],['timing',[['together','Together'],['separate','One at a time']]]]){
   const row=el(panel,'div');row.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:10px;width:min(100%,480px);align-self:center';
   if(Math.random()<.5)options.reverse();order[key]=options.map(x=>x[0]);
   const buttons=[];
   for(const [value,label] of options){
    const b=btn(row,label,()=>{
     selected[key]=value;changes.push({key,value,rtMs:elapsed(start)});
     buttons.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
     confirm.disabled=!(selected.rules&&selected.timing);
    });b.style.cssText='min-height:56px;padding:8px';b.setAttribute('aria-pressed','false');buttons.push(b);
   }
  }
  const confirm=primary('Confirm',()=>{
   const reuse=selected.rules==='same',simultaneous=selected.timing==='together';
   data.answerLog.push({attempt:attempt+1,type:'reuse_and_timing',response:selected,correctResponse:{rules:'same',timing:'together'},reuse,simultaneous,correct:reuse&&simultaneous,order,selectionHistory:changes,responseTimeMs:elapsed(start)});
   gemCheck();
  });confirm.disabled=true;
 }
 function gemCheck(){
  reset('Click the gem the cursor will reach.');
  const {box,c}=art();diagram(c);
  caption('Follow both cursor arrows at once.');
  const start=now(),changes=[],buttons=[];let selected;
  Object.entries(dirs).forEach(([key,[x,y]],i)=>{
   const b=btn(box,'',()=>{
    selected=key;changes.push({value:key,rtMs:elapsed(start)});
    buttons.forEach(n=>n.setAttribute('aria-pressed',String(n===b)));confirm.disabled=false;
   },'fi-target-choice');
   b.style.left=(50+134*x/4.2)+'%';b.style.top=(50+134*y/4.2)+'%';
   b.setAttribute('aria-label',labels[i]+' gem');b.setAttribute('aria-pressed','false');buttons.push(b);
  });
  const confirm=primary('Confirm',()=>{
   data.answerLog.push({attempt:++attempt,type:'cursor_sum',response:selected,correctResponse:'downLeft',correct:selected==='downLeft',selectionHistory:changes,responseTimeMs:elapsed(start)});
   const score=data.answerLog.slice(-2).filter(x=>x.correct).length;
   data.quizRounds.push({attempt,score,total:2,passed:score===2});
   if(score<2&&attempt<3){reset('Let’s review again.');primary('Review',()=>lesson());return}
   data.passed=score===2;data.comprehensionFailed=!data.passed;
   reset('Ready for the diagonal gems?');caption('Keep aiming for the gem, even when the cursor disappears.');primary('Start',finish);
  });confirm.disabled=true;
 }
 lesson();
 return {dispose,summary:()=>({...data,elapsedMs:elapsed(started)})};
}
export function build(base,mapping){
 const id=base.id.replace(/-v2$/,'-v3'),protocolVersion=mapping+'_partial320_diagonal_v3';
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
