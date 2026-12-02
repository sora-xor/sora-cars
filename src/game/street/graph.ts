import { streetHeadingAt, streetIntervalAt, streetSampleAt, type CompiledStreetTrack, type StreetSample } from './track';

/** Local native-authored draft arithmetic. This is not verifier admission. */
export const STREET_GRAPH_DOMAIN = 'sora-cars.street-arithmetic.v1';
const LIMIT = 2 ** 50;
const MAX_NODES = 131_072;
const MAX_PORTS = 1_024;
type Bounds = { readonly low: number; readonly high: number };
export type StreetGraphGeometryField = 'heading' | 'half_width' | 'interval_turn' | 'interval_span';
export type StreetGraphNode = Bounds & (
  | { readonly op: 'input'; readonly input: number }
  | { readonly op: 'constant'; readonly value: number }
  | { readonly op: 'add' | 'subtract' | 'multiply' | 'divide' | 'less' | 'equal'; readonly a: number; readonly b: number }
  | { readonly op: 'remainder'; readonly a: number; readonly divisor: number }
  | { readonly op: 'select'; readonly condition: number; readonly yes: number; readonly no: number }
  | { readonly op: 'geometry'; readonly field: StreetGraphGeometryField; readonly progress: number }
);
export interface StreetGraphPort { readonly name: string; readonly node: number }
export interface StreetGraph {
  readonly version: 1;
  readonly domain: typeof STREET_GRAPH_DOMAIN;
  readonly geometryLookup: 'unqualified';
  readonly inputs: readonly StreetGraphPort[];
  readonly nodes: readonly StreetGraphNode[];
  readonly outputs: readonly StreetGraphPort[];
}
export type StreetGraphExecutor = (inputs: readonly number[]) => Readonly<Record<string, number>>;

const geometryBounds: Readonly<Record<StreetGraphGeometryField, readonly [number, number]>> = {
  heading: [-210_000_000, 210_000_000], half_width: [2_500, 12_000],
  interval_turn: [-499_999, 499_999], interval_span: [4_900, 5_000],
};
const fail = (message: string): never => { throw new RangeError(`Street graph: ${message}`); };

function record(value: unknown, keys: readonly string[], label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) return fail(`${label} must be a JSON object`);
  let matched = 0, valid = true;
  for (const key of Reflect.ownKeys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || typeof key !== 'string') continue;
    if (keys.includes(key)) matched++;
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) valid = false;
  }
  // Recheck the key count after reading descriptors, which can invoke a proxy trap.
  if (Reflect.ownKeys(value).length !== keys.length || matched !== keys.length || !valid) return fail(`${label} has invalid fields`);
  return value as Record<string, unknown>;
}

function array(value: unknown, maximum: number, label: string): readonly unknown[] {
  if (!Array.isArray(value) || value.length > maximum) return fail(`${label} must be a bounded JSON array`);
  const descriptors = Object.getOwnPropertyDescriptors(value);
  if (Reflect.ownKeys(value).length !== value.length + 1
    || Array.from({ length: value.length }, (_, i) => descriptors[String(i)])
      .some(d => !d || !d.enumerable || !Object.hasOwn(d, 'value'))) return fail(`${label} must be a dense JSON array`);
  return value;
}

function integer(value: unknown, low: number, high: number, label: string | number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < low || value > high) {
    const location = typeof label === 'number' ? `node ${label}` : label;
    return fail(`${location} is outside integer bounds`);
  }
  return value === 0 ? 0 : value;
}

function bounds(value: Record<string, unknown>, label: string): Bounds {
  const low = integer(value.low, -LIMIT + 1, LIMIT - 1, `${label}.low`);
  const high = integer(value.high, low, LIMIT - 1, `${label}.high`);
  return { low, high };
}

function name(value: unknown): string {
  // Rust String contains Unicode scalar values, never lone UTF-16 surrogates.
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value)) return fail('invalid port name');
  const bytes = new TextEncoder().encode(value).length;
  if (bytes < 1 || bytes > 96) return fail('port name must be 1–96 UTF-8 bytes');
  return value;
}

/** Capture only the geometry consumed by the graph. The checks mirror
 * StreetGeometry::new; historical alignment and proof membership remain open.
 */
function snapshotTrack(track: CompiledStreetTrack): CompiledStreetTrack {
  if (!track || typeof track !== 'object') return fail('missing street geometry');
  const topology = track.topology;
  if (topology !== 'circuit' && topology !== 'sprint') return fail('invalid geometry topology');
  const lengthMm = integer(track.lengthMm, 500_000, 20_000_000, 'geometry length');
  const rawSamples = array(track.samples, 4_001, 'geometry samples');
  if (rawSamples.length !== Math.ceil(lengthMm / 5_000) + 1) return fail('invalid geometry sample count');
  const fields = ['progressMm', 'eastMm', 'northMm', 'elevationMm', 'halfWidthMm', 'headingMicroturn', 'turnPerMetre', 'sector'] as const;
  const samples = rawSamples.map((raw, i): StreetSample => {
    const row = record(raw, fields, `geometry sample ${i}`);
    const expected = i === rawSamples.length - 1 ? lengthMm
      : Math.floor((i * lengthMm + Math.floor((rawSamples.length - 1) / 2)) / (rawSamples.length - 1));
    return Object.freeze({
      progressMm: integer(row.progressMm, expected, expected, 'geometry station'),
      eastMm: integer(row.eastMm, -15_000_000, 15_000_000, 'geometry east'),
      northMm: integer(row.northMm, -15_000_000, 15_000_000, 'geometry north'),
      elevationMm: integer(row.elevationMm, -100_000, 4_000_000, 'geometry elevation'),
      halfWidthMm: integer(row.halfWidthMm, 2_500, 12_000, 'geometry width'),
      headingMicroturn: integer(row.headingMicroturn, -2_000_000, 2_000_000, 'geometry heading'),
      turnPerMetre: integer(row.turnPerMetre, -40_000, 40_000, 'geometry curvature'),
      sector: integer(row.sector, 0, 31, 'geometry sector'),
    });
  });
  const first = samples[0]!, last = samples.at(-1)!;
  if (topology === 'circuit') {
    if (Math.abs(last.headingMicroturn - first.headingMicroturn) !== 1_000_000
      || (['eastMm', 'northMm', 'elevationMm', 'halfWidthMm', 'turnPerMetre', 'sector'] as const)
        .some(field => first[field] !== last[field])) return fail('invalid circuit endpoint');
  } else {
    const east = last.eastMm - first.eastMm, north = last.northMm - first.northMm;
    if (east * east + north * north < 25_000_000 || first.turnPerMetre !== 0 || last.turnPerMetre !== 0
      || last.headingMicroturn !== samples.at(-2)!.headingMicroturn) return fail('invalid sprint endpoint');
  }
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]!, b = samples[i]!;
    if (Math.abs(b.headingMicroturn - a.headingMicroturn) >= 500_000
      || a.eastMm === b.eastMm && a.northMm === b.northMm) return fail('invalid geometry interval');
    if (Math.abs(b.headingMicroturn - a.headingMicroturn) * Math.max(a.halfWidthMm, b.halfWidthMm) * 1_000
      > 79_000_000 * (b.progressMm - a.progressMm)) return fail('geometry turn exceeds the shared interval bound');
  }
  // Metadata is intentionally absent: no graph operation consumes an identity,
  // soundtrack or qualification claim. Frozen numbers are the entire input.
  return Object.freeze({ topology, lengthMm, samples: Object.freeze(samples) }) as CompiledStreetTrack;
}

function snapshotGraph(graph: StreetGraph): StreetGraph {
  const source = record(graph, ['version', 'domain', 'geometryLookup', 'inputs', 'nodes', 'outputs'], 'graph');
  if (source.version !== 1 || source.domain !== STREET_GRAPH_DOMAIN || source.geometryLookup !== 'unqualified') return fail('unsupported graph domain or qualification');
  const rawNodes = array(source.nodes, MAX_NODES, 'nodes');
  const rawInputs = array(source.inputs, MAX_PORTS, 'inputs');
  const rawOutputs = array(source.outputs, MAX_PORTS, 'outputs');
  const nodes: StreetGraphNode[] = [];
  const ref = (value: unknown, index: number) => integer(value, 0, index - 1, 'backward node reference');
  const common = ['op', 'low', 'high'];
  const fields = {
    input: [...common, 'input'], constant: [...common, 'value'], binary: [...common, 'a', 'b'],
    remainder: [...common, 'a', 'divisor'], select: [...common, 'condition', 'yes', 'no'], geometry: [...common, 'field', 'progress'],
  };
  for (let index = 0; index < rawNodes.length; index++) {
    const raw = rawNodes[index];
    if (!raw || typeof raw !== 'object' || !Object.hasOwn(raw, 'op')) return fail('node must declare an op');
    const descriptor = Object.getOwnPropertyDescriptor(raw, 'op');
    if (!descriptor || !Object.hasOwn(descriptor, 'value')) return fail('node op must be data');
    const op: unknown = descriptor.value;
    let node: StreetGraphNode;
    switch (op) {
      case 'input': {
        const value = record(raw, fields.input, `node ${index}`);
        node = { op, ...bounds(value, `node ${index}`), input: integer(value.input, 0, rawInputs.length - 1, 'input index') };
        break;
      }
      case 'constant': {
        const value = record(raw, fields.constant, `node ${index}`), range = bounds(value, `node ${index}`);
        if (range.low !== range.high || range.low !== value.value) return fail('constant requires canonical singleton bounds');
        node = { op, ...range, value: integer(value.value, range.low, range.high, 'constant') };
        break;
      }
      case 'add': case 'subtract': case 'multiply': case 'divide': case 'less': case 'equal': {
        const value = record(raw, fields.binary, `node ${index}`), a = ref(value.a, index), b = ref(value.b, index);
        if (op === 'divide' && nodes[b]!.low <= 0) return fail('division requires a strictly positive denominator range');
        node = { op, ...bounds(value, `node ${index}`), a, b };
        break;
      }
      case 'remainder': {
        const value = record(raw, fields.remainder, `node ${index}`), a = ref(value.a, index);
        if (nodes[a]!.low < 0) return fail('remainder requires a nonnegative operand range');
        node = { op, ...bounds(value, `node ${index}`), a, divisor: integer(value.divisor, 1, LIMIT - 1, 'remainder divisor') };
        break;
      }
      case 'select': {
        const value = record(raw, fields.select, `node ${index}`);
        const condition = ref(value.condition, index), yes = ref(value.yes, index), no = ref(value.no, index);
        if (nodes[condition]!.low < 0 || nodes[condition]!.high > 1) return fail('select requires a Boolean condition range');
        node = { op, ...bounds(value, `node ${index}`), condition, yes, no };
        break;
      }
      case 'geometry': {
        const value = record(raw, fields.geometry, `node ${index}`), progress = ref(value.progress, index);
        if (typeof value.field !== 'string' || !Object.hasOwn(geometryBounds, value.field)) return fail('unknown geometry field');
        if (nodes[progress]!.low < -100_000_000 || nodes[progress]!.high > 100_000_000) return fail('geometry progress range exceeds shared bounds');
        const field = value.field as StreetGraphGeometryField;
        const range = bounds(value, `node ${index}`), [low, high] = geometryBounds[field];
        if (range.low !== low || range.high !== high) return fail('geometry requires canonical field bounds');
        node = { op, ...range, field, progress };
        break;
      }
      default: return fail('unknown node operation');
    }
    nodes.push(Object.freeze(node));
  }
  const ports = (raw: readonly unknown[], label: string): readonly StreetGraphPort[] => {
    const names = new Set<string>();
    return Object.freeze(raw.map((port, index) => {
      const value = record(port, ['name', 'node'], `${label} ${index}`), portName = name(value.name);
      if (names.has(portName)) return fail(`duplicate ${label} name`);
      names.add(portName);
      return Object.freeze({ name: portName, node: integer(value.node, 0, nodes.length - 1, `${label} reference`) });
    }));
  };
  const inputs = ports(rawInputs, 'input'), outputs = ports(rawOutputs, 'output');
  for (let i = 0; i < inputs.length; i++) {
    const node = nodes[inputs[i]!.node]!;
    if (node.op !== 'input' || node.input !== i) return fail('input ports must match declared input nodes');
  }
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i]!;
    if (node.op === 'input' && inputs[node.input]?.node !== i) return fail('every input node must be listed exactly once');
  }
  return Object.freeze({ version: 1, domain: STREET_GRAPH_DOMAIN, geometryLookup: 'unqualified', inputs, nodes: Object.freeze(nodes), outputs });
}

const opcode = {
  input: 0, constant: 1, add: 2, subtract: 3, multiply: 4, divide: 5,
  less: 6, equal: 7, remainder: 8, select: 9, geometry: 10,
} as const satisfies Record<StreetGraphNode['op'], number>;
const geometryFields = ['heading', 'half_width', 'interval_turn', 'interval_span'] as const;

/** Allocate value slots by walking the dataflow backwards. Outputs stay live through the
 * end. At a node's definition its slot becomes available to its operands, since forward
 * evaluation reads every operand before writing the result. */
function compileNodes(nodes: readonly StreetGraphNode[], outputs: readonly StreetGraphPort[]) {
  const count = nodes.length, slots = new Int32Array(count).fill(-1), free: number[] = [];
  const command = new Uint32Array(count), a = new Uint32Array(count), b = new Uint32Array(count), c = new Uint32Array(count);
  const low = new Float64Array(count), high = new Float64Array(count), divisors: number[] = [];
  let slotCount = 0;
  const slotFor = (source: number): number => {
    if (slots[source]! < 0) slots[source] = free.pop() ?? slotCount++;
    return slots[source]!;
  };
  const outputSlots = outputs.map(output => slotFor(output.node));
  for (let i = count - 1; i >= 0; i--) {
    const node = nodes[i]!, destination = slotFor(i);
    free.push(destination);
    command[i] = destination * 16 + opcode[node.op];
    low[i] = node.low; high[i] = node.high;
    switch (node.op) {
      case 'constant': break; // Its validated singleton bound is the value.
      case 'input': a[i] = node.input; break;
      case 'remainder': a[i] = slotFor(node.a); b[i] = divisors.length; divisors.push(node.divisor); break;
      case 'select': a[i] = slotFor(node.condition); b[i] = slotFor(node.yes); c[i] = slotFor(node.no); break;
      case 'geometry': a[i] = slotFor(node.progress); b[i] = geometryFields.indexOf(node.field); break;
      default: a[i] = slotFor(node.a); b[i] = slotFor(node.b); break;
    }
  }
  // Four bits of the command hold the opcode. Keep wide columns when a slot or literal
  // reference would exceed a 16-bit word. Remainder literal values retain their full precision.
  const narrow = slotCount <= 4096 && divisors.length <= 65536;
  const pack = (column: Uint32Array) => narrow ? new Uint16Array(column) : column;
  return { command: pack(command), a: pack(a), b: pack(b), c: pack(c), outputSlots, slotCount, low, high, divisors };
}

type Program = ReturnType<typeof compileNodes>;
function compileEvaluator(tape: Pick<Program, 'command' | 'a' | 'b' | 'c' | 'low' | 'high'>, geometry: CompiledStreetTrack, divisors: readonly number[], start: number) {
  const { command, a, b, c, low, high } = tape;
  return (checkedInputs: readonly number[], values: Float64Array) => {
    for (let i = 0; i < command.length; i++) {
      const instruction = command[i]!, left = a[i]!, right = b[i]!;
      let value: number;
      // The schema constrains divide, remainder and select operands. Each referenced
      // node has already passed its declared bounds before this instruction runs.
      switch (instruction & 15) {
        case opcode.input: value = integer(checkedInputs[left], low[i]!, high[i]!, start + i); break;
        case opcode.constant: value = low[i]!; break;
        case opcode.add: value = values[left]! + values[right]!; break;
        case opcode.subtract: value = values[left]! - values[right]!; break;
        // Multiplication and truncating division can produce negative zero.
        case opcode.multiply: value = values[left]! * values[right]! + 0; break;
        case opcode.divide: {
          const denominator = values[right]!;
          value = Math.trunc(values[left]! / denominator) + 0; break;
        }
        case opcode.less: value = Number(values[left]! < values[right]!); break;
        case opcode.equal: value = Number(values[left]! === values[right]!); break;
        case opcode.remainder: {
          const operand = values[left]!;
          value = operand % divisors[right]!; break;
        }
        case opcode.select: {
          const condition = values[left]!;
          value = values[condition === 1 ? right : c[i]!]!; break;
        }
        case opcode.geometry: {
          const progress = values[left]!, field = geometryFields[right]!;
          if (field === 'heading') value = streetHeadingAt(geometry, progress);
          else if (field === 'half_width') value = streetSampleAt(geometry, progress).halfWidthMm;
          else {
            const [start, end] = streetIntervalAt(geometry, progress);
            value = field === 'interval_turn' ? end.headingMicroturn - start.headingMicroturn : end.progressMm - start.progressMm;
          }
          const [min, max] = geometryBounds[field];
          value = integer(value, min, max, `geometry ${field}`);
          break;
        }
        default: return fail('unknown node operation');
      }
      // Validated operands are integers. Division truncates and its divisor is positive.
      // Every allowed interval fits strictly inside ±2^50, so any product that exceeds
      // exact integer precision is also outside the declared interval.
      if (!(value >= low[i]! && value <= high[i]!)) return fail(`node ${start + i} is outside integer bounds`);
      values[instruction >>> 4] = value;
    }
  };
}

const BLOCK_NODES = 512;

/** An input-free block is a pure function of the slots it reads before writing them.
 * Keep only those inputs and the writes read by later blocks or graph outputs. */
function compileBlocks(program: Program, geometry: CompiledStreetTrack) {
  const { command, a, b, c, slotCount, outputSlots } = program;
  const blocks = Array.from({ length: Math.ceil(command.length / BLOCK_NODES) }, () => ({
    inputs: new Set<number>(), outputs: new Set<number>(), readsPort: false,
  }));
  const writer = new Int32Array(slotCount).fill(-1);
  for (let block = 0; block < blocks.length; block++) {
    const info = blocks[block]!;
    const read = (slot: number) => {
      const from = writer[slot]!;
      if (from !== block) { info.inputs.add(slot); blocks[from]!.outputs.add(slot); }
    };
    const end = Math.min((block + 1) * BLOCK_NODES, command.length);
    for (let i = block * BLOCK_NODES; i < end; i++) {
      const instruction = command[i]!;
      switch (instruction & 15) {
        case opcode.input: info.readsPort = true; break;
        case opcode.constant: break;
        case opcode.remainder: case opcode.geometry: read(a[i]!); break;
        case opcode.select: read(a[i]!); read(b[i]!); read(c[i]!); break;
        default: read(a[i]!); read(b[i]!); break;
      }
      writer[instruction >>> 4] = block;
    }
  }
  for (const slot of outputSlots) blocks[writer[slot]!]!.outputs.add(slot);
  return blocks.map((info, index) => {
    const start = index * BLOCK_NODES, end = start + BLOCK_NODES;
    const slice = {
      command: command.subarray(start, end), a: a.subarray(start, end), b: b.subarray(start, end), c: c.subarray(start, end),
      low: program.low.subarray(start, end), high: program.high.subarray(start, end),
    };
    const evaluate = compileEvaluator(slice, geometry, program.divisors, start);
    // A checked input array can have observable reads, including nested executions.
    if (info.readsPort) return evaluate;
    const inputs = Uint32Array.from(info.inputs), outputs = Uint32Array.from(info.outputs);
    const previous = new Float64Array(inputs.length), saved = new Float64Array(outputs.length);
    let valid = false;
    return (checkedInputs: readonly number[], values: Float64Array) => {
      if (valid) {
        let j = 0;
        while (j < inputs.length && values[inputs[j]!] === previous[j]) j++;
        if (j === inputs.length) {
          for (let k = 0; k < outputs.length; k++) values[outputs[k]!] = saved[k]!;
          return;
        }
      }
      valid = false;
      for (let j = 0; j < inputs.length; j++) previous[j] = values[inputs[j]!]!;
      evaluate(checkedInputs, values);
      for (let j = 0; j < outputs.length; j++) saved[j] = values[outputs[j]!]!;
      valid = true;
    };
  });
}

/** Validate and capture a graph/geometry pair once. Every node must pass its range
 * in declaration order, including unused and unselected operands. An input-free block
 * can reuse its checked results when all of its incoming slot values match exactly.
 */
export function createStreetGraphExecutor(graph: StreetGraph, track: CompiledStreetTrack): StreetGraphExecutor {
  const { nodes, inputs: ports, outputs } = snapshotGraph(graph);
  const geometry = snapshotTrack(track);
  const program = compileNodes(nodes, outputs);
  const { command, outputSlots, slotCount, low, high, divisors } = program;
  const evaluate = compileEvaluator(program, geometry, divisors, 0);
  // A large race graph often changes only its clock as the field settles. Compare
  // block operands only on quiet frames. These thresholds affect scheduling alone.
  const previousInputs = command.length >= 8192 ? new Float64Array(ports.length).fill(NaN) : null;
  let blocks: ReturnType<typeof compileBlocks> | undefined;
  // Reuse one value buffer. Nested calls borrow their own active buffer, and every
  // backward reference reads a value the current call has already checked and written.
  let spare: Float64Array | undefined;
  return (inputs: readonly number[]) => {
    const rawInputs = array(inputs, MAX_PORTS, 'execution inputs');
    if (rawInputs.length !== ports.length) return fail('execution input count mismatch');
    let changes = 0;
    const checkedInputs = rawInputs.map((value, i) => {
      const node = ports[i]!.node;
      const input = integer(value, low[node]!, high[node]!, `input ${i}`);
      if (previousInputs && previousInputs[i] !== input) { previousInputs[i] = input; changes++; }
      return input;
    });
    const values = spare ?? new Float64Array(slotCount);
    spare = undefined;
    try {
      if (previousInputs && changes <= 2) {
        blocks ??= compileBlocks(program, geometry);
        for (const block of blocks) block(checkedInputs, values);
      } else evaluate(checkedInputs, values);
      // fromEntries preserves even __proto__ as an own data property.
      return Object.freeze(Object.fromEntries(outputs.map((output, i) => [output.name, values[outputSlots[i]!]!]))) as Readonly<Record<string, number>>;
    } finally {
      spare = values;
    }
  };
}
