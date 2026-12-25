/**
 * Part the two lips of the flag bearer's portrait. The original 16-point
 * section still forms the upper lip and the corners. Five new vertices go
 * to the lower lip, so the same face texture moves with the jaw. Work in
 * bind space, with pattern.y holding the travel in metres at a full call.
 */
export function cheerMouth(face: number, firstTriangle: number, positions: number[], indices: number[],
  colors: number[], garment: number[], pattern: number[]) {
  const mouth = face + 5 * 16;
  const lip = (i: number) => mouth + (i + 16) % 16;
  const x = (v: number) => positions[v * 3]!, z = (v: number) => positions[v * 3 + 2]!;
  const width = x(lip(3));
  const arc = (v: number) => Math.max(0, 1 - (x(v) / width) ** 2);

  // The joint is near the ear. The chin comes down with the lower teeth
  // while the cheek above the mouth corners stays almost stationary.
  for (let v = face; v < mouth; v++) {
    const forward = Math.max(0, Math.min(1, (z(v) - .021) / .09));
    const chin = Math.min(1, (1.51 - positions[v * 3 + 1]!) / .028);
    pattern[3 * v + 1] = -.015 * forward * (chin + (1 - chin) * arc(v));
  }
  const lower = positions.length / 3;
  for (let i = -2; i <= 2; i++) {
    const v = lip(i), opening = arc(v);
    // The two peaks of the upper lip are more mobile than the short
    // centre below the philtrum. The lower lip follows a broader curve.
    const lift = Math.abs(i) === 1 ? .0039 : .0025;
    pattern[3 * v + 1] = lift * opening;
    pattern[3 * (v + 16) + 1] = .74 * lift * opening;
    pattern[3 * (v + 32) + 1] = .0008 * opening;
    positions[v * 3 + 1] += .00025 * opening;
    positions.push(x(v), 1.51 - .00025 * opening, z(v));
    colors.push(...colors.slice(3 * v, 3 * v + 3));
    garment.push(...garment.slice(4 * v, 4 * v + 4));
    pattern.push(0, -.0139 * opening ** .73, 0);
  }
  // Replace only the five edges of the lower strip. Reuse both original
  // corners, where the lips remain attached throughout the movement.
  const lowerLip = (i: number) => Math.abs(i) === 3 ? lip(i) : lower + i + 2;
  for (let k = firstTriangle + 4 * 16 * 6; k < firstTriangle + 5 * 16 * 6; k++) {
    const column = (indices[k]! - mouth + 8) % 16 - 8;
    if (indices[k]! >= mouth && Math.abs(column) <= 2) indices[k] = lowerLip(column);
  }

  // A recessed vault closes the view through the head at oblique angles.
  // The rim shares its exact coordinates and jaw weights with the skin.
  // Split the normals there so light from inside cannot wash out the lip.
  const vault = positions.length / 3;
  for (const [t, depth, red] of [[0, 0, .083], [.23, .014, .009], [.56, .017, .024],
    [.78, .011, .105], [1, 0, .14]] as const) {
    for (let i = -3; i <= 3; i++) {
      const top = lip(i), bottom = lowerLip(i);
      const y = positions[3 * top + 1]! * (1 - t) + positions[3 * bottom + 1]! * t;
      const weight = pattern[3 * top + 1]! * (1 - t) + pattern[3 * bottom + 1]! * t;
      positions.push(x(top), y, z(top) - depth);
      const tone = red * (.42 + .58 * arc(top));
      colors.push(tone, tone * .22, tone * .19);
      garment.push(0, .98, 2, 31);
      // Surface coordinates across the mouth and down the inside of
      // the jaw. Keep these distinct from the actual jaw displacement.
      pattern.push(t, weight, 0);
    }
  }
  for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) {
    const a = vault + row * 7 + i;
    indices.push(a, a + 7, a + 1, a + 7, a + 8, a + 1);
  }

  // A curved arcade, with the central incisors a little longer than the
  // lateral pair. The lip uncovers it as the jaw drops. Keep the enamel
  // shaded under the upper lip and at the canine end of each side.
  for (const side of [-1, 1]) {
    const teeth = positions.length / 3;
    for (const [u, length, light] of [[0, 3.1, .64], [1, 4, 1], [6.8, 3.9, 1], [8, 3, .63],
      [9.1, 3.4, .89], [13.5, 2.8, .83], [14.6, 2, .55], [18, 2.6, .55], [21, 1.4, .28]] as const) {
      for (const top of [false, true]) {
        const tone = (top ? .16 : .47) * light;
        positions.push(side * .001 * u, top ? 1.515 : 1.51 - length * .001, .1095 - .000027 * u * u);
        colors.push(tone, tone * .85, tone * .67);
        garment.push(0, .71, 2, 32);
        pattern.push(0, 0, 0);
      }
      const a = positions.length / 3 - 4;
      if (a >= teeth) {
        if (side > 0) indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        else indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  }
}
