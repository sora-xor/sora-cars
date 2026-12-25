/** Route 1, westbound. Metres beyond the left edge of pavement to the
 * near wall of the Hayakawa. The river bows away behind the shopping street,
 * then closes up to meet Asahi-bashi. See the Hakone route notes. */
const offsets = [
  [-100, 17], [-35, 18], [0, 24], [20, 27], [45, 30], [100, 32],
  [180, 40], [225, 62], [265, 78], [300, 86], [340, 62], [380, 38],
  [400, 25], [420, 18],
] as const;

export function yumotoBank(p: number): number {
  const i = offsets.findIndex(([at]) => at >= p);
  if (i < 0) return offsets[offsets.length - 1]![1];
  if (!i) return offsets[0][1];
  const [a, d] = offsets[i - 1]!, [b, e] = offsets[i]!;
  return d + (e - d) * (p - a) / (b - a);
}

export function yumotoGround(p: number, side: number) {
  const river = side > 0 && p >= -100 && p <= 465;
  return { flat: river || side < 0 && p < 140, edge: river ? yumotoBank(p) - .7 : Infinity };
}
