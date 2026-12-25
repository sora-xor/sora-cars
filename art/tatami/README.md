# 湯本の夕餉  ·  An evening in Yumoto

These two original sheets were made with the built-in image generation tool for the Real picture. The places and people are fictional interpretations of Japan in 1986. The images are not archival photographs. The two inputs are [the rooms prompt](prompt.txt) and [the guests prompt](guests-prompt.txt).

## Window interiors

The [interior sheet](inn-rooms-v1.png) contains four columns and three rows. The shader in [inn-rooms.ts](../../src/game/three/real/inn-rooms.ts) counts from the top left. The row boundaries fall at thirds of the 1024-pixel image, so even a minified sample needs a guard at each edge.

| | Left | Centre left | Centre right | Right |
|---|---|---|---|---|
| Top | Supper | Tea | Banquet | Lobby |
| Middle | Bedding | Front desk | Bar | Alcove |
| Bottom | Breakfast | Crafts | Coffee | Travel desk |

Clear glass has separate sash and room planes. The artwork follows the sightline behind the wooden frame. Oblique views meeting a side wall see crafts or a display alcove. The room choice comes from the window's world position. Shoji, solid slats and opaque fittings retain their own finishes. If the sheet cannot load, the older inn artwork still covers the openings.

## Balcony tables

The [guest sheet](guests-v1.png) contains four seated adult profiles in each of two rows. The first row has empty hands and each person in the second row has a cup. Alpha outside the clothing and hair lets the light behind each guest show through. The mesh in [yumoto-supper.ts](../../src/game/three/period-city/yumoto-supper.ts) bends each static profile over the shoulders and face. The guests share the paper-light draw. The two surfaces sit at different depths, with the cups, turned teapot, pendant and rails placed separately. A missing or incomplete cutout sheet leaves an empty table.

## Rebuild the runtime textures

Run the following commands from the project root using the WebP encoder. Both sheets are 1536 × 1024. The game uses their original alpha and orientation.

```sh
cwebp -m 6 -q 91 -sharp_yuv art/tatami/inn-rooms-v1.png -o public/assets/r27/city/inn-rooms-v1.webp
cwebp -m 6 -q 89 -alpha_q 95 -sharp_yuv art/tatami/guests-v1.png -o public/assets/r27/city/inn-guests-v1.webp
node_modules/.bin/tsx --test tests/real-picture-inn-rooms.test.ts tests/real-picture-yumoto-supper.test.ts
```
