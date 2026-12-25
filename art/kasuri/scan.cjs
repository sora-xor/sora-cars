// Fit the editable groom to the seated driver's actual skin, eyes and short cut.
// The intermediate head is only for fitting. It isn't shipped in the game.
const fs = require('node:fs'), path = require('node:path');
const pub = path.resolve(__dirname, '../../public/assets');
const draco = path.join(pub, 'decoders/draco');
const decode = eval(fs.readFileSync(path.join(draco, 'draco_wasm_wrapper.js'), 'utf8')+'\nDracoDecoderModule;');
const bytes = fs.readFileSync(path.join(pub, 'models/driver/driver.glb'));
const end = 20 + bytes.readUInt32LE(12);
const gltf = JSON.parse(bytes.subarray(20, end));
decode({ wasmBinary: fs.readFileSync(path.join(draco, 'draco_decoder.wasm')) }).then(lib => {
  const head = {};
  for (const index of [0, 3, 6]) {
    const source = gltf.meshes[index];
    const ext = source.primitives[0].extensions.KHR_draco_mesh_compression;
    const view = gltf.bufferViews[ext.bufferView];
    const raw = new lib.DecoderBuffer(), dec = new lib.Decoder(), mesh = new lib.Mesh();
    raw.Init(new Int8Array(bytes.buffer, bytes.byteOffset + end + 8 + view.byteOffset, view.byteLength), view.byteLength);
    const status = dec.DecodeBufferToMesh(raw, mesh);
    if (!status.ok()) throw Error(status.error_msg());
    const xyz = dec.GetAttributeByUniqueId(mesh, ext.attributes.POSITION);
    const arr = new lib.DracoFloat32Array(), face = new lib.DracoInt32Array();
    dec.GetAttributeFloatForAllPoints(mesh, xyz, arr);
    const points = [], triangles = [], local = new Map();
    for (let i=0; i<mesh.num_points(); ++i) {
      const [x,y,z] = [0,1,2].map(k => arr.GetValue(3*i+k));
      if (y < .926 || z > -.07) continue;
      local.set(i, points.length);
      points.push([x + .3528, -z, y - 1.0858].map(v => +v.toFixed(6)));
    }
    for (let i=0; i<mesh.num_faces(); ++i) {
      dec.GetFaceFromMesh(mesh, i, face);
      const ids = [0,1,2].map(k=>local.get(face.GetValue(k)));
      if (ids.every(v=>v!==undefined)) triangles.push(ids);
    }
    head[index] = { name:source.name, points, triangles };
    for (const o of [mesh,raw,arr,face,dec]) lib.destroy(o);
  }
  fs.writeFileSync(process.argv[2], JSON.stringify(head));
});
