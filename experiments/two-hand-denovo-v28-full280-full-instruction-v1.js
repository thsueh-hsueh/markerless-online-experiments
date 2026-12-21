/* V28 Hard / Full Instruction V1 participant build. */
import base from './two-hand-denovo-v28-full280-axis-practice-v2.js?v=2c831092';
import {createHardFullInstructionExperiment} from './hard-full-instruction-wrapper-v2.js?v=10';

const {experiment,makeTrials}=createHardFullInstructionExperiment(base,{
  mapping:'v28',id:'two-hand-denovo-v28-full280-full-instruction-v1',
  title:'V28 Hard — Full Instruction / 280 Trials',
  protocolVersion:'v28_full280_full_instruction_v1'
});
export {makeTrials};
export default experiment;
