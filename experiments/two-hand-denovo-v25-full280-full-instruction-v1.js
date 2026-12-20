/* V25 Hard / Full Instruction V1.
 * This independent experiment preserves all calibrated motor behavior via the
 * unmodified V25 axis-practice module. Only the pre-learning knowledge
 * instruction sequence is replaced. The runner saves under the new ID.
 *
 * Researcher QA: add &dev=1 to bypass upload/consent; the preview page is a
 * separate no-camera, no-Firebase view of the instruction/quiz UI.
 */
import base from './two-hand-denovo-v25-full280-axis-practice-v2.js?v=d688ffef';
import {mountInstruction} from '../assets/v25-full-instruction/instruction.js?v=8';

const ID='two-hand-denovo-v25-full280-full-instruction-v1';
const KIND='v25_fi_instruction';
const CONDITION='full_instruction';
const full=(stage)=>({id:'v25_fi_'+stage.replaceAll('-','_'),kind:KIND,instructionStage:stage,instructionCondition:CONDITION,
  scene:'practice',showCamera:false,countdownSec:0,prompt:'',durationSec:1800,skipRestAfter:true});

function makeTrials(){
  const original=typeof base.trials==='function'?base.trials():base.trials;
  const trials=[];
  for(const t of original){
    if(t.id==='v25_mapping_rules_bridge'){
      trials.push(full('intro'),full('constraints'),full('constraints-check'));
    }else if(t.id==='v25_mapping_hands_intro'){
      // Replaced by narrated movement constraints and explicit visual check.
    }else if(t.id==='v25_mapping_discovery_intro'){
      // Preserve the original physical-axis practice before teaching mapping.
      // No guided/unguided reaches under the new mapping before formal learning.
      trials.push(full('axes'),full('axes-check'),full('directions'),full('final-check'),full('ready'));
    }else{
      trials.push(t);
    }
  }
  const reachTrials=trials.filter(t=>t.v14Study);
  if(reachTrials.reduce((s,t)=>s+t.reachesRequired,0)!==280)throw Error('V25 full-instruction motor schedule must remain 280 reaches');
  if(reachTrials.filter(t=>t.v13Phase==='cardinal_learning').reduce((s,t)=>s+t.reachesRequired,0)!==240)throw Error('Learning must remain 240 reaches');
  const gateIndex=trials.findIndex(t=>t.instructionStage==='final-check');
  if(gateIndex<0||trials.findIndex(t=>t.id==='v25_cardinal_1')<=gateIndex)throw Error('Knowledge gate must precede learning');
  return trials;
}

const experiment={
  ...base,id:ID,title:'V25 Hard — Full Instruction / 280 Trials',
  allowOnlineDevMode:true,
  trials:makeTrials,
  qualityControl:{
    ...base.qualityControl,
    evaluateTrial(context){
      if(context.trial.kind!==KIND)return base.qualityControl.evaluateTrial(context);
      if(context.summary.instructionCompleted===true&&context.summary.instructionPassed===true)return {action:'continue'};
      return {action:'terminate',status:'instruction_check_incomplete',failureReason:'full_instruction_stage_incomplete',reasons:['full_instruction_stage_incomplete']};
    }
  },
  onTrialStart(trial,context){
    if(trial.kind!==KIND)return base.onTrialStart(trial,context);
    const state={finished:false};
    state.ui=mountInstruction(trial.instructionStage,{onFinish:()=>{state.finished=true}});
    return state;
  },
  onFrame(args){
    if(args.trial.kind!==KIND)return base.onFrame(args);
    // No reach is scored during a knowledge check.
    return {instructionCondition:CONDITION,instructionStage:args.trial.instructionStage,knowledgeOnly:true};
  },
  draw(ctx,args){
    if(args.trial.kind!==KIND)return base.draw(ctx,args);
    args.setReadout?.('');
  },
  onTrialEnd(args){
    if(args.trial.kind!==KIND)return {...base.onTrialEnd(args),instructionCondition:CONDITION,fullInstructionVersion:'v1'};
    const record=args.state.ui.summary();
    args.state.ui.dispose();
    return {
      protocolVersion:'v25_full280_full_instruction_v1',
      instructionCondition:CONDITION,fullInstructionVersion:'v1',
      checkType:args.trial.instructionStage,
      instructionCompleted:record.completed===true,instructionPassed:record.passed===true,
      ...record,skipRestAfter:true
    };
  }
};
export {makeTrials};
export default experiment;
