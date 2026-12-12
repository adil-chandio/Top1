// Sovereign bridge — captions/meta proxy for YouTube, deployed on the owner's
// own serverless infra so requests leave from an IP YouTube has not walled.
//
// Deployed as:
//   - Vercel:      api/bridge.js  (this file, named bridge.js)
//   - Supabase:    edge function sovereign-bridge (Deno variant, same logic)
//
// Actions (GET, ?key= gate):
//   action=ping                      -> health
//   action=meta&video=ID             -> {title, author, duration_s, view_count}
//   action=captions&video=ID&lang=en -> {ok, lines:[{t,text}], n, source}
//
// Honesty: lines come from YouTube's own caption tracks (manual first,
// auto/ASR fallback). `source` records which track served them.

// Set at deploy time. The Supabase deployment carries the live key; this repo
// copy keeps a placeholder because the repo is public.
const KEY = "SET-AT-DEPLOY-TIME";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function extractJsonObject(html, marker) {
  let i = html.indexOf(marker);
  if (i < 0) return null;
  i = html.indexOf("{", i + marker.length);
  if (i < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let k = i; k < html.length; k++) {
    const c = html[k];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else {
      if (c === '"') inStr = true;
      else if (c === "{") depth++;
      else if (c === "}") {
        depth--;
        if (depth === 0) {
          try { return JSON.parse(html.slice(i, k + 1)); } catch (e) { return null; }
        }
      }
    }
  }
  return null;
}

function parseJson3(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { return []; }
  const lines = [];
  for (const ev of data.events || []) {
    if (!ev.segs) continue;
    const s = ev.segs.map((x) => x.utf8 || "").join("")
      .replace(/\s+/g, " ").trim();
    if (s) lines.push({ t: Math.round((ev.tStartMs || 0) / 100) / 10, text: s });
  }
  return lines;
}

function pickTrack(tracks, lang) {
  const want = (lang || "en").toLowerCase();
  return tracks.find((t) => (t.languageCode || "").toLowerCase().startsWith(want))
    || tracks.find((t) => t.kind === "asr")
    || tracks[0];
}

async function playerResponse(video) {
  const r = await fetch("https://www.youtube.com/watch?v=" + video, {
    headers: { "User-Agent": UA, "Accept-Language": "en" },
  });
  const html = await r.text();
  const pr = extractJsonObject(html, "ytInitialPlayerResponse = ")
    || extractJsonObject(html, "ytInitialPlayerResponse=");
  return { pr, http: r.status };
}

module.exports = async (req, res) => {
  const p = req.query || {};
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (p.key !== KEY) return res.status(403).json({ ok: false, error: "bad key" });

  const action = p.action || "ping";
  const video = String(p.video || "").replace(/[^A-Za-z0-9_-]/g, "");

  if (action === "ping") {
    return res.json({ ok: true, service: "sovereign-bridge", at: new Date().toISOString() });
  }
  if (!video) return res.status(400).json({ ok: false, error: "video param required" });

  if (action === "meta") {
    const { pr, http } = await playerResponse(video);
    if (!pr) return res.status(502).json({ ok: false, error: "no player response", http });
    const d = pr.videoDetails || {};
    return res.json({
      ok: true, id: video, title: d.title || "", author: d.author || "",
      duration_s: Number(d.lengthSeconds || 0), view_count: Number(d.viewCount || 0),
      source: "sovereign-bridge",
    });
  }

  if (action === "captions" || action === "transcript") {
    const lang = p.lang || "en";
    let lines = [];
    let source = "";
    const direct = await fetch(
      `https://www.youtube.com/api/timedtext?v=${video}&lang=${lang}&fmt=json3`,
      { headers: { "User-Agent": UA } },
    );
    if (direct.ok) {
      const txt = await direct.text();
      if (txt.trim().startsWith("{")) {
        const parsed = parseJson3(txt);
        if (parsed.length) { lines = parsed; source = "timedtext-json3"; }
      }
    }
    if (!lines.length) {
      const { pr, http } = await playerResponse(video);
      const tracks = (pr && pr.captions && pr.captions.playerCaptionsTracklistRenderer
        && pr.captions.playerCaptionsTracklistRenderer.captionTracks) || [];
      if (!tracks.length) {
        return res.status(404).json({ ok: false, id: video, error: "no caption tracks", http, n: 0 });
      }
      const track = pickTrack(tracks, lang);
      const cr = await fetch(track.baseUrl + "&fmt=json3", { headers: { "User-Agent": UA } });
      lines = parseJson3(await cr.text());
      source = "captionTracks:" + (track.languageCode || "?")
        + (track.kind === "asr" ? ":asr" : ":manual");
    }
    return res.json({ ok: lines.length > 0, id: video, lines, n: lines.length, source });
  }

  return res.status(400).json({ ok: false, error: "unknown action" });
};
