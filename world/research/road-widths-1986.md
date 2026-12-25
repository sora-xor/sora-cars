# Road widths and lanes in 1986

The [road section table](../../src/game/road-sections.ts) gives each stretch's dimensions and starting
distance in metres. Street circuits use one lap. Arcade distances run continuously through all three laps.
**Paved width** spans the road between kerbs or outer edges, including shoulders, stopping strips
and any central reservation. **Running width** covers only the traffic lanes, summed across both
directions. A single lane in the table means no centre line. It can be a shared road or a one-way street.

These dimensions apply to local practice and story races across all eight roads, with stock
or upgraded cars. The Equal Cars switch changes the cars alone. Live races, native physics
and earlier replays retain their original road edges. Markings fit the available width in each mode.
The central strips and space for trams remain traversable in the game.

These are reconstructions. The [1985 road census](https://ndlsearch.ndl.go.jp/books/R100000002-I000001872195)
is catalogued on paper. Where period records leave gaps, the estimates use aerial photos, local histories
and later road censuses. In the latter, 車道幅員 counts the running lanes, 車道部幅員 includes shoulders
and medians, and 道路部幅員 also includes footways. Census sections can span several different streets.

## Street routes

### [Tokyo](routes/tokyo-1986.md)

The [1984–86 GSI aerials](https://maps.gsi.go.jp/development/ichiran.html#gazo3) resolve roughly a metre
per pixel at zoom 17. They distinguish broad avenues from local roads, but shadows, traffic and trees
obscure individual stripes. The course centreline differs from real streets by up to 220 m, so the
comparison follows named junctions. The figures below use the [2010](https://www.mlit.go.jp/road/census/h22-1/data/csv/kasyo13.csv)
and [2021](https://www.mlit.go.jp/road/census/r3/data/csv/kasyo13.csv) Tokyo census tables as checks.

| Stretch | Evidence and interpretation |
| --- | --- |
| [Yasukuni-dōri](https://cyberjapandata.gsi.go.jp/xyz/gazo3/17/116417/51606.jpg) across the start | Six lanes in 13403020090 and 13403020100. The profile allows 19.5 m of running lanes within 22 m. |
| [Uchibori west](https://cyberjapandata.gsi.go.jp/xyz/gazo3/17/116415/51609.jpg) | Four lanes within 16 m north of the Daikanchō turn, six within 19 m towards Hanzōmon. The 2021 sections 13604010020 and 13604010010 show that split in lane counts. The 2010 table gives six throughout. |
| [Route 20](https://cyberjapandata.gsi.go.jp/xyz/gazo3/17/116415/51613.jpg) and [Sakurada-dōri](https://cyberjapandata.gsi.go.jp/xyz/gazo3/17/116418/51615.jpg) | Eight lanes on each, with 22.75 and 22 m of running width respectively in 13300200030 and 13300010130. The intervening [Diet frontage](https://cyberjapandata.gsi.go.jp/xyz/gazo3/17/116416/51615.jpg) is estimated at four lanes within 14 m. |
| [Hibiya](https://cyberjapandata.gsi.go.jp/xyz/gazo3/17/116421/51615.jpg) and the return | Six lanes simplify the later asymmetric seven in 13300010080–13300010120. Estimates keep [Ōtemachi](https://cyberjapandata.gsi.go.jp/xyz/gazo3/17/116421/51610.jpg) broad, then step down to four lanes around Takebashi and [Kanda](https://cyberjapandata.gsi.go.jp/xyz/gazo3/17/116419/51607.jpg). |

### [Kyoto](routes/kyoto-1986.md)

[Kyoto City's cross-section](https://www.city.kyoto.lg.jp/tokei/cmsfiles/contents/0000147/147523/3.pdf#page=16)
shows Shijō's four lanes within 15 m before the [2015 narrowing](https://www.city.kyoto.lg.jp/kensetu/page/0000191438.html).
Each direction has a 3.4 m and a 3.25 m lane, with 0.7 m at the centre and 0.5 m at each edge.
On Karasuma, [MLIT's later drawing](https://www.kkr.mlit.go.jp/kyoto/project/kyougikaiiinkai/hokousyajitensya/grt3670000002q2j-att/07_shiryou4.pdf)
supports four lanes within 20.3 m. [Horikawa's six lanes](https://www.city.kyoto.lg.jp/sogo/page/0000235055.html)
are also a later reference. The 24 m span there is estimated. On Sanjō towards Keage, two traffic lanes
flank the Keishin double track. The 6 m track space and the lane count beside it are estimates.

### [Nara](routes/nara-1986.md)

[Nara Prefectural Library](https://www.library.pref.nara.jp/supporter/naraweb/sanjoutoori.html) dates
eastbound operation on Sanjō to 1965. From 155 to 1,045 m the estimate allows a single 3.5 m lane
within 6 m. The [1984–86 aerial](https://maps.gsi.go.jp/#17/34.6905/135.8360/&base=gazo3&ls=gazo3&disp=1)
and 1983 map support the narrow Tōdai-ji approach. Its 5 m shared road and the two 3 m lanes on the
6.6 m Wakakusa climb are estimates. Public access beside the temple in 1986 remains uncertain.

### [Aizu-Wakamatsu](routes/aizu-wakamatsu-1986.md)

The 1974–78 aerials and 1988 map bracket the route. The [2021 Fukushima census](https://www.mlit.go.jp/road/census/r3/data/csv/kasyo07.csv)
gives two lanes on Nanokamachi (7302520050, 6 m within 7 m), prefectural road 59 (7400590010,
5.5 m within 6.5 m) and Jōnan (7602110010, 7 m within 9 m). The longer Route 118 section 7301180630
has three lanes. The moat stretch uses an estimated two within 10 m based on local mapping.
Ōmachi's one-way status in 1986 is uncertain. The final forest road is modelled at 3 m wide
and mapped today as narrower still. Its period surface and public access are unknown.

### [Second Irohazaka](routes/irohazaka-1986.md)

The [Japan Society of Civil Engineers](https://www.jsce.or.jp/branch/kanto/04_isan/r2/r2_2.html)
dates the uphill road to 1965. The [2021 Tochigi census](https://www.mlit.go.jp/road/census/r3/data/csv/kasyo09.csv)
gives two lanes totalling 7 m within 8 m on section 9301200070. The 1974–78 aerials fit that
interpretation. Exact striping and the traffic direction at the final car park approach are uncertain.

The [bridge inventory](routes/irohazaka-1986.md#bridge-inventory-update) gives 8.0 m for
Ōya-bashi and 7.3 m for Chichinoki-bashi. At Chichinoki the reconstruction assigns the
remaining 0.35 m per side to a driveable concrete gutter. The painted lanes stay 3.5 m wide.
The 1986 split between asphalt and drainage is unknown.

## Arcade routes

| Course | Evidence and interpretation |
| --- | --- |
| [Hakone](arcade/hakone-route-1.md) | [Kanagawa's bypass assessment](https://www.pref.kanagawa.jp/documents/50140/21.pdf#page=2) records a 5.8 m road through Kanrei-dōmon. The 620–765 m section includes the approaches. The one-way uphill lane on Asahi-bashi and the other two-lane stretches use estimated paved widths of 7–9 m. |
| [Yokohama](arcade/yokohama-waterfront.md) | GSI aerials [before](https://maps.gsi.go.jp/#17/35.4522/139.6408/&base=gazo1&ls=gazo1&disp=1) and [after](https://maps.gsi.go.jp/#17/35.4522/139.6408/&base=gazo4&ls=gazo4&disp=1) 1986 identify the Shinkō truck road and bridge approaches. All widths are estimates. Two lanes fit within 8–10 m around the piers and four within 15–16 m on the main roads. |
| [Nikkō](arcade/nikko-route-119-120.md) | [Tochigi's main street drawings](https://www.pref.tochigi.lg.jp/h02/pref/jigyouhyouka/documents/20231219094720.pdf) support 10 m between footways, with two running lanes totalling 6.5 m. A [1969 government reply](https://www.sangiin.go.jp/japanese/joho1/kousei/syuisyo/061/touh/t061005.htm) records the 5.7 m pinch by Tarō-sugi. The 7–8 m stretches beyond the bridge are estimates. |
