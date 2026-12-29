import base from './two-hand-denovo-v25-partial320-diagonal-v7.js';
import {build} from './partial-diagonal-v8.js';
const {experiment,makeTrials}=build(base,'v25');
export {makeTrials};
export default experiment;
