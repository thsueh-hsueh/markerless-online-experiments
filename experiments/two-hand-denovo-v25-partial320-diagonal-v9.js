import practiceEngine from './two-hand-denovo-v25-partial320-diagonal-v5.js';
import base from './two-hand-denovo-v25-partial320-diagonal-v8.js';
import {build} from './partial-diagonal-v9.js?voice=2';
const {experiment,makeTrials}=build(base,'v25',practiceEngine);
export {makeTrials};
export default experiment;
