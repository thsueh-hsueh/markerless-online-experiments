/* Hard-mapping Full Instruction teaching and explicit-knowledge assessment.
 * Pure visual selection: the new controller never performs a tracked reach.
 * Fixed narration, no repeated audio loop, no item-level deadline. */
import narration from './narration.js?v=15';
import {drawOpenSourcePalm,drawTreasureCompassCursor,drawGem} from './task-art.js?v=6';

const ASSET = new URL('./',import.meta.url);
const GOLD='#f4d38a', MUTED='#7287a4';
const DIRECTIONS=['up','down','left','right'];
const HANDS=['Left','Right'];
const DIR={up:{x:0,y:-1,s:'↑'},down:{x:0,y:1,s:'↓'},left:{x:-1,y:0,s:'←'},right:{x:1,y:0,s:'→'}};
const AX={vertical:{x:0,y:1,s:'↕'},horizontal:{x:1,y:0,s:'↔'}};
const RULE_SETS=Object.freeze({
  // V25: axis swap, with rightward right-hand motion moving the cursor up.
  v25:Object.freeze({'Left:up':'right','Left:down':'left','Right:right':'up','Right:left':'down'}),
  // V28: the same axis swap, with the right-hand cursor direction reversed.
  v28:Object.freeze({'Left:up':'right','Left:down':'left','Right:right':'down','Right:left':'up'})
});
const mappingRules=id=>RULE_SETS[id]??RULE_SETS.v25;
const inverseRules=rules=>Object.fromEntries(Object.entries(rules).map(([movement,target])=>[target,movement]));
// Backward-compatible default exports for any researcher QA that imports V25 rules.
const RULES=RULE_SETS.v25;
const INVERSE=inverseRules(RULES);
const PHYSICAL={Left:'vertical',Right:'horizontal'};
const AXIS_RULES={horizontal:'Left:vertical',vertical:'Right:horizontal'};
const MOVEMENT_LIST=['Left:up','Left:down','Right:right','Right:left'];
const BASELINE_HANDS={'baseline-right':'Right','baseline-left':'Left'};
const BASELINE_EXAMPLE_MS=2500;
const MAX_ATTEMPTS=3;
const TITLES={constraints:'Learn which directions each hand can move',axes:'Learn which cursor axis each hand controls',directions:"Learn how each hand movement changes the cursor's direction"};
const SIZE=300, CENTER=150, SPAN=96;
// Render vector-style diagrams at a high backing resolution, not as scaled screenshots.
const RESOLUTION=Math.min(4,Math.max(3,globalThis.devicePixelRatio||1));
// Each reach begins at home, moves outward, then freezes at its endpoint.
 // A new reach resets directly to home; there is no animated return path.
 function outwardProgress(elapsed,duration){
   const homeHold=Math.min(.30,duration*.16);
   const moveTime=Math.min(1.35,duration*.52);
   const q=Math.max(0,Math.min(1,(elapsed-homeHold)/moveTime));
   return q*q*(3-2*q);
 }
 function axisReachOffset(elapsed,duration,span){
   const half=duration/2,second=elapsed>=half;
   return (second?1:-1)*span*outwardProgress(second?elapsed-half:elapsed,half);
 }
 const time=()=>performance.now();
const ms=v=>Math.round(v);
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls) node.className=cls;if(text!==undefined)node.textContent=text;return node};
const shuffle=a=>{const b=[...a];for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]]}return b};
const button=(text,fn,cls='')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b};
const setPressed=(b,on)=>b.setAttribute('aria-pressed',String(on));
const axisOf=d=>['up','down'].includes(d)?'vertical':'horizontal';
const vec=(d,m=1)=>({x:DIR[d].x*m,y:DIR[d].y*m});
const correctAxis=hand=>PHYSICAL[hand];

export const STAGES=Object.freeze(['intro','constraints','constraints-check','axes','axes-check','directions','final-check','ready','post-check']);
export {RULES,RULE_SETS,AXIS_RULES,PHYSICAL,INVERSE,outwardProgress,axisReachOffset};
export function makeFinalQuestions(mapping='v25'){
  const rules=mappingRules(mapping),inverse=inverseRules(rules);
  // Eight items total: one inverse item per gem direction and one forward item
  // per allowable hand movement. Each half is independently randomized.
  return shuffle(DIRECTIONS).map(target=>({type:'inverse',target,correct:inverse[target]}))
    .concat(shuffle(MOVEMENT_LIST).map(movement=>({type:'forward',movement,correct:rules[movement]})));
}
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
// Reuse the earlier V25 mapping-goal visual language on the Ready screen:
// four differently colored gems surround HOME and take turns lighting up.
function drawReadyTask(c,elapsedMs=0){
  const ctx=ctxFor(c),radius=SPAN;
  const order=['up','right','down','left'];
  const active=Math.floor(Math.max(0,elapsedMs)/720)%order.length;
  ctx.save();ctx.strokeStyle='rgba(147,181,216,.21)';ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(CENTER,CENTER,radius,0,Math.PI*2);ctx.stroke();
  for(let i=0;i<order.length;i++){
    const v=DIR[order[i]],x=CENTER+v.x*radius,y=CENTER+v.y*radius,isActive=i===active;
    ctx.save();ctx.globalAlpha=isActive?1:.58;
    if(isActive){
      const glow=ctx.createRadialGradient(x,y,2,x,y,38);
      glow.addColorStop(0,'rgba(202,236,255,.34)');glow.addColorStop(1,'rgba(202,236,255,0)');
      ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,y,38,0,Math.PI*2);ctx.fill();
    }
    const pulse=isActive?1.15+.04*Math.sin(elapsedMs/120):1;
    drawGem(ctx,x,y,20*pulse,i,elapsedMs+i*130);ctx.restore();
  }
  drawTreasureCompassCursor(ctx,CENTER,CENTER);ctx.restore();
}
function drawBaselineReach(c,hand,index,elapsedMs){
  const ctx=ctxFor(c);
  const direction=index===0?DIR.up:DIR.right;
  const progress=outwardProgress(elapsedMs/1000,BASELINE_EXAMPLE_MS/1000);
  const targetX=CENTER+direction.x*SPAN,targetY=CENTER+direction.y*SPAN;
  const handX=CENTER+direction.x*SPAN*progress,handY=CENTER+direction.y*SPAN*progress;
  ctx.save();
  ctx.setLineDash([4,5]);
  dot(ctx,CENTER,CENTER,23);
  ctx.strokeStyle='rgba(147,181,216,.48)';
  ctx.beginPath();ctx.moveTo(CENTER,CENTER);ctx.lineTo(targetX,targetY);ctx.stroke();
  ctx.restore();
  drawGem(ctx,targetX,targetY,19,index,elapsedMs);
  drawOpenSourcePalm(ctx,handX,handY,108,hand);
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
function simpleHandScene(showTask,stacked=false){
  const grid=scene(!showTask,stacked);grid.className+=' fi-demo-scene';const l=handCard('Left'),r=handCard('Right');
  let task=null;if(showTask)task=taskCard();
  // The DOM order matches the reading order of the axis-mapping display.
  if(stacked&&task)grid.append(task.box);grid.append(l.box,r.box);if(!stacked&&task)grid.append(task.box);
  return {grid,l:l.c,r:r.c,task:task?.c};
}
function axisButton(axis,handler){
  const b=button('',handler,'fi-axis-button');
  const icon=el('span','fi-axis-icon '+(axis==='vertical'?'fi-axis-vertical':'fi-axis-horizontal'));
  icon.setAttribute('aria-hidden','true');b.append(icon);return b;
}
function centerHand(hand){
  const c=cnv('fi-center-hand'); drawHand(c,hand,{size:230,showHome:false});return c;
}
function palmPreview(c,hand,size=160){drawHand(c,hand,{size,showHome:false})}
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
/* DOM controller, used identically in the real trial and the isolated preview. */
export function mountInstruction(stage,{preview=false,mapping='v25',onFinish=()=>{}}={}){
  ensureStyle();
  const mappingId=RULE_SETS[mapping]?mapping:'v25';
  const rules=mappingRules(mappingId),inverse=inverseRules(rules);
  const existing=document.getElementById('fi-v25-overlay');existing?.remove();
  const overlay=el('div');overlay.id='fi-v25-overlay';overlay.setAttribute('role','main');
  const panel=el('section','fi-panel');overlay.append(panel);document.body.append(overlay);
  const data={stage,mapping:mappingId,startedAt:new Date().toISOString(),lessonViews:[],quizRounds:[],answerLog:[],passed:false,completed:false,failureReason:null};
  const started=time();
  let raf=0, audio=null, closed=false, cleanupAudio=null;
  const stop=()=>{cancelAnimationFrame(raf);raf=0;if(cleanupAudio)cleanupAudio();cleanupAudio=null; if(audio){audio.pause();audio.removeAttribute('src');audio.load();audio.remove();audio=null}};
  const dispose=()=>{if(closed)return;closed=true;stop();overlay.remove()};
  const finish=(passed=true,failureReason=null)=>{if(closed)return;data.completed=true;data.passed=passed;data.failureReason=failureReason;data.elapsedMs=ms(time()-started);dispose();onFinish(data)};
  function reset(){stop();panel.replaceChildren();panel.classList.toggle('fi-visual-lesson',false)}
  function title(s){panel.append(el('h1','',s))}
  function primary(label,handler,disabled=false){const row=el('div','fi-controls');const b=button(label,handler,'fi-primary');b.disabled=disabled;row.append(b);panel.append(row);return b}
  function completeLesson(view,elapsed,mode){view.completed=true;view.playedMs=ms(elapsed*1000);view.audioMode=mode}
  function playPrompt(key){
    const prompt=narration.prompts?.[key];if(!prompt)return;
    const clip=new Audio(new URL(prompt.file,ASSET).href);audio=clip;clip.preload='auto';clip.volume=.85;clip.hidden=true;
    clip.setAttribute('playsinline','');overlay.append(clip);
    clip.addEventListener('ended',()=>{if(audio===clip)audio=null;clip.remove()},{once:true});
    try{Promise.resolve(clip.play()).catch(()=>{})}catch{}
  }
  // Narration and its visual demonstration run together once, then freeze.
  function lesson(key,after,review=false){
    reset();
    const lesson=key==='directions'&&mappingId==='v28'?narration.directionsV28:narration[key];
    // Keep each explanation to a single visual focus: the spoken sentence
    // occupies the same position as the title instead of accumulating below.
    const heading=key==='intro'?null:el('h1','fi-lesson-heading',TITLES[key]);if(heading)panel.append(heading);
    if(key!=='intro')panel.classList.toggle('fi-visual-lesson',true);
    const view={lesson:key,review,startedAt:new Date().toISOString(),playbacks:[],replayCount:0,completed:false,silentLoopMs:0,silentLoops:0};
    data.lessonViews.push(view);
    let art=null;
    if(key!=='intro'){art=simpleHandScene(key!=='constraints',key==='axes'||key==='directions');panel.append(art.grid)}
    const captions=el('div','fi-caption-area'+(key==='intro'?' fi-intro-copy':''));
    const lines=key==='intro'?lesson.cues.map(c=>el('p','fi-hidden',c.text)):[];
    if(key==='intro'){captions.append(...lines);captions.setAttribute('aria-live','off');panel.append(captions);}
    const ctrl=el('div','fi-controls fi-playback');panel.append(ctrl);
    let played=false,completed=false,mode='audio',running=false,clock0=0,run=null,generation=0,startLock=false,switching=false;
    let webCtx=null,webSource=null,webReady=null,webClock=0,decoded=null,lastT=0,lastProgress=time();
    const audioUrl=new URL(lesson.file,ASSET).href;
    audio=new Audio(audioUrl);audio.preload='auto';audio.volume=.85;audio.hidden=true;
    audio.setAttribute('playsinline','');overlay.append(audio);
    // Fetch the same fixed recording as a backup for browsers/webviews that
    // fail HTMLMediaElement playback. Never switch to a different voice.
    const bytesPromise=typeof fetch==='function'
      ?fetch(audioUrl).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.arrayBuffer()}).catch(()=>null)
      :Promise.resolve(null);
    const playbackButton=button('Continue',()=>{const trigger=completed?'replay':'audio_unlock';if(trigger==='replay')view.replayCount+=1;begin(false,trigger)},'fi-primary');
    playbackButton.hidden=true;playbackButton.disabled=true;
    const next=button('Continue',()=>{if(completed){view.viewedMs=ms(time()-pageStart);after()}},'fi-primary');
    next.hidden=true;next.disabled=true;
    ctrl.append(playbackButton,next);
    const pageStart=time();
    const player=audio;
    function getT(){
      if(mode==='audio')return Math.min(lesson.duration,player.currentTime||0);
      if(mode==='web_audio'&&webCtx)return Math.min(lesson.duration,Math.max(0,webCtx.currentTime-webClock));
      return Math.min(lesson.duration,Math.max(0,(time()-clock0)/1000));
    }
    function render(t,done=false){
      let active;
      if(key==='intro'){
        active=0;for(let i=0;i<lesson.cues.length;i++)if(t>=lesson.cues[i].speechStart)active=i;
      }else{
        active=lesson.cues.findIndex(c=>t>=c.start&&t<c.end);if(active<0)active=t>=lesson.duration?lesson.cues.length-1:0;
      }
      lines.forEach((p,i)=>{p.classList.toggle('fi-hidden',!done&&(t<lesson.cues[i].speechStart));p.classList.toggle('fi-current',!done&&i===active&&t>=lesson.cues[i].speechStart)});
      const c=lesson.cues[active],dur=c.end-c.start;
      if(art){
        const visible=done||t>=lesson.cues[0].speechStart;
        // Keep every displayed teaching sentence identical to the narration.
        const caption=visible?lesson.cues[active].text:TITLES[key];
        if(heading.textContent!==caption)heading.textContent=caption;
      }
      const elapsed=Math.max(0,Math.min(dur,t-c.start));
      if(art){
        let l={},r={},task={};
        if(key==='constraints'){
          if(active===0){drawHand(art.l,'Left');drawHand(art.r,'Right');return}
          const hand=active===1?'Left':'Right',a=PHYSICAL[hand];
          // Two separate outward examples (up then down / left then right).
          // Each freezes at the endpoint, then resets for the next example.
          const axisOffset=axisReachOffset(elapsed,dur,SPAN*.62);
          const activeOptions={axis:a,axisOffset};
          drawHand(art.l,'Left',hand==='Left'?activeOptions:{active:false});
          drawHand(art.r,'Right',hand==='Right'?activeOptions:{active:false});
        } else if(key==='axes'){
          const axisOffset=axisReachOffset(elapsed,dur,SPAN*.63);
          l={active:active!==2,axis:active===1?'vertical':null,axisOffset:active===1?axisOffset:0};
          r={active:active!==1,axis:active===2?'horizontal':null,axisOffset:active===2?axisOffset:0};
          // Highlight the corresponding cursor axis, but do not demonstrate
          // the movement sign before the separate direction-mapping lesson.
          task={axis:active===1?'horizontal':active===2?'vertical':null,emphasis:true};
          drawHand(art.l,'Left',l);drawHand(art.r,'Right',r);drawTask(art.task,task);
        } else {
          if(active===0){drawHand(art.l,'Left');drawHand(art.r,'Right');drawTask(art.task,{emphasis:true});return}
          const movement=MOVEMENT_LIST[active-1],[hand,d]=movement.split(':'),target=rules[movement];
          const p=outwardProgress(elapsed,dur);
          const opt={direction:d,offset:SPAN*.72*p};
          drawHand(art.l,'Left',hand==='Left'?opt:{active:false});
          drawHand(art.r,'Right',hand==='Right'?opt:{active:false});
          drawTask(art.task,{target,offset:SPAN*p,emphasis:true});
        }
      }
    }
    function haltWeb(){
      if(webSource){const source=webSource;webSource=null;source.onended=null;try{source.stop()}catch{}try{source.disconnect()}catch{}}
    }
    function complete(){
      if(!running||closed)return;
      running=false;switching=false;startLock=false;cancelAnimationFrame(raf);raf=0;player.pause();haltWeb();
      completed=true;played=true;completeLesson(view,lesson.duration,mode);
      if(run){run.completed=true;run.endedAt=new Date().toISOString();run.playedMs=ms(lesson.duration*1000)}
      render(lesson.duration,true);next.disabled=false;next.hidden=false;
      // The introduction requires no replay control. Movement lessons still
      // offer one replay button for synchronized narration and animation.
      playbackButton.hidden=key==='intro';playbackButton.disabled=key==='intro';
      playbackButton.textContent='Replay';playbackButton.classList.toggle('fi-primary',false);
      // Stay on the final endpoint. Only a deliberate Replay restarts the lesson.
    }
    function tick(){
      if(closed||!running||switching)return;
      const t=getT();render(t);
      if(t>=lesson.duration-.025||(mode==='audio'&&player.ended)){complete();return}
      if(t>lastT+.01){lastT=t;lastProgress=time()}
      else if(mode==='audio'&&time()-lastProgress>8500){fallback('media_stalled',t,generation);return}
      else if(mode==='web_audio'&&time()-lastProgress>8500){captionFallback('web_audio_stalled',t);return}
      raf=requestAnimationFrame(tick);
    }
    function captionFallback(reason,t){
      if(closed||!running)return;
      haltWeb();player.pause();mode='captions';switching=false;startLock=false;
      clock0=time()-Math.max(0,t)*1000;lastT=t;lastProgress=time();
      if(run){run.audioMode='captions_fallback';run.audioFailure=reason}
      // Do not add an intrusive warning to the teaching screen. The complete
      // timed captions remain available, and every Replay retries the audio.
      cancelAnimationFrame(raf);raf=requestAnimationFrame(tick);
    }
    function unlockWebAudio(){
      const AC=globalThis.AudioContext||globalThis.webkitAudioContext;
      if(!AC)return Promise.resolve(false);
      try{
        if(!webCtx||webCtx.state==='closed')webCtx=new AC();
        return Promise.resolve(webCtx.resume()).then(()=>webCtx?.state==='running').catch(()=>false);
      }catch{return Promise.resolve(false)}
    }
    function awaitGesture(reason,gen){
      if(closed||!running||gen!==generation)return;
      ++generation;cancelAnimationFrame(raf);haltWeb();player.pause();try{player.currentTime=0}catch{}
      running=false;completed=false;switching=false;startLock=false;
      if(run){run.audioMode='autoplay_blocked';run.audioFailure=reason;run.endedAt=new Date().toISOString()}
      // A browser that blocks automatic sound only needs a single tap.
      // No separate audio preference or technical warning is presented.
      playbackButton.textContent='Continue';playbackButton.classList.toggle('fi-primary',true);
      playbackButton.disabled=false;playbackButton.hidden=false;
      next.disabled=true;next.hidden=true;render(0);
    }
    async function fallback(reason,t,gen){
      if(closed||!running||switching||gen!==generation||mode!=='audio')return;
      if(run?.automatic){awaitGesture(reason,gen);return}
      switching=true;cancelAnimationFrame(raf);player.pause();if(run)run.mediaFailure=reason;
      try{
        const buffer=await Promise.race([
          (async()=>{if(!await webReady||!webCtx)throw Error('Web Audio unavailable');if(decoded)return decoded;
            const bytes=await bytesPromise;if(!bytes)throw Error('Audio fetch failed');
            decoded=await new Promise((res,rej)=>{const result=webCtx.decodeAudioData(bytes.slice(0),res,rej);if(result?.then)result.then(res,rej)});return decoded})(),
          new Promise((_,reject)=>setTimeout(()=>reject(Error('Audio backup timed out')),5500))
        ]);
        if(gen!==generation||closed||!running)return;
        if(webCtx.state!=='running')throw Error('Audio context suspended');
        haltWeb();const source=webCtx.createBufferSource();source.buffer=buffer;
        const gain=webCtx.createGain();gain.gain.value=.85;source.connect(gain);gain.connect(webCtx.destination);
        const offset=Math.min(Math.max(0,t),Math.max(0,buffer.duration-.03));
        webSource=source;webClock=webCtx.currentTime-offset;
        mode='web_audio';if(run)run.audioMode=mode;switching=false;startLock=false;lastT=t;lastProgress=time();
        source.onended=()=>{if(webSource===source&&running&&mode==='web_audio')complete()};
        source.start(0,offset);raf=requestAnimationFrame(tick);
      }catch(e){if(gen===generation&&!closed&&running)captionFallback(e?.message||reason,t)}
    }
    function begin(automatic=false,trigger=automatic?'autoplay':'audio_unlock'){
      if(startLock||closed||running)return;
      startLock=true;const gen=++generation;cancelAnimationFrame(raf);haltWeb();player.pause();try{player.currentTime=0}catch{}
      completed=false;next.disabled=true;next.hidden=true;played=true;running=true;switching=false;mode='audio';clock0=time();lastT=0;lastProgress=time();
      run={startedAt:new Date().toISOString(),audioMode:mode,automatic,trigger,muted:false,completed:false};view.playbacks.push(run);
      // Start automatically if allowed. Otherwise one Continue click unlocks sound.
      playbackButton.hidden=true;playbackButton.disabled=true;render(0);
      if(player.error){try{player.load()}catch{}}
      if(gen!==generation||!running)return;
      // Native playback is attempted automatically; the Web Audio backup
      // is unlocked only on a user gesture when the browser requires it.
      let attempt;
      try{attempt=player.play()}catch(e){attempt=Promise.reject(e)}
      webReady=automatic?Promise.resolve(false):unlockWebAudio();startLock=false;
      Promise.resolve(attempt).catch(e=>{if(gen===generation&&!closed)fallback(e?.name||'media_play_failed',getT(),gen)});
      raf=requestAnimationFrame(tick);
    }
    const err=()=>{if(running&&mode==='audio')fallback('media_error_'+(player.error?.code??'unknown'),getT(),generation)};
    player.addEventListener('error',err);
    const ended=()=>{if(mode==='audio')complete()};player.addEventListener('ended',ended);
    cleanupAudio=()=>{generation++;haltWeb();player.removeEventListener('error',err);player.removeEventListener('ended',ended);if(webCtx){try{webCtx.close().catch(()=>{})}catch{}webCtx=null}};
    render(0);
    begin(true);
  }
  function review(key,retry){
    reset();title('Let’s review again.');primary('Continue',()=>lesson(key,retry,true));
  }
  function logAnswer(type,answer){data.answerLog.push({roundType:type,round:data.quizRounds.length+1,...answer});return answer}
  function passCheck(){
    reset();
    const reward=el('div','fi-reward');reward.setAttribute('aria-label','Great job');
    const burst=el('div','fi-reward-burst');
    for(let i=0;i<12;i++){const spark=el('span','fi-reward-spark');spark.style.setProperty('--i',i);burst.append(spark)}
    burst.append(el('div','fi-reward-check','✓'));reward.append(burst);panel.append(reward);
    title('Great job!');primary('Continue',()=>finish(true))
  }
  function markRound(type,answers){
    const score=answers.filter(a=>a.correct).length;
    const round={type,round:data.quizRounds.length+1,answers,score,total:answers.length,passed:score===answers.length,submittedAt:new Date().toISOString()};
    data.quizRounds.push(round);
    return round;
  }
  function failCheck(type){
    reset();data.failedCheck=type;data.attemptsUsed=MAX_ATTEMPTS;
    title('Thank you for your effort.');
    panel.append(el('p','fi-question','You have reached the maximum number of attempts.'));
    panel.append(el('p','fi-sub','Please click Continue to finish this part of the study.'));
    primary('Continue',()=>finish(false,'maximum_attempts_reached'));
  }
  function scoreGate(type,answers,reviewKey,retry){
    const round=markRound(type,answers);
    if(round.passed)passCheck();
    else if(round.round>=MAX_ATTEMPTS)failCheck(type);
    else review(reviewKey,retry);
  }
  function quizIntro(heading,begin,{post=false}={}){
    reset();title(heading);
    if(post)panel.append(el('p','fi-question','Please answer each question based on what you remember.'));
    playPrompt('final');primary('Begin',begin);
  }
  function constraintsCheck(){
    reset();title('Select the correct movement axis for each hand.');
    const g=scene(true),selected={},changes={Left:[],Right:[]},t0=time(),buttons=[];
    for(const hand of HANDS){
      const {box,c}=handCard(hand,'fi-axis-hand');palmPreview(c,hand,195);
      const opts=el('div','fi-axis-options');const choiceNodes=[];
      for(const ax of ['vertical','horizontal']){
        const b=axisButton(ax,()=>{selected[hand]=ax;changes[hand].push({value:ax,rtMs:ms(time()-t0)});choiceNodes.forEach(({b,k})=>setPressed(b,k===ax));confirm.disabled=!(selected.Left&&selected.Right)});
        b.setAttribute('aria-label',hand+' hand '+ax+' axis');setPressed(b,false);choiceNodes.push({b,k:ax});opts.append(b);buttons.push(b);
      }box.append(opts);g.append(box);
    }panel.append(g);playPrompt('constraints');const confirm=primary('Confirm',()=>{
      const answers=HANDS.map(hand=>logAnswer('constraints',{...questionRecord({type:'constraint',hand,correct:correctAxis(hand)},selected[hand],t0,changes[hand]),firstSelectionTimeMs:changes[hand][0]?.rtMs??null}));
      scoreGate('constraints',answers,'constraints',constraintsCheck);
    },true);
  }
  function startConstraintsCheck(){quizIntro('Let’s check your understanding!',constraintsCheck)}
  function axisChoice(q,onAnswer,index,total){
    reset();title('Click the hand movement that controls the highlighted cursor axis.');
    const g=scene(false,true),t0=time(),changes=[];let selected=null;
    const task=taskCard();task.map.setAttribute('role','img');task.map.setAttribute('aria-label','Highlighted cursor '+q.axis+' axis');drawTask(task.c,{axis:q.axis});g.append(task.box);
    const all=[];
    for(const hand of HANDS){
      const {box,c}=handCard(hand,'fi-axis-hand');palmPreview(c,hand,195);
      const opts=el('div','fi-axis-options');
      for(const ax of ['vertical','horizontal']){
        const key=hand+':'+ax,b=axisButton(ax,()=>{selected=key;changes.push({value:key,rtMs:ms(time()-t0)});all.forEach(o=>setPressed(o.b,o.key===key));confirm.disabled=false});
        b.setAttribute('aria-label',hand+' hand '+ax+' axis');setPressed(b,false);all.push({b,key});opts.append(b)
      }box.append(opts);g.append(box);
    }
    panel.append(g);playPrompt('axes');
    const confirm=primary('Confirm',()=>onAnswer(questionRecord(q,selected,t0,changes)),true);
  }
  function axesCheck(){
    const qs=shuffle(['horizontal','vertical']).map(axis=>({type:'axis',axis,correct:AXIS_RULES[axis]})),answers=[];
    function ask(){const index=answers.length;if(index===qs.length){scoreGate('axes',answers,'axes',axesCheck);return}
      axisChoice(qs[index],a=>{answers.push(logAnswer('axes',a));ask()},index,qs.length);
    }ask();
  }
  function startAxesCheck(){quizIntro('Let’s check your understanding!',axesCheck)}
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
  function finalCheck(){
    const qs=makeFinalQuestions(mappingId),answers=[];
    function ask(){const index=answers.length;if(index===qs.length){
      scoreGate('final',answers,'directions',()=>startFinalCheck());
      return
    }
      const q=qs[index],reply=a=>{answers.push(logAnswer('final',a));ask()};
      if(q.type==='inverse')inverseChoice(q,reply,index,qs.length);else forwardChoice(q,reply,index,qs.length)
    }
    ask();
  }
  function startFinalCheck(){quizIntro('Let’s check your understanding!',finalCheck)}
  function postCheck(){
    const qs=makeFinalQuestions(mappingId),answers=[];
    function ask(){const index=answers.length;if(index===qs.length){
      const round=markRound('post',answers);data.postScore=round.score;data.postTotal=round.total;
      reset();title('Thank you!');panel.append(el('p','fi-question','Your responses have been recorded.'));
      primary('Continue',()=>finish(null));return
    }
      const q=qs[index],reply=a=>{answers.push(logAnswer('post',a));ask()};
      if(q.type==='inverse')inverseChoice(q,reply,index,qs.length);else forwardChoice(q,reply,index,qs.length)
    }
    ask();
  }
  function startPostCheck(){quizIntro('One final check',postCheck,{post:true})}
  function baselineLesson(hand){
    title(`Move your ${hand.toLowerCase()} hand toward the gem in one smooth movement.`);
    const art=handCard(hand,'fi-baseline-demo');
    art.box.classList.add('fi-baseline-card');
    panel.append(art.box);
    const next=primary('Continue',()=>finish(),true);
    const shownAt=time();
    const duration=2*BASELINE_EXAMPLE_MS;
    function animate(){
      const elapsed=Math.min(time()-shownAt,duration);
      const example=elapsed<BASELINE_EXAMPLE_MS?0:1;
      drawBaselineReach(art.c,hand,example,elapsed-example*BASELINE_EXAMPLE_MS);
      if(elapsed<duration)raf=requestAnimationFrame(animate);
      else next.disabled=false;
    }
    animate();
  }
  function ready(){
    reset();title('Ready to collect the gems?');
    const task=taskCard();task.box.classList.add('fi-ready-task');task.box.style.maxWidth='420px';task.box.style.width='100%';task.box.style.alignSelf='center';panel.append(task.box);
    const started=time();
    const animate=()=>{drawReadyTask(task.c,time()-started);raf=requestAnimationFrame(animate)};animate();
    const copy=el('div','fi-ready-copy');
    copy.append(el('p','fi-question','Use the movement rules you have learned to move the cursor toward each gem.'));
    copy.append(el('p','fi-question','Make one outward movement toward each gem.'));panel.append(copy);
    primary('Start',()=>finish(true));
    playPrompt('ready');
  }
  if(BASELINE_HANDS[stage])baselineLesson(BASELINE_HANDS[stage]);
  else if(narration[stage])lesson(stage,finish);
  else if(stage==='constraints-check')startConstraintsCheck();
  else if(stage==='axes-check')startAxesCheck();
  else if(stage==='final-check')startFinalCheck();
  else if(stage==='post-check')startPostCheck();
  else if(stage==='ready')ready();
  else throw Error('Unknown instruction stage '+stage);
  return {data,dispose,summary:()=>({...data,
    replayCount:data.lessonViews.reduce((sum,view)=>sum+(view.replayCount||0),0),
    playbackCount:data.lessonViews.reduce((sum,view)=>sum+(view.playbacks?.length||0),0),
    elapsedMs:ms(time()-started),endedAt:new Date().toISOString()})};
}
