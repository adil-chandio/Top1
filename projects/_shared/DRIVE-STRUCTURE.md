# Drive structure (source of truth)

Drive: **A.Top1** (`156j7QV3XHG_O3Zbk1JoWZ9a2fZ3V8t_x`)
├── Yt automation (`1O5OXQJA-ujaBlTXCW9oJTlyD01mFxnwB`)
│   ├── Monarch cam Channel (`1hea56P6QPoduvwINvkubtRmclU4aoP2f`)
│   ├── Monarch Extinct Channel (`1rGggY_c-bHZHnU5ubPdLK9ZqeBbED6iu`)
│   ├── Monarch 3d Explainer Channel (`1lVutiUkHnvulV5-dZ0kLEWyRqtACwruS`)
│   └── Video packaging (`1RNVU6H2lVikSOZzh-wPciZ1bAT5gYsO4`) — shared audit material

## Rule
Every video gets its own topic folder **inside its own channel folder**. Never mix channels.
Folder name = topic in plain words, e.g. `Zhur Wolf Pup - Frozen 57,000 Years`.

Inside every topic folder, the same five stations:

| Folder | Contents |
|---|---|
| `01 - Research & Claims` | research.json, idea-scorecard.json, claims.json, brief-for-script-agent.md |
| `02 - Script` | script-locked.md, story.json |
| `03 - Voice-over` | TTS audio, pronunciation notes (Stage 3+) |
| `04 - Proof & Videos` | renders, proof cuts, master file (Stage 3+) |
| `05 - Thumbnail & Packaging` | final thumbnail, thumb-brief.md, metadata.md |

## Existing topic folders

Monarch cam Channel
- `The Egg Clock - Why a Hen Can Only Lay One Egg a Day` (`19UUWmVHY8Tv1YUyLGJVx5ZtQ_oywZftv`)
- `Snake Gape - The Snake That Breathes With Its Mouth Full` (`1CfZSyZir835AEmuaHTXCjWjdjnZGluOF`)

Monarch Extinct Channel
- `Zhur Wolf Pup - Frozen 57,000 Years` (`1IuGUhI4qIVwPrNFDEz6zEvKYfXqGW_Oj`)

## Notes
- `.md` uploads become Google Docs on import; the exact markdown stays in the repo under `projects/<slug>/`.
- Workspace slug → Drive topic mapping is one to one, keep the folder name and the slug in sync.
