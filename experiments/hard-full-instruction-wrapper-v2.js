/* Shared instruction flow and motor feedback for the two Hard conditions.
 * Mapping-specific rules are supplied to the shared UI. */
import {mountInstruction} from '../assets/v25-full-instruction/instruction.js?v=15';

export function createHardFullInstructionExperiment(base,{
  mapping,
  id,
  title,
  protocolVersion
}){
  const kind=`${mapping}_full_instruction`;
  const condition='full_instruction';
  const full=stage=>({
    id:`${mapping}_fi_${stage.replaceAll('-','_')}`,
    kind,
    instructionStage:stage,
    instructionCondition:condition,
    mappingCondition:mapping,
    scene:'practice',showCamera:false,countdownSec:0,prompt:'',
    durationSec:1800,skipRestAfter:true
  });

  function makeTrials(){
    const original=typeof base.trials==='function'?base.trials():base.trials;
    const trials=[];
    for(const trial of original){
      if(trial.id==='v25_right_baseline_intro'){
        trials.push(full('baseline-right'));
      }else if(trial.id==='v25_left_baseline_intro'){
        trials.push(full('baseline-left'));
      }else if(trial.id==='v25_right_baseline_demo'||trial.id==='v25_left_baseline_demo'){
        // The single-hand explanation and demonstration share one screen.
      }else if(trial.id==='v25_mapping_rules_bridge'){
        trials.push(full('intro'),full('constraints'),full('constraints-check'));
      }else if(trial.id==='v25_mapping_hands_intro'||trial.kind==='v25_axis_practice'){
        // The click-only constraints check replaces the old motor checks.
      }else if(trial.id==='v25_mapping_discovery_intro'){
        trials.push(full('axes'),full('axes-check'),full('directions'),full('final-check'),full('ready'));
      }else if(trial.id==='v25_final_knowledge'){
        // Replace the old six-dropdown probe with the same randomized eight
        // click questions used pre-task. This post-task probe is one-shot and
        // gives no correctness feedback, review, or retry.
        trials.push(full('post-check'));
      }else if(trial.v13Phase==='cardinal_learning'){
        trials.push({...trial,fullInstructionFeedback:true});
      }else{
        trials.push(trial);
      }
    }

    const reaches=trials.filter(trial=>trial.v14Study);
    const motorTotal=reaches.reduce((sum,trial)=>sum+trial.reachesRequired,0);
    const learningTotal=reaches.filter(trial=>trial.v13Phase==='cardinal_learning')
      .reduce((sum,trial)=>sum+trial.reachesRequired,0);
    if(motorTotal!==280)throw Error(`${mapping.toUpperCase()} full-instruction motor schedule must remain 280 reaches`);
    if(learningTotal!==240)throw Error(`${mapping.toUpperCase()} learning schedule must remain 240 reaches`);

    const gateIndex=trials.findIndex(trial=>trial.instructionStage==='final-check');
    const learningIndex=trials.findIndex(trial=>trial.id==='v25_cardinal_1');
    const postIndex=trials.findIndex(trial=>trial.instructionStage==='post-check');
    const lastMotorIndex=trials.reduce((last,trial,index)=>trial.v14Study?index:last,-1);
    if(gateIndex<0||trials[gateIndex+1]?.instructionStage!=='ready'||learningIndex!==gateIndex+2)
      throw Error('Final knowledge check must lead directly through Ready to learning');
    if(postIndex<=lastMotorIndex)throw Error('Post-task knowledge probe must follow all 280 motor reaches');
    if(trials.some(trial=>trial.v21FinalKnowledge===true))throw Error('Legacy final knowledge screen must be replaced');
    return trials;
  }

  const experiment={
    ...base,id,title,allowOnlineDevMode:true,trials:makeTrials,
    participantFlow:{
      ...base.participantFlow,
      // Set once per Prolific study, or append &instructionFailCode=CODE to
      // that study's external URL. This must be the Screened-out path code,
      // not the normal full-completion code.
      instructionFailureCompletionCode:null
    },
    qualityControl:{
      ...base.qualityControl,
      evaluateTrial(context){
        if(context.trial.kind!==kind)return base.qualityControl.evaluateTrial(context);
        const isPost=context.trial.instructionStage==='post-check';
        if(context.summary.instructionCompleted===true&&
          (isPost||context.summary.instructionPassed===true))return {action:'continue'};
        return {action:'terminate',status:'instruction_check_incomplete',
          failureReason:context.summary.failureReason||'full_instruction_stage_incomplete',
          reasons:[context.summary.failureReason||'full_instruction_stage_incomplete']};
      }
    },
    onTrialStart(trial,context){
      if(trial.kind!==kind)return base.onTrialStart(trial,context);
      const state={finished:false};
      state.ui=mountInstruction(trial.instructionStage,{mapping,onFinish:()=>{state.finished=true}});
      return state;
    },
    onFrame(args){
      if(args.trial.kind!==kind)return base.onFrame(args);
      return {instructionCondition:condition,instructionStage:args.trial.instructionStage,
        mappingCondition:mapping,knowledgeOnly:true};
    },
    draw(ctx,args){
      if(args.trial.kind!==kind)return base.draw(ctx,args);
      args.setReadout?.('');
    },
    onTrialEnd(args){
      if(args.trial.kind!==kind)return {...base.onTrialEnd(args),
        instructionCondition:condition,fullInstructionVersion:'v2',mappingCondition:mapping};
      const record=args.state.ui.summary();
      args.state.ui.dispose();
      return {
        protocolVersion,instructionCondition:condition,fullInstructionVersion:'v2',
        mappingCondition:mapping,checkType:args.trial.instructionStage,
        instructionCompleted:record.completed===true,
        instructionPassed:record.passed===true,
        ...record,skipRestAfter:true
      };
    }
  };
  return {experiment,makeTrials};
}
