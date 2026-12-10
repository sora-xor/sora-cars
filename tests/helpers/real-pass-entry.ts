// The real pass loads through Vite (import.meta.glob picks the car layer): tests import it through runnerImport.
export { createRealPass, pipelineOptions } from '../../src/game/three/real/pass';
// The pass's own ladder module (the same instance): a test's frame costs can follow the rung it is on.
export { realQualityRung, rungCost } from '../../src/game/three/real/scale';
