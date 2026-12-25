// Three r186 caches individual uniforms, but flattens and sends every pure
// vector array again at each material switch. The city lamps, vehicle lights
// and road emitters are shared across many surfaces. Cache the actual float
// bits per linked location. Values can mutate in place even within a frame.
interface Vector { toArray(target: Float32Array, offset: number): unknown }
type Values = ArrayLike<Vector> | ArrayLike<number>;
interface Uniform {
  type: number;
  size?: number;
  setValue(gl: WebGL2RenderingContext, values: Values, textures: unknown): void;
}

const prepared = new WeakSet<Uniform>();
const vec3 = 0x8b51, vec4 = 0x8b52;
export function cacheVectorUniforms(uniforms: unknown) {
  const seq = (uniforms as { seq?: Uniform[] })?.seq;
  if (!Array.isArray(seq)) return;
  for (const slot of seq) {
    // Only pure arrays carry size. Leave structs, single vectors, samplers
    // and nonstandard slots on Three's original setters.
    if ((slot.type !== vec3 && slot.type !== vec4) || !slot.size || !Number.isInteger(slot.size) ||
        slot.size < 1 || typeof slot.setValue !== 'function' || prepared.has(slot)) continue;
    prepared.add(slot);
    const width = slot.type === vec3 ? 3 : 4, count = slot.size, length = count * width;
    const values = new Float32Array(length), bits = new Uint32Array(values.buffer);
    const previous = new Uint32Array(length), send = slot.setValue;
    let valid = false;
    slot.setValue = function(gl, input, textures) {
      if (typeof input[0] === 'number' && input.length === length) {
        values.set(input as ArrayLike<number>);
      } else if (input.length >= count && typeof (input[0] as Vector)?.toArray === 'function') {
        const vectors = input as ArrayLike<Vector>;
        for (let i = 0; i < count; ++i) vectors[i]!.toArray(values, width * i);
      } else {
        // A partial write may change just part of the array.
        valid = false;
        return send.call(this, gl, input, textures);
      }
      if (valid) {
        let i = 0;
        while (i < length && bits[i] === previous[i]) ++i;
        if (i === length) return;
      }
      send.call(this, gl, values, textures);
      previous.set(bits);
      valid = true;
    };
  }
}
