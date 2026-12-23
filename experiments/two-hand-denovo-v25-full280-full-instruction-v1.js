/* V25 Hard / Full Instruction V2 participant build. */
import base from './two-hand-denovo-v25-full280-axis-practice-v2.js?v=fi15';
import {createHardFullInstructionExperiment} from './hard-full-instruction-wrapper-v2.js?v=15';

const {experiment,makeTrials}=createHardFullInstructionExperiment(base,{
  mapping:'v25',id:'two-hand-denovo-v25-full280-full-instruction-v1',
  title:'V25 Hard — Full Instruction / 280 Trials',
  protocolVersion:'v25_full280_full_instruction_v2'
});
export {makeTrials};
export default experiment;
