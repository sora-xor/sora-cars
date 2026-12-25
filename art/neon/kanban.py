"""Remaining kanji, kana and SORA letter bends. Coordinates run down the face."""
import runpy
from pathlib import Path

kana = runpy.run_path(str(Path(__file__).with_name('kana.py')))['kana']

# Nominal 20-unit bodies. Interrupted cross strokes and open backs on counters
# leave room to turn the glass back into the electrode housings.
BENDS = {
    '居': '3,12 1,19 / 3,10 3,1 18,1 18,5 4.8,5 / 5,9 19,9 / 11,6.3 11,11.6 / 5.5,18.8 5.5,13 17.6,13 17.6,18.8 7,18.8',
    '酒': '1,2 3,4 / 1,8 3,9 / 1,18 3.5,13 / 5,1 19,1 / 6,18 6,5 18,5 18,18 7.5,18 / 10,2.1 10,8 8,11 / 14,2.1 14,9 16.6,9 / 8,14 16,14',
    '屋': '1,19 3,12 3,1 18,1 18,4 5,4 / 5,7 19,7 / 10,8 7,11.5 17,11 15.5,9 / 6,14.5 17,14.5 / 12,12.3 12,17 / 4.5,18.4 19,18.4',
    '焼': '4,1 4,12 1,19 / 1,5 1.3,10 / 7,5 5,8 / 5,13 7,16 / 8,4 19,4 / 13,1 13,7.6 / 7,8 19,8 / 9.5,6 9.5,11 / 17,6 17,11 / 7,12 19,12 / 11,13 10,16 7.5,19 / 14.8,13 14.8,18.6 18.7,18.6 19,16.6',
    '肉': '2,19 2,4 18,4 18,19 15,19 / 10,1 9.4,6 5,10 / 10.6,6 15,10 / 10.2,10 8.8,13.5 5,16.6 / 10.5,12.5 15,16',
    '麻': '11,0 12,1.7 / 1,19 3.2,12 3.2,3.4 19,3.4 / 5,8 11,8 / 8,5 8,19 / 7,10.5 4.1,15.6 / 9,10.4 11,13 / 12.5,8 19,8 / 15.5,5 15.5,19 / 14.3,10.5 11.1,17 / 16.7,10.5 19.6,16',
    '雀': '6.3,1 3,4.4 / 10,.3 10,5 8,5 / 14,1 18,4 / 15,3 9,7 1,9 / 7,7.5 2,14 / 5.7,11 5.7,19 / 11.5,7 13,9.4 / 7,10 18,10 / 7,12.8 17,12.8 / 7,15.6 17,15.6 / 7,18.6 19,18.6 / 12.5,10.8 12.5,17.5',
    '喫': '1,13 1,4 5,4 5,13 2.5,13 / 7,2 12,2 / 7,5 12,5 / 9.5,.4 9.5,8.5 / 6.5,9.6 12.1,8 / 13,2 19,2 18,9 16,9 / 15.5,3.5 15,6 13.5,9 / 6,12.7 19,12.7 / 12.6,10.4 11.8,15 9.4,17.5 5.5,19.3 / 13.4,14.5 15.3,17 19,19',
    '茶': '1,3 19,3 / 6,1 6,5 / 14,1 14,5 / 1,10.5 5,9 10,5.4 15,9 19,10.5 / 3,12 17,12 / 10,9 10,19 8,19 / 6,14.6 2,18 / 14,14.6 18,18',
    '中': '2,14 2,5 18,5 18,14 4,14 / 10,1 10,19',
    '古': '1,5 19,5 / 10,.5 10,10 / 4,18.5 4,11 16,11 16,18.5 6,18.5',
    'S': '18,3 14,1 6,1 2,4 2,7 6,10 14,10 18,13 18,16 14,19 6,19 2,17',
    'O': '8,1 5,1 2,5 2,15 6,19 14,19 18,15 18,5 15,1 10,1',
    'R': '2,19 2,1 14,1 18,4 18,8 14,11 5,11 / 10,12 18,19',
    'A': '1,19 8,1 12,1 19,19 / 5,13 15,13',
}


def character(t, char, colour, x, y, w, h, vertical=False):
    if char == 'ー' and vertical:
        t(colour, [(x+w*.5, y+4), (x+w*.5, y+h-4)])
    elif char in BENDS:
        for stroke in BENDS[char].split(' / '):
            points = []
            for pair in stroke.split():
                u, v = map(float, pair.split(','))
                points.append((x+u*w/20, y+v*h/20))
            t(colour, points)
    else:
        kana(t, char, colour, x, y, w, h)


def cabinet(text, colour, trim, tall):
    def design(t):
        if tall:
            pitch = min(104, 340 / len(text))
            for j, char in enumerate(text):
                h = min(80, pitch*.82)
                character(t, char, colour, 11, 200+pitch*(j-(len(text)-1)/2)-h/2, 78, h, True)
            for n in range(3):
                for y, s in ((7, 1), (393, -1)):
                    t(trim, [(26,y+s*n*8), (50,y+s*(n*8+4)), (74,y+s*n*8)], n+1)
            for x in (5.5,94.5):
                t(trim, [(x,35),(x,192)])
                t(trim, [(x,208),(x,365)])
        else:
            pitch = min(81, 184/len(text))
            for j, char in enumerate(text):
                w = pitch*.89
                h = min(68, pitch*1.25)
                character(t, char, colour, 100+pitch*(j-(len(text)-1)/2)-w/2, 50-h/2, w, h)
            for y, s in ((7,1),(93,-1)):
                t(trim, [(6,y+s*15),(6,y),(64,y)],1)
                t(trim, [(71,y),(129,y)],2)
                t(trim, [(136,y),(194,y),(194,y+s*15)],3)
            if len(text)==2:
                for x in (11,189):
                    t(trim, [(x,35),(x,65)])
    return design


def patterns():
    base = Path(__file__).resolve().parent
    h = runpy.run_path(str(base/'logos.py'))['HORIZONTAL']
    v = runpy.run_path(str(base/'kana.py'))['VERTICAL']
    wards = [('kissaten','喫茶','amber','mint'),('mahjong','麻雀','mint','coral'),
             ('yakiniku','焼肉','coral','amber'),('snack','スナック','pink','ice'),
             ('karaoke','カラオケ','lemon','red'),('pachinko','パチンコ','red','white'),
             ('ramen','ラーメン','amber','red'),('pub','パブ','red','ice'),('sora','SORA','red','white'),
             ('disco','ディスコ','pink','lemon'),('izakaya','居酒屋','amber','red'),('record','中古レコード','ice','pink')]
    for key, text, colour, trim in wards:
        h.setdefault(key, cabinet(text,colour,trim,False))
        v.setdefault(key, cabinet(text,colour,trim,True))
    wide = 'bar snack karaoke coffee game disco hotel sora club pub mahjong yakiniku pachinko live kissaten ramen'.split()
    tall = 'snack karaoke kissaten mahjong hotel pachinko ramen sora club disco yakiniku game pub izakaya video record'.split()
    return [('h-'+k, h[k]) for k in wide] + [('v-'+k, v[k]) for k in tall]
