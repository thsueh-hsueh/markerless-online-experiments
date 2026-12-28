import base from './two-hand-denovo-v25-partial320-diagonal-v6.js';
import {build} from './partial-diagonal-v7.js';
const {experiment,makeTrials}=build(base,'v25');
export {makeTrials};
export default experiment;
