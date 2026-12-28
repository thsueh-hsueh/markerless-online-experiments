import base from './two-hand-denovo-v28-partial320-diagonal-v3.js';
import {build} from './partial-diagonal-v4.js';
const {experiment,makeTrials}=build(base,'v28');
export {makeTrials};
export default experiment;
