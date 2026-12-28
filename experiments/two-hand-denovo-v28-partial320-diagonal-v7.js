import base from './two-hand-denovo-v28-partial320-diagonal-v6.js';
import {build} from './partial-diagonal-v7.js';
const {experiment,makeTrials}=build(base,'v28');
export {makeTrials};
export default experiment;
