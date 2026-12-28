// Standalone Partial protocol. Reuse the validated hard motor engines without
// editing their existing schedules, the Full assets or any running study.
import {mountInstruction} from '../assets/v25-full-instruction/instruction.js?v=15';
import {drawOpenSourcePalm,drawGem,drawTreasureCompassCursor} from '../assets/v25-full-instruction/task-art.js?v=6';
const pairs={A:['upRight','downLeft'],B:['upLeft','downRight']};
const targets=[...pairs.A,...pairs.B];
function choosePair(){
  const params=new URLSearchParams(location.search);
  const forced=params.get('diagPair');
  if(forced==='A'||forced==='B')return forced;
  const pid=params.get('PROLIFIC_PID');
  if(!pid||pid.includes('{'))return Math.random()<.5?'A':'B';
  let n=0;
  for(const c of pid)n=(Math.imul(31,n)+c.charCodeAt(0))|0;
  return n&1?'B':'A';
}
export function schedule(pair){
  if(!Object.hasOwn(pairs,pair))throw Error('Invalid diagonal pair');
  const seq=[];
  for(let r=0;r<10;r++){
    const cycle=targets.slice();
    do{
      for(let k=3;k>0;k--){
        const j=Math.floor(Math.random()*(k+1));
        [cycle[j],cycle[k]]=[cycle[k],cycle[j]];
      }
    }while(seq.length&&cycle[0]===seq.at(-1));
    seq.push(...cycle);
  }
  return seq;
}
function page(stage,onFinish){
  const diagonal=stage==='diagonal';
  const root=document.createElement('main');root.id='fi-v25-overlay';
  const started=performance.now();
  root.innerHTML='<section class="fi-panel"><h1></h1><div class="fi-card" style="align-self:center;width:min(94%,540px);padding:0"><canvas width="1080" height="840" style="aspect-ratio:9/7;width:min(100%,59vh);max-width:510px"></canvas></div><div class="fi-ready-copy"><p class="fi-question"></p><p class="fi-question"></p></div><div class="fi-controls"><button class="fi-primary">Start</button></div></section>';
  document.body.append(root);
  root.querySelector('h1').textContent=diagonal?'Now aim for the diagonal gems':'Ready to collect the gems?';
  const [first,second]=root.querySelectorAll('p');
  first.style.color='var(--fi-gold)';
  first.textContent=diagonal?'Move both hands at the same time to move the cursor diagonally.':'Each hand controls one axis of the cursor.';
  second.textContent=diagonal?'Keep using the same rules, even when the cursor disappears.':'Discover how to reach each gem in one outward movement.';
  for(const el of [first,second]){el.style.maxWidth='810px';el.style.margin='0 auto'}
  const ctx=root.querySelector('canvas').getContext('2d');
  const controls=root.querySelector('.fi-controls'),start=controls.firstChild;
  let frame,origin=started,replayCount=0,completed=false;
  function paint(now){
    const t=Math.max(0,now-origin);
    const order=diagonal?[0,2,1,3]:[0,1,2,3];
    const step=diagonal?1250:760;
    const active=order[Math.min(3,Math.floor(t/step))];
    const u=Math.min(1,Math.max(0,(t%step-200)/650));
    const p=diagonal?(t>=4*step?1:u*u*(3-2*u)):0;
    ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,540,420);
    const y=diagonal?148:210,r=diagonal?113:148;
    ctx.strokeStyle='#394f6c';ctx.lineWidth=2;ctx.beginPath();ctx.arc(270,y,r,0,Math.PI*2);ctx.stroke();
    let dx,dy;
    for(let i=0;i<4;i++){
      const angle=i*Math.PI/2-(diagonal?Math.PI/4:Math.PI/2);
      const x=r*Math.cos(angle),v=r*Math.sin(angle);
      if(i===active){dx=x;dy=v}
      ctx.globalAlpha=i===active?1:.52;
      drawGem(ctx,270+x,y+v,i===active?23:18,i,t);
    }
    ctx.globalAlpha=1;
    if(diagonal){
      ctx.beginPath();ctx.moveTo(270,y);ctx.lineTo(270+p*dx,y+p*dy);
      ctx.strokeStyle='#f4d38a';ctx.lineWidth=3;ctx.stroke();
      // The palms pulse together. No sign or hand-to-cursor solution is shown.
      for(const [x,h] of [[156,'Left'],[384,'Right']]){
        const pulse=Math.sin(Math.PI*p);
        ctx.save();ctx.shadowColor='#a8ddff';ctx.shadowBlur=26*pulse;
        drawOpenSourcePalm(ctx,x,325,76+10*pulse,h,.76+.24*pulse);ctx.restore();
        ctx.fillStyle='#f5f7ff';ctx.font='750 21px system-ui';ctx.textAlign='center';
        ctx.fillText(h.toUpperCase()+' HAND',x,397);
      }
    }
    drawTreasureCompassCursor(ctx,270+p*dx,y+p*dy);
    if(t<4*step)frame=requestAnimationFrame(paint);
    else {start.disabled=false;if(replay)replay.hidden=false}
  }
  const replay=diagonal?document.createElement('button'):null;
  if(replay){
    replay.textContent='Replay';replay.hidden=true;controls.prepend(replay);
    replay.onclick=()=>{replayCount++;origin=performance.now();start.disabled=true;replay.hidden=true;paint(origin)};
  }
  start.disabled=diagonal;
  const dispose=()=>{cancelAnimationFrame(frame);root.remove()};
  start.onclick=()=>{completed=true;dispose();onFinish()};
  paint(origin);
  return {dispose,summary:()=>({completed,passed:completed,replayCount,elapsedMs:Math.round(performance.now()-started)})};
}
export function mountPartial(stage,mapping,done){
  if(!document.querySelector('link[data-fi-v25-style]')){
    const css=document.createElement('link');css.dataset.fiV25Style='1';css.rel='stylesheet';
    css.href=new URL('../assets/v25-full-instruction/instruction.css?v=15',import.meta.url).href;document.head.append(css);
  }
  return ['ready','diagonal'].includes(stage)?page(stage,done):mountInstruction(stage,{mapping,onFinish:done});
}
export function frameTrial(t,i){
  if(!t.diagonalPair)return t;
  const key=t.targetSequence[Math.min(i,t.targetSequence.length-1)];
  const hide=!pairs[t.diagonalPair].includes(key);
  return {...t,noFeedback:hide,v13NoFeedback:hide,v25NoFeedbackTransfer:hide,
    training:!hide,v14FeedbackMode:hide?'hidden':'visible'};
}
export function build(base,mapping){
  const id='two-hand-denovo-'+mapping+'-partial320-diagonal-v1';
  const protocolVersion=mapping+'_partial320_diagonal_v1',kind='partial_lesson';
  const pair=choosePair();
  const meta={instructionCondition:'partial_instruction',mappingCondition:mapping,protocolVersion,diagonalFeedbackPair:pair};
  const lesson=instructionStage=>({id:mapping+'_partial_'+instructionStage,kind,instructionStage,
    scene:'practice',showCamera:false,countdownSec:0,durationSec:1800,prompt:'',skipRestAfter:true});
  function makeTrials(){
    const out=[];
    for(const t of base.trials()){
      if(t.id==='v25_right_baseline_intro')out.push(lesson('baseline-right'));
      else if(t.id==='v25_left_baseline_intro')out.push(lesson('baseline-left'));
      else if(['v25_left_baseline_demo','v25_right_baseline_demo','v25_mapping_rules_bridge'].includes(t.id))continue;
      else if(t.id==='v25_mapping_hands_intro')out.push(lesson('constraints'));
      else if(t.id==='v25_mapping_discovery_intro')out.push(lesson('ready'));
      else if(t.id==='v25_final_knowledge'){
        const seq=schedule(pair),count={};
        const {v25LearningBlock,...template}=out.find(t=>t.v13Phase==='cardinal_learning');
        out.push(lesson('diagonal'),{...template,id:mapping+'_diagonal_transfer',blockIndex:4,
          v13Phase:'diagonal_transfer',v13BlockType:'diagonal_transfer',visualReachOffset:280,
          targetSequence:seq,reachesRequired:40,diagonalPair:pair,v14FeedbackMode:'mixed',
          feedbackByTarget:Object.fromEntries(targets.map(k=>[k,pairs[pair].includes(k)])),
          v25TargetOccurrenceWithinLearning:seq.map(k=>count[k]=(count[k]||0)+1)},lesson('post-check'));
      }else out.push({...t,...(t.v14Study?{fullInstructionFeedback:true,v13DevQuickTotalReaches:320}:t.v25RestSec?{v13DevQuickTotalReaches:320,v13GlobalOffset:t.v25CompletedFormalReaches}:{})});
    }
    const lengths=out.filter(t=>t.v14Study).map(t=>t.reachesRequired);
    if(lengths.join()!=='20,20,60,60,60,60,40')throw Error('Unexpected motor schedule');
    return out;
  }
  const experiment={...base,id,title:mapping.toUpperCase()+' Partial Instruction — Diagonal Transfer',trials:makeTrials,allowOnlineDevMode:true,
    qualityControl:{...base.qualityControl,evaluateTrial(ctx){
      if(ctx.trial.kind!==kind)return base.qualityControl.evaluateTrial(ctx);
      return ctx.summary.instructionCompleted?{action:'continue'}:{action:'terminate',status:'instruction_check_incomplete',failureReason:'incomplete_lesson',reasons:['incomplete_lesson']};
    }},
    onTrialStart(t,ctx){
      if(t.kind!==kind)return base.onTrialStart(frameTrial(t,0),ctx);
      const badge=document.getElementById('v22-study-percent');if(badge)badge.style.display='none';
      const state={finished:false};
      state.ui=mountPartial(t.instructionStage,mapping,()=>state.finished=true);
      return state;
    },
    onFrame(args){
      const {trial:t,state}=args;
      if(t.kind===kind)return {...meta,instructionStage:t.instructionStage};
      const before=state.reaches?.length||0,i=state.targetIndex??0;
      const trial=frameTrial(t,i);
      const result=base.onFrame({...args,trial});
      if(t.diagonalPair&&trial.noFeedback){state.axisFlashUntil=null;state.v21RecentOutcome=null}
      if(t.v14Study)for(let j=before;j<(state.reaches?.length||0);j++){
        const rec=state.reaches[j],idx=rec.targetIndex??j,mode=frameTrial(t,idx),visible=!mode.noFeedback;
        Object.assign(rec,meta,{noFeedback:!visible,feedbackContingent:visible,
          intendedFeedbackVisibility:visible?'continuous_cursor_and_endpoint':'no_outbound_or_endpoint_cursor',
          feedbackModePlanned:visible?'continuous_cursor_then_frozen_angular_endpoint':'no_outward_or_endpoint_cursor',
          scheduledGlobalTrialIndex:t.visualReachOffset+idx+1});
        if(t.diagonalPair)Object.assign(rec,{diagonalFeedback:visible,diagonalTrial:idx+1,diagonalRepetition:t.v25TargetOccurrenceWithinLearning[idx],v21AccuracyCue:visible?(rec.v21AccuracyCue??null):null});
      }
      if(t.diagonalPair){
        const idx=Math.min(state.targetIndex??0,39);
        return {...result,sessionMotorExposureOrdinal:t.v25TargetOccurrenceWithinLearning[idx],diagonalTrial:idx+1,diagonalFeedback:!frameTrial(t,idx).noFeedback,diagonalFeedbackPair:pair,exposureClass:'novel_transfer',scheduledGlobalTrialIndex:281+idx};
      }
      return result;
    },
    draw(ctx,args){
      if(args.trial.kind===kind){args.setReadout?.('');return}
      return base.draw(ctx,{...args,trial:frameTrial(args.trial,args.state.targetIndex??0)});
    },
    onTrialEnd(args){
      const {trial:t,state}=args;
      if(t.kind===kind){
        const record=state.ui.summary();state.ui.dispose();
        return {...record,...meta,checkType:t.instructionStage,instructionCompleted:record.completed,skipRestAfter:true};
      }
      const summary={...base.onTrialEnd(args),...meta};
      if(t.v14Study)Object.assign(summary,{formalProtocol:protocolVersion,quizMode:'blind_post_eight_items'});
      if(t.diagonalPair)Object.assign(summary,{noFeedback:null,training:false,v25NoFeedbackTransfer:null,
        v14FeedbackMode:'mixed',feedbackByTarget:t.feedbackByTarget,sessionMotorExposureOrdinals:t.v25TargetOccurrenceWithinLearning,
        exposureClassesByTarget:Object.fromEntries(targets.map(k=>[k,'novel_transfer']))});
      return summary;
    }
  };
  return {experiment,makeTrials};
}
