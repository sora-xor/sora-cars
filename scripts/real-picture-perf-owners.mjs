// Toggles for scripts/real-picture-perf.mjs --file: the real picture's world pass by owner, and its extra renders.
// Each `b` hides one owner's objects from the beauty render (the world pass; shadows were drawn before it) or skips one
// kind of extra render. Owners: CITY (period city, city batches, buildings), NATURE (trees, forest, understory), ROAD
// (road mesh, posts, rails), LIGHT's lamp heads, CARS' contact shadows. Paired savings are that owner's beauty-pass
// cost on this frame.
//
//   node scripts/real-picture-perf.mjs --url ... --scene tokyo:0:0.95 --rain 1 --file scripts/real-picture-perf-owners.mjs \
//     --toggles null,city,nature,road,lamps,carShadows,shadows,probe --census 1
const set = expression => `T.hide(o => { const w = world; const list = (${expression}).flat().filter(Boolean); return list.includes(o); });`;
export default {
  city: { a: '', b: set('[w.periodCity?.group, w.cityBatch?.group, w.cityPlotBatch?.group, w.cityGardenBatch?.group, w.buildings ?? [], w.apartments ?? []]'),
    note: 'CITY: period city (facades, shops, signs, people), city batches, buildings' },
  nature: { a: '', b: set('[w.treeBatch?.group, w.forestMass?.group, w.understory?.group, w.trees ?? [], w.sakura ?? [], w.forest ?? [], w.woodland ?? []]'),
    note: 'NATURE: street trees, forest, understory' },
  road: { a: '', b: set('[w.road, w.posts, w.rails]'), note: 'ROAD: road surface, kerbs, rails and posts' },
  lamps: { a: '', b: 'T.hide(T.names(/^(Instanced street lamps|Period city far lights|Real lamp halos)$/));',
    note: 'lamp posts and heads (instanced), far lamp points, LIGHT\'s lamp halos' },
  carShadows: { a: '', b: 'T.hide(o => o.name === "SORA real car contact shadows");', note: 'CARS: contact shadow decals' },
  shadows: { a: '', b: 'T.skipRender = (s, c) => c.isOrthographicCamera && c.near > 1e6;',
    note: 'shadow-map update (the pipeline draws it through a see-nothing camera; skipped, the maps go stale)' },
  probe: { a: '', b: 'T.skipRender = (s, c) => !!c.parent?.isCubeCamera;', note: 'local car reflection probe (one cube face a frame)' },
};
