import base from './two-hand-denovo-v28-partial320-diagonal-v8.js';
import {build} from './partial-diagonal-v9.js';
const {experiment,makeTrials}=build(base,'v28');
export {makeTrials};
export default experiment;
