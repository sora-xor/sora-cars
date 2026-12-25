import { decodeModel } from './baked-model';

export async function komichiModel(name: string, signal: AbortSignal) {
  const response = await fetch(import.meta.env.BASE_URL + 'assets/models/komichi/' + name + '.glb', { signal });
  if (!response.ok) throw Error(name + '.glb: ' + response.status);
  const model = await decodeModel(await response.arrayBuffer());
  const attrs = model.attributes;
  if (!model.index || !attrs.position || ['normal', 'color', '_surface', '_finish'].some(k =>
    !attrs[k] || attrs[k]!.count !== attrs.position!.count || attrs[k]!.itemSize < 3)) {
    model.dispose();
    throw Error('Incomplete Komichi model ' + name);
  }
  return model;
}
