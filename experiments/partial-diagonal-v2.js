import {mountPartial} from './partial-diagonal-v1.js';
import {RULE_SETS} from '../assets/v25-full-instruction/instruction.js?v=15';
import {drawOpenSourcePalm as palm, drawGem as gem, drawTreasureCompassCursor as cursor} from '../assets/v25-full-instruction/task-art.js?v=6';

const dirs={upRight:[1,-1],downRight:[1,1],downLeft:[-1,1],upLeft:[-1,-1]};
const arrows={up:'↑',down:'↓',left:'←',right:'→'};
function shuffle(a){
 for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
 return a;
}
export function solution(mapping,target){
 const [x,y]=dirs[target],rules=RULE_SETS[mapping];
 const action=d=>Object.keys(rules).find(k=>rules[k]===d).split(':')[1];
 return {Left:action(x>0?'right':'left'),Right:action(y>0?'down':'up')};
}
const gold='#f4d38a',blue='#94d7f6';
function vector(c,x,y,u,v,color,dashed=false){
 c.save();c.translate(x,y);c.rotate(Math.atan2(v,u));const r=Math.hypot(u,v);
 c.strokeStyle=c.fillStyle=color;c.lineWidth=4;c.lineCap='round';
 if(dashed)c.setLineDash([7,8]);
 c.beginPath();c.moveTo(0,0);c.lineTo(r-10,0);c.stroke();
 c.beginPath();c.moveTo(r,0);c.lineTo(r-14,8);c.lineTo(r-14,-8);c.closePath();c.fill();c.restore();
}
function board(c,target,progress=null){
 const [sx,sy]=dirs[target],x=210,y=148,u=sx*86,v=sy*86;
 c.clearRect(0,0,420,450);c.strokeStyle='#435671';c.lineWidth=2;
 c.beginPath();c.arc(x,y,Math.hypot(u,v),0,2*Math.PI);c.stroke();
 if(progress!==null){
  const t=progress;
  if(t>=1000)vector(c,x,y,u,0,blue);
  if(t>=1900)vector(c,x,y,0,v,blue);
  if(t>=2800){
   c.save();c.setLineDash([5,6]);c.strokeStyle='#6897b5';c.beginPath();c.moveTo(x+u,y);c.lineTo(x+u,y+v);c.lineTo(x,y+v);c.stroke();c.restore();
   vector(c,x,y,u,v,gold);
  }
  for(const [ix,h] of [[112,'Left'],[308,'Right']]){
   const pulse=Math.sin(Math.PI*Math.max(0,Math.min(1,(t-2900)/1250)));
   c.save();c.shadowColor=blue;c.shadowBlur=28*pulse;
   palm(c,ix,354,87+11*pulse,h,.8+.2*pulse);c.restore();
   c.fillStyle='#f5f7ff';c.font='700 20px system-ui';c.textAlign='center';c.fillText(h.toUpperCase()+' HAND',ix,433);
  }
 }
 gem(c,x+u,y+v,23,Object.keys(dirs).indexOf(target),0);
 const p=progress===null?0:Math.min(1,Math.max(0,(progress-2900)/1250));
 cursor(c,x+u*p,y+v*p);
}
export function mount(stage,mapping,done){
 if(stage==='cardinal-probe'){
  const ui=mountPartial('post-check',mapping,done);
  document.querySelector('#fi-v25-overlay h1').textContent='Which movements did you learn?';
  return ui;
 }
 if(!['composition','diagonal-probe'].includes(stage))return mountPartial(stage,mapping,done);
 if(!document.querySelector('link[data-fi-v25-style]')){
  const s=document.createElement('link');s.dataset.fiV25Style='1';s.rel='stylesheet';
  s.href=new URL('../assets/v25-full-instruction/instruction.css?v=15',import.meta.url).href;document.head.append(s);
 }
 const root=document.createElement('main');root.id='fi-v25-overlay';document.body.append(root);
 const now=()=>performance.now(),started=now(),elapsed=t=>Math.round(now()-t);
 const data={stage,mapping,completed:false,passed:null,replayCount:0,answerLog:[],quizRounds:[],lessonViews:[]};
 let raf=0,attempt=0;
 function el(parent,tag,cls='',text=''){const n=document.createElement(tag);n.className=cls;n.textContent=text;parent.append(n);return n}
 const style=el(root,'style','','@media(max-width:680px){#fi-v25-overlay .dp-options{grid-template-columns:1fr 1fr!important}#fi-v25-overlay .dp-options button{min-height:80px!important;padding:6px!important}}');const panel=el(root,'section','fi-panel');
 function reset(title){cancelAnimationFrame(raf);panel.replaceChildren();el(panel,'h1','',title)}
 function btn(parent,label,click,cls=''){const b=el(parent,'button',cls,label);b.type='button';b.onclick=click;return b}
 function controls(label,fn){return btn(el(panel,'div','fi-controls'),label,fn,'fi-primary')}
 function card(parent=panel){return el(parent,'div','fi-card')}
 function art(parent,w,h,size){
  const canvas=el(parent,'canvas');canvas.width=w*2;canvas.height=h*2;
  canvas.style.cssText='max-width:'+size+';aspect-ratio:'+w+'/'+h+';width:100%;height:auto';
  const c=canvas.getContext('2d');c.scale(2,2);return c;
 }
 function targetArt(target){
  const box=card();box.style.cssText='align-self:center;padding:0;width:min(100%,52vh,430px)';
  board(art(box,420,295,'100%'),target);
 }
 function dispose(){cancelAnimationFrame(raf);root.remove()}
 function finish(){data.completed=true;dispose();done()}
 function lesson(replay=false){
  reset('Keep using the same rules.');
  const h=panel.firstChild,box=card();box.style.cssText='align-self:center;width:min(100%,49vh,420px);padding:0';
  const c=art(box,420,450,'100%'),caption=el(panel,'p','fi-question','Each hand still controls the same cursor axis.');
  caption.style.color=gold;
  const row=el(panel,'div','fi-controls'),again=btn(row,'Replay',()=>{data.replayCount++;lesson(true)}),next=btn(row,'Continue',()=>ask(0),'fi-primary');
  next.disabled=true;again.hidden=true;
  const t0=now();data.lessonViews.push({attempt:attempt+1,replay,startMs:elapsed(started)});
  function tick(){
   const t=elapsed(t0);
   if(t>=2500){h.textContent='Move both hands at the same time.';caption.textContent='Combine the two movements to reach the diagonal gem.'}
   board(c,'upRight',t);
   if(t<4600)raf=requestAnimationFrame(tick);else{again.hidden=false;next.disabled=false}
  }tick();
 }
 function choose(options,type,key,reply){
  const row=el(panel,'div');row.style.cssText='display:grid;align-self:center;width:min(100%,'+(options.length===2?620:920)+'px);gap:12px;grid-template-columns:repeat('+options.length+',minmax(0,1fr))';
  row.className='dp-options';const t0=now(),history=[],buttons=[];let selected;
  for(const [value,label,symbol] of options){
   const b=btn(row,'',()=>{selected=value;history.push({value,rtMs:elapsed(t0)});buttons.forEach(n=>n.setAttribute('aria-pressed',String(n===b)));confirm.disabled=false});
   b.style.cssText='display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:18px 3px;min-height:130px';
   b.setAttribute('aria-pressed','false');b.setAttribute('aria-label',label);
   const icon=el(b,'span','',symbol);icon.style.cssText='font:600 clamp(24px,4vw,50px)/1.2 system-ui';
   el(b,'span','',label);buttons.push(b);
  }
  const confirm=controls('Confirm',()=>{
   const record={type,attempt:attempt+1,response:selected,correctResponse:key,correct:selected===key,responseTimeMs:elapsed(t0),selectionHistory:history,order:options.map(o=>o[0])};
   data.answerLog.push(record);reply();
  });confirm.disabled=true;
 }
 function ask(i){
  if(i===0){
   reset('Which rules will you use?');
   const b=card();b.style.cssText='align-self:center;width:min(92%,440px)';
   const c=art(b,420,140,'100%');palm(c,115,70,98,'Left');palm(c,305,70,98,'Right');
   choose(shuffle([['same','Same rules','='],['new','New rules','≠']]),'reuse','same',()=>ask(1));
  }else{
   reset('Which cursor movements reach this gem?');targetArt('downLeft');
   choose(shuffle([['both','Together','← + ↓'],['sequence','One at a time','← ⋯ ↓'],['left','Left only','←'],['down','Down only','↓']]),'combine','both',()=>{
    attempt++;const score=data.answerLog.slice(-2).filter(a=>a.correct).length;
    data.quizRounds.push({attempt,score,total:2,passed:score===2});
    if(score<2&&attempt<3){reset('Let’s review again.');controls('Review',()=>lesson());return}
    data.passed=score===2;data.comprehensionFailed=!data.passed;
    reset('Ready for the diagonal gems?');
    el(panel,'p','fi-question','Keep aiming for the gem, even when the cursor disappears.');
    controls('Start',finish);
   });
  }
 }
 function probe(){
  const seq=shuffle(Object.keys(dirs));let i=0;
  function query(){
   const target=seq[i],correct=solution(mapping,target),response={},history=[];
   reset('Choose one movement for each hand.');targetArt(target);
   const row=el(panel,'div','fi-scene fi-hands-only');row.style.maxWidth='690px';
   const t0=now();
   for(const hand of ['Left','Right']){
    const box=card(row);box.style.cssText='padding:7px;gap:4px';el(box,'p','fi-card-title',hand.toUpperCase()+' HAND');
    const g=el(box,'div','fi-choice-grid');g.style.width='min(100%,29vh,240px)';const buttons=[];
    for(const d of [null,'up',null,'left','center','right',null,'down',null]){
     if(!d){el(g,'span');continue}
     if(d==='center'){palm(art(g,80,80,'100%'),40,40,74,hand);continue}
     const b=btn(g,arrows[d],()=>{response[hand]=d;history.push({hand,value:d,rtMs:elapsed(t0)});buttons.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));confirm.disabled=!(response.Left&&response.Right)});
     b.setAttribute('aria-label',hand+' hand '+d);b.setAttribute('aria-pressed','false');buttons.push(b);
    }
   }
   const confirm=controls('Confirm',()=>{
    const leftCorrect=response.Left===correct.Left,rightCorrect=response.Right===correct.Right;
    data.answerLog.push({type:'diagonal_inverse',target,response,correctResponse:correct,leftCorrect,rightCorrect,correct:leftCorrect&&rightCorrect,responseTimeMs:elapsed(t0),selectionHistory:history});
    if(++i<4)query();else{data.score=data.answerLog.filter(a=>a.correct).length;data.total=4;finish()}
   });confirm.disabled=true;
  }query();
 }
 if(stage==='composition')lesson();else probe();
 return {dispose,summary:()=>({...data,elapsedMs:elapsed(started)})};
}

export function build(base,mapping){
 const id=base.id.replace(/-v1$/,'-v2'),protocolVersion=mapping+'_partial320_diagonal_v2';
 const kind='partial_lesson';
 function makeTrials(){
  const out=[];
  for(const t of base.trials()){
   const stage=instructionStage=>({...t,id:mapping+'_partial_'+instructionStage,instructionStage});
   if(t.instructionStage==='diagonal')out.push(stage('cardinal-probe'),stage('composition'));
   else if(t.instructionStage==='post-check')out.push(stage('diagonal-probe'));
   else out.push(t);
  }
  return out;
 }
 const experiment={...base,id,trials:makeTrials,
  onTrialStart(t,ctx){
   if(t.kind!==kind)return base.onTrialStart(t,ctx);
   const badge=document.getElementById('v22-study-percent');if(badge)badge.style.display='none';
   const state={finished:false};
   state.ui=mount(t.instructionStage,mapping,()=>state.finished=true);
   return state;
  },
  onFrame(args){
   const before=args.state.reaches?.length||0;
   const result=base.onFrame(args);
   if(args.trial.v14Study)for(const r of args.state.reaches.slice(before))r.protocolVersion=protocolVersion;
   return args.trial.kind===kind?{...result,protocolVersion}:result;
  },
  onTrialEnd(args){
   const s=base.onTrialEnd(args);
   if(args.trial.v14Study)Object.assign(s,{formalProtocol:protocolVersion,quizMode:'cardinal8_composition2_diagonal4'});
   if(args.trial.instructionStage==='cardinal-probe')s.stage='cardinal-probe';
   return {...s,protocolVersion};
  }
 };
 return {experiment,makeTrials};
}
