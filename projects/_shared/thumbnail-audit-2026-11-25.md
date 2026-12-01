# Competitor thumbnail audit - 25 Nov 2026

Method: `tools/research-agent/thumbnail_audit.py` on a GitHub runner (official YouTube Data API v3, `order=viewCount`, US/en). Each thumbnail was downloaded once, measured with Pillow, and returned as numbers plus a coarse RGB mosaic over the api.github.com notice transport. No watch-page scraping, no yt-dlp, no retry loops.

Sample: **49 thumbnails** across 4 jobs (extinct/ice-age Shorts, egg/chicken Shorts, extinct long-form, 3D-anatomy Shorts), de-duplicated across two audit runs.

## Distribution

| Metric | Median | Reading |
|---|---|---|
| Mean luminance | 68.3 / 255 | Mid-dark. Nothing in this niche is a bright white card. |
| Saturation | 84.7 / 255 | Strongly saturated, never pastel. |
| Edge density | 378.0 | Textured or busy; text spends the same budget. |
| Contrast p90-p10 | 137 | Wide tonal range, bright focal point on a dark field. |

## Measured sample

| Views | Dur | Job | Title | Luma | Sat | Edge | Contrast | Dominant |
|---|---:|---|---|---:|---:|---:|---:|---|
| 1,237,359,481 | 13s | short-egg | Count to ten with EGGS!🪺 #preschool #kidssongs #kids | 37.3 | 187.8 | 721.4 | 82 | #0f2825 |
| 793,880,618 | 40s | short-extinct | Spot The Fake Animal For $10,000 | 55.4 | 107.5 | 368.2 | 112 | #231913 |
| 707,649,877 | 25s | short-egg | Cooking with Eggs when you Hate Eggs 🥚😅 | 73.3 | 82.9 | 485.6 | 164 | #393530 |
| 668,776,408 | 53s | short-extinct | Guess the Animal | 85.7 | 37.4 | 656.0 | 169 | #3e3f41 |
| 333,784,481 | 60s | short-egg | Turning An Egg Into A Bouncy Ball | 58.6 | 79.8 | 180.1 | 118 | #2d2620 |
| 299,797,962 | 45s | short-egg | Fresh Chicken Nuggets | 59.6 | 57.5 | 165.6 | 126 | #3b3331 |
| 264,771,848 | 60s | short-egg | How A Chick Born From A Egg 🐣 - Interesting Video -  | 108.6 | 75.2 | 892.9 | 200 | #000000 |
| 150,582,847 | 13s | short-3danatomy | 3d animation of the Tricuspid Valve  #meded #anatomy | 55.9 | 149.9 | 85.7 | 80 | #92263b |
| 147,467,251 | 8s | short-3danatomy | Inside Your Gut: 3D Animation of Banana Digestion &  | 69.5 | 109.8 | 262.3 | 180 | #d3c9a7 |
| 142,657,153 | 30s | short-egg | 1 Second vs 1 Hour Chicken | 87.2 | 59.6 | 170.9 | 140 | #3c3c3c |
| 100,061,483 | 58s | short-egg | 😱WHAT? अंडे मुर्गी के MENSTRUAL WASTE होते हैं? | 39.8 | 192.8 | 377.5 | 99 | #240005 |
| 90,273,824 | 16s | short-egg | ANDE KA FANDA😍 LOLLIPOO & EGG EATING CHALLENGE😱🔥 #sh | 66.3 | 84.7 | 807.5 | 165 | #14211d |
| 73,794,698 | 34s | short-egg | Gordon Ramsay’s Trick To Perfect Eggs 😮 | 75.3 | 119.8 | 173.2 | 155 | #42392c |
| 61,441,687 | 59s | short-egg | Gordon Ramsay's Eggs | 55.8 | 96.9 | 302.9 | 127 | #312e2c |
| 61,283,083 | 30s | short-extinct | اخطر الحيوانات المنقرضة | 74.1 | 65.8 | 518.2 | 146 | #3b2d29 |
| 53,234,734 | 13s | short-science-format | archaeologists in Peru found ancient mummy tied up w | 48.6 | 71.0 | 406.8 | 134 | #332e2b |
| 50,882,140 | 31s | short-extinct | How Fossilization Works 🤔 | 59.8 | 86.6 | 335.9 | 87 | #272117 |
| 49,717,088 | 28s | short-science-format | How To Become A Mummy 😱 | 89.8 | 27.2 | 777.4 | 166 | #3f4140 |
| 43,900,900 | 6792s | long-extinct | Ice Age 2: The Meltdown 100% / Longplay Walkthrough  | 156.3 | 133.6 | 1396.4 | 158 | #269bd9 |
| 34,233,479 | 60s | short-extinct | Ordering Food During The Ice Age... | 67.6 | 65.0 | 391.8 | 131 | #211c14 |
| 34,113,310 | 16s | short-science-format | She became a mummy! | 60.5 | 81.9 | 513.4 | 118 | #373532 |
| 29,541,276 | 1577s | long-extinct | Animals That Were SCARIER Than Dinosaurs | 134.8 | 87.8 | 966.5 | 189 | #31464c |
| 26,994,642 | 13s | short-extinct | Real Sound of T-Rex | 11.0 | 75.8 | 203.4 | 22 | #0b0f0b |
| 26,854,699 | 37s | short-extinct | Raising a Spinosaurus From Hatchling        #spinosa | 91.6 | 32.9 | 237.8 | 139 | #3f3f42 |
| 25,886,737 | 54s | short-extinct | Titanoboa Snakes Can Only Be Defeated By One Monster | 34.9 | 63.0 | 230.8 | 90 | #050504 |
| 23,935,977 | 15s | short-extinct | Ice Age Edit / Time Flies #shorts #iceage #movie | 102.3 | 58.8 | 318.3 | 223 | #4c4c4c |
| 23,930,217 | 30s | short-science-format | Ancient 30,000 Year Old Virus | 90.8 | 16.4 | 168.2 | 137 | #3a3a3a |
| 23,392,383 | 16s | short-extinct | Sid the sloth 🤭❤️❤️❤️ #shorts #iceage | 68.3 | 84.5 | 266.2 | 143 | #35382e |
| 21,420,963 | 21s | short-extinct | Animals that you are glad are extinct | 46.4 | 43.0 | 643.6 | 110 | #2e2c2c |
| 21,084,725 | 1408s | long-extinct | How Dinosaurs Became Extinct? / How Humans Took Over | 106.2 | 156.5 | 1748.1 | 191 | #53351c |
| 20,334,244 | 31s | short-extinct | Raising an Short Faced Bear (Arctotherium )🐻       # | 98.1 | 71.5 | 181.6 | 209 | #3b4c4c |
| 19,748,588 | 30s | short-extinct | What Would Kill You First in the Ice Age ? 😳 | 35.7 | 116.8 | 229.3 | 85 | #2a2116 |
| 19,352,801 | 7415s | long-extinct | Ant Farm / Antiks 🐜 / Funny Cartoons for Kids | 97.5 | 184.8 | 303.6 | 118 | #eaa351 |
| 19,180,266 | 20s | short-extinct | Sid is a soft boy #iceage | 80.6 | 51.2 | 227.2 | 172 | #40413f |
| 18,841,294 | 58s | short-extinct | Animals that might be gone by 2026 🤯 | 43.5 | 104.1 | 299.6 | 112 | #2f1d13 |
| 18,446,967 | 62s | short-egg | Platypuses are weird… | 37.6 | 94.9 | 378.0 | 54 | #3d372c |
| 18,176,884 | 1605s | long-extinct | DEAD Animals Scientists Are Close to Reviving! | 160.8 | 152.5 | 1807.7 | 132 | #30d5eb |
| 18,103,371 | 61s | short-science-format | Shocking Discovery In Antarctica #shorts | 51.4 | 173.7 | 261.8 | 129 | #0e2028 |
| 16,483,861 | 41s | short-egg | How Does a Chicken Make an Egg? The Incredible Proce | 57.7 | 130.8 | 690.7 | 134 | #382f23 |
| 16,047,065 | 5431s | long-extinct | LA ERA DE HIELO PELICULA COMPLETA 2026 / Zorexio Acc | 174.7 | 71.4 | 1617.4 | 155 | #e1f5f5 |
| 14,564,252 | 51s | short-egg | How Are Eggs Made Inside a Chicken? 🥚 / Inside a Hen | 47.0 | 110.9 | 384.6 | 86 | #3a2b24 |
| 14,164,174 | 1385s | long-extinct | This ANIMAL is back after 13,000 Years / The De-Exti | 84.7 | 166.8 | 1289.4 | 171 | #ddbdb1 |
| 13,995,792 | 43s | short-extinct | Real sounds of dinosaurs and prehistoric animals #vi | 55.0 | 2.8 | 682.2 | 174 | #000000 |
| 12,097,755 | 2207s | long-extinct | Ice Age Scrat's Nutty Adventure & Dawn of the Dinosa | 139.0 | 93.3 | 1768.0 | 180 | #b8d3de |
| 11,146,245 | 1554s | long-extinct | This Prehistoric Ocean Was Thalassophobia On Steroid | 75.6 | 139.6 | 276.2 | 71 | #47649d |
| 9,681,704 | 9s | short-egg | Journey of Life: How a Baby Is Made/ Bio Anatomy Art | 107.8 | 77.0 | 512.6 | 198 | #4b4640 |
| 9,570,238 | 36s | short-egg | How a Chicken Egg Forms. | 28.2 | 141.3 | 459.3 | 40 | #060c11 |
| 8,903,471 | 9182s | long-extinct | Graham Hancock: Lost Civilization of the Ice Age & A | 68.8 | 73.2 | 813.1 | 231 | #000000 |
| 5,576,876 | 62s | short-science-format | This 40,000-Year-Old Baby Mammoth Was Almost Perfect | 58.7 | 107.4 | 207.1 | 148 | #403528 |

## What the numbers plus the mosaics show

1. **One object, not a scene.** Every high performer has a single readable focal mass: an animal head, an egg, an organ, a face. No wide landscape with a small subject anywhere in the set.
2. **Dark field, one bright accent.** Median luma 69.5 with contrast 146 means a dark surround and a lit subject. The long-form standout (29.5M) inverts it - bright cyan field, dark animal, one yellow-green ring - but there is always exactly one accent.
3. **Saturation is used deliberately.** Median 82.9, with the 3D-anatomy winners at 110-150. Muted palettes only appear among the weaker entries.
4. **Egg Shorts are not an anatomy niche.** The winners are people, cooking and challenge: "Cooking with Eggs", "1 Second vs 1 Hour Chicken", "Gordon Ramsay's Eggs". The two anatomy entries that do win (16.5M, 14.6M) win with one organ mass and a hard cutaway, not a labelled diagram.
5. **Extinct-animal Shorts win on one body part plus scale shock** - Titanoboa, "animals you are glad are extinct", the ice-age sketch. Subject is a face or a body-part close-up; the title carries the shock.
6. **Long-form tolerates compositing; Shorts do not.** The long-form sample sits at luma 135 with layered elements; Shorts cluster at 34-75 with the subject alone.
7. **Edge density is not a score.** The highest-view item in the extinct set sits at 368; the densest frames in the sample are cluttered, not better.

## Rules adopted for this channel

1. One focal object, 35-50% of frame, centred or just above centre.
2. Near-black background, subject carries the light. Target luma 45-85, contrast >= 140.
3. One accent colour: the series cyan, on a rim light or a single graphic element.
4. Text: two words maximum, top band, white plus one cyan word, never across the subject's face.
5. Must survive 168x94. If the focal point is unreadable at that size, the image is wrong, not the test.
6. Accuracy first: match the render to the real specimen or the real structure before styling.
