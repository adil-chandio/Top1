# ai-2027

## Sound design sources

The score is built on recorded material, not oscillators alone. Run
`tools/fetch_sfx.py` to re-fetch everything into `sfx/` (git-ignored):

| Set | Licence | Used for |
|---|---|---|
| `Abhijeet-Ravan/sfx-audio-library` | CC0 1.0 per file (see `sfx/lib/SOURCES.md`) | trailer booms, sub drops, orchestral + string risers, reverse cymbals, glitch whooshes, chimes, drones |
| `ignition-bench/sound-library` (Kenney sci-fi) | CC0 1.0 | low booms, metal hits, force-field, engine |
| CASKaudio *Creative Impulse Responses Vol. 1* | royalty-free for media, **no redistribution** | the stereo reverb bus (true IR convolution, 19 ms pre-delay) |

Nothing from `sfx/` is committed or redistributed: the IR licence forbids
redistribution, so `fetch_sfx.py` downloads locally and `sfx/` stays out of git.
