# Thumbnail — chosen and measured

**Direction B · THE STOMACH.** The owner delegated the pick on 2026-12-01
("jo best h perfect recommend ho usse choose karke aage barho"), so the machine
chose the one it recommended, and records why here.

## The file — vertical first

| file | size | what it is |
|---|---|---|
| `thumb-B-vertical.png` | **1080×1920** | **the deliverable.** the film is a 9:16 Short |
| `thumb-B-16x9-canvas.png` | 1280×720 | the vertical frame pillarboxed on blur, which is exactly what every one of the eight winners' files is |
| `thumb-vertical-raw.png` | — | raw render, before grade and type |
| `thumb-B-final.png` | 1280×720 | first attempt, landscape. **wrong shape for a Short**, kept only as a record of the mistake |

The eight downloaded thumbnails are 16:9 *files*, but six of them are vertical
footage pillarboxed on a blurred fill — YouTube stores a Short's poster that way.
I read the file size and matched it instead of matching the frame. That was the
error; the vertical master is the answer to it.

## Measured against the eight winners

| metric | this thumbnail | cohort median | cohort range | verdict |
|---|---:|---:|---|---|
| luminance | 51.6 | 73.4 | 45.2–138.2 | inside range, darker than median — deliberate |
| contrast | 62.1 | 53.7 | 45.4–61.9 | inside range, on the median |
| near-white | 4.9% | 3.3% | 0.1–11.0% | exactly the median — one word, no more |
| saturation | 0.48 | 0.33 | 0.12–0.52 | inside range, at the vivid end |
| size | 1080×1920 | 16:9 canvas holding 9:16 content | — | vertical, like the content of all eight |

The grade and the type were placed by script (`/tmp/grade.py` logic, reproducible):
percentile stretch 2/99, gamma 1.0, word at 96 px, white fill + 7 px black stroke,
lower-left where the frame is empty. Nothing about the word was eyeballed.

## Disclosure — the image is a render, not footage

This is an AI-generated illustration of the Zhur specimen. No camera has ever
seen a fish skeleton inside that pup; the diet was established by isotope
chemistry, not by a visible stomach window. Therefore:

- the thumbnail may be used as a poster, and
- the film must never present this image, or anything shaped like it, as real
  footage. The brief carries the same line.
- if the frame is ever used inside the video, it is labelled as a reconstruction.

## Why B over A and C

- **A (emergence)** needs a hand for scale. We have no shoot, so the hand would
  have to be rendered too, and a rendered hand is the first thing an audience
  reads as fake.
- **C (the land)** has no winner behind it in this niche. It is a cold bet.
- **B** opens a question the video actually answers at 72% of its runtime, and it
  is the only one of the three where the brightest object in the frame *is* the
  information: fish bones, in ice, inside a wolf.
