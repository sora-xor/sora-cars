import { line } from './story-dialogue';
import type { StoryChapter } from './story';

/** The day before the hearing. Aki drives while Daichi keeps the delivery slip. */
export const DELIVERY: StoryChapter = {
  id: 17, act: 3, route: 'yokohama-delivery-1986', art: 'scenes/bubble-dispatch-run.png',
  title: { ja: '茶碗はふたつ', en: 'Two places set' },
  place: { ja: '奈良から二日後・明け方　横浜の配達所 → 外ふ頭', en: 'Two days after Nara · Dawn · Yokohama depot → Outer quay' },
  synopsis: { ja: 'いつものパン便を、移転案の地図で走る。弟は二人分の箸を出した。', en: 'Daichi tries the proposed depot on his usual bread round. His brother sets out two pairs of chopsticks.' },
  dossier: { ja: 'パン便の旧経路は2.4キロ、外ふ頭経由は4.8キロ。外ふ頭の受付印は六時半。弟の始業時刻と同じだった。控えはダイチが説明会へ持っていく。', en: 'The bread round measured 2.4 km from the old depot and 4.8 km via the outer quay. The clerk stamped the slip at six thirty, when Daichi’s brother started work. Daichi keeps the carbon copy for the hearing.' },
  intro: [
    line('brother', '兄ちゃんの茶碗、大きいほうだっけ。……まあいいや。今日は僕が大盛り。', 'Was the big bowl yours? Never mind. Today I get the extra rice.', 'harbor', 'detail', undefined, { ja: '明け方・港の配達所の台所', en: 'DAWN · THE DEPOT KITCHEN' }),
    line('daichi', '味見の卵焼き、端っこ取っといて。', 'Save me the end piece of the omelette. Cook gets to taste the other one.'),
    line('brother', '六時半に交代だよ。いつもの便なら間に合うよね。', 'My shift starts at six thirty. You’ll be back if it’s the usual round, right?'),
    line('daichi', 'うん。……今日は地図が一枚多いけど。', 'Should be. They did give me an extra page of map today.'),
    line('aki', '昨日の伝票、二・四キロ。パン屋は同じ、積む数も同じね。', 'Yesterday’s slip says 2.4 kilometres. Same bakery, same number of crates.', 'harbor', 'wide', undefined, { ja: '出発前・横浜の配達所', en: 'BEFORE DEPARTURE · YOKOHAMA DEPOT' }),
    line('daichi', '変わるのは配達所。移転案だと、外ふ頭で受け取った印が要る。', 'They’ve moved the depot on this map. We need a receiving stamp at the outer quay.'),
    line('aki', '運転、私がしようか。カーボン紙、逆だよ。', 'Want me to drive? Your carbon paper is upside down.'),
    line('daichi', '助かる。トリップ、ゼロ。弟に頼まれた耳つきパン、つぶさないでね。', 'Thanks. Trip meter, zero. Easy on the bread. My brother asked for a heel.'),
  ],
  victory: [
    line('daichi', '四・八。伝票の端、押さえてて。下の一枚にも写るように。', 'Four point eight. Hold the corner flat so it goes through to the second sheet.', 'ledger', 'detail', undefined, { ja: '帰着・配達車の助手席', en: 'BACK AT THE DEPOT · PASSENGER SEAT' }),
    line('aki', '受付、六時半。あそこまでどんなに早く行っても、窓口が開くのは同じだね。', 'Stamped at six thirty. Even if we’d got there earlier, the window would have opened at the same time.'),
    line('daichi', '運転者の欄、書いて。控えは明日、僕が持ってく。', 'Sign the driver’s box. I’ll take the carbon to the hearing tomorrow.'),
    line('aki', '茶碗、二つとも洗ってある。', 'Both bowls are washed.', 'harbor', 'detail', undefined, { ja: '同じ朝・港の配達所の台所', en: 'THAT MORNING · THE DEPOT KITCHEN' }),
    line('daichi', '皿、ひっくり返してみて。……卵焼きの端っこだ。', 'Lift that saucer. The end of the omelette. He saved it.'),
    line('aki', 'パンの耳、包んどこうか。', 'Shall I wrap up his bread?'),
    line('daichi', 'うん。明日の朝は、僕が焼く。', 'Please. Tomorrow I’ll make the eggs.'),
  ],
};
