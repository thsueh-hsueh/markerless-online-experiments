// Standalone webcam walkthrough. Never accept study sessions or enable uploads.
const p = new URLSearchParams(location.search);
const mapping = p.get('mapping');
if (p.get('dev') !== '1' || !['v25','v28'].includes(mapping) ||
    [...p.keys()].some(k => /^(PROLIFIC_PID|STUDY_ID|SESSION_ID)$/i.test(k))) {
  throw new Error('Use a dedicated dev=1 walkthrough link without participant identifiers.');
}
const {default: base} = await import('./two-hand-denovo-'+mapping+'-partial320-diagonal-v9.js?voice=2');
export function makeTrials() {
  let offset = 0;
  const trials = base.trials().map(t => {
    const progress = {v13DevQuickTotalReaches:28, v13GlobalOffset:offset};
    if (t.v25RestSec) return {...t,...progress,v25CompletedFormalReaches:offset};
    if (!t.v14Study) return t;
    const targetSequence = [...new Set(t.targetSequence)];
    if (targetSequence.length !== 4) throw Error('Expected four targets per block');
    const block = {...t,...progress,visualReachOffset:offset,targetSequence,reachesRequired:4};
    if (t.v25TargetOccurrenceWithinLearning)
      block.v25TargetOccurrenceWithinLearning = targetSequence.map(()=>t.v25LearningBlock || 1);
    offset += 4;
    return block;
  });
  if (offset !== 28) throw Error('Unexpected V9 trial schedule');
  return trials;
}
export default {...base,id:mapping+'-diagonal-v9-walkthrough',allowOnlineDevMode:true,trials:makeTrials};

