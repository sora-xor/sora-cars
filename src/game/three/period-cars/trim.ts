import type { Tint } from '../../car-builds';
import type { ProceduralBody } from './bodies';

/** Window film: the glass's opacity and metalness (a gold mirror film reflects). */
export const TINT: Readonly<Record<Tint, readonly [number, number]>> = { stock: [0.36, 0], light: [0.56, 0], dark: [0.86, 0], gold: [0.8, 0.85] };

// Vinyl and instrument illumination follow the seat trim. Only the
// backlight changes behind the stencil, so all five cars share its print.
export const DASH_TRIM = {
  kakeru:   { pad: 0x3a3030, light: 0xffbe73 },
  hokuto:   { pad: 0x2e343f, light: 0xb4e9ff },
  mikazuki: { pad: 0x36313a, light: 0xffda9c },
  raimei:   { pad: 0x383533, light: 0xbaffe0 },
  hibari:   { pad: 0x293637, light: 0x90ffbe },
} satisfies Record<ProceduralBody, { pad: number; light: number }>;
