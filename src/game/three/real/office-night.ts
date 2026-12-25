/** Distant offices, measured in structural bays and floors. Use coverage
 * across the entire pixel for repetitive detail. A floor can start a few
 * pixels high and become a fraction of a pixel on the next bend. */
export const OFFICE_NIGHT = /* glsl */ `
  float officeBand(float p, float size) {
    return floor(p) * size + clamp(fract(p) - .5 + .5 * size, 0., size);
  }
  float officeStrip(float p, float size, float footprint) {
    return (officeBand(p + .5 * footprint, size) -
            officeBand(p - .5 * footprint, size)) / footprint;
  }

  // Both cities use the same fittings. Each keeps its own tenancy, lights,
  // weather and exposure. Adjacent suites share the fluorescent ceiling
  // raft. A shut blind glows more softly than an exposed tube behind glass.
  void offices(vec2 p, vec2 fw, float building, float row, float suite,
               float room, float height, float glass, inout vec3 wallPaint,
               inout vec3 emission) {
    float resolved = 1. - smoothstep(.17,.69,max(fw.x,fw.y));
    float y = fract(p.y) - .5;
    float divider = officeStrip(p.x+.5,.067,fw.x);
    float reveal = officeStrip(p.y-.5*height, .058, fw.y);
    float tube = officeStrip(p.y-.29*height, .068, fw.y);
    float pillar = officeStrip(p.x + .5, .21, fw.x);
    // Early curtain walls have a long band of glass behind slender
    // anodised frames. Older masonry has narrower windows in pairs.
    float broad = step(.56,building);
    float frame = mix(divider,pillar,broad);
    float bronzed = smoothstep(.52,.85,suite);
    float fin = officeStrip(p.x*(2.+broad), .094, fw.x*(2.+broad));
    float drop = mix(.43,-.26,room*room);
    float linen = smoothstep(-.5*fw.y,.5*fw.y, y - height*drop);
    float chair = 1.-smoothstep(-.33*height-fw.y,-.33*height+fw.y,y);
    float desk = chair * smoothstep(.33,.83,suite);
    // Near the top edge, tubes pick out a strip of ceiling. The blind
    // obscures that strip, keeping a softer amber glow on the lower slats.
    vec3 cover = mix(vec3(1.),vec3(.68,.58,.47),linen);
    vec3 office = cover * (1.+1.95*tube-.6*desk) * (1.-.72*fin);
    emission *= mix(vec3(.97),office,resolved);

    // A narrow column of half-landings and fire doors belongs to the
    // stairwell. No changes to the underlying pane and floor layout.
    float core = floor(1. + building * 3.) + .5;
    float stairs = (1.-smoothstep(.52-fw.x*.5,.52+fw.x*.5,abs(p.x-core)))
      * smoothstep(.33,.42,building);
    float slit = officeStrip(p.x,.26,fw.x)*officeStrip(p.y+.36,.35,fw.y);
    vec3 lamp = mix(vec3(1.53,.68,.235),vec3(.58,.87,1.07),bronzed);
    float emergency = .08 + .64 * row;
    emission = mix(emission,lamp * slit * emergency,stairs*resolved);
    wallPaint *= 1. - .32*stairs - .24*reveal + .22*frame;
    // Warm uplight on the soffit above a lit suite, and cool reflections
    // on the aluminium uprights of the unlit ones.
    wallPaint += vec3(.009,.016,.024)*frame*resolved*(.37+.63*glass);
    emission += lamp * reveal * (.105*row + .075*suite) * resolved;
    emission *= smoothstep(-.1,.6,p.y);
  }
`;
