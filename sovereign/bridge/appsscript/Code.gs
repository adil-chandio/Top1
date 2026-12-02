// Line 1: apna secret key khud rakhein (koi bhi lambi random string).
// Isi key ke saath URL milega — wo URL sirf chat mein dein.
const KEY = "SET-YOUR-OWN-SECRET-KEY";

// ---------------------------------------------------------------------------
// Sovereign phone bridge v2 (innertube) — runs on Google's own servers under
// YOUR account. v1 ka masla: watch-page HTML ab ytInitialPlayerResponse nahi
// deta, isliye captions/meta "no player response" dete the. v2 seedha
// youtubei/v1/player POST karta hai (4 clients, ek kaam karega), fallback
// consent-cookie watch-page.
// Actions (GET, ?key= gate):
//   action=ping                       -> health (v:2)
//   action=meta&video=ID              -> title/duration/views
//   action=captions&video=ID&lang=XX  -> {ok, lines:[{t,text}], n, source, ...}
//                                        lang khali = pehla/ASR track (koi bhi zubaan)
//   action=diag&video=ID              -> raw route diagnostics
//   action=thumb&video=ID&url=IMAGE   -> thumbnails.set (your channel authority)
// ---------------------------------------------------------------------------

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.key !== KEY) return json({ ok: false, error: "bad key" });
  const action = p.action || "ping";
  const video = String(p.video || "").replace(/[^A-Za-z0-9_-]/g, "");
  if (action === "ping") {
    return json({ ok: true, service: "sovereign-phone-bridge", v: 2, route: "innertube", at: new Date().toISOString() });
  }
  if (!video) return json({ ok: false, error: "video param required" });
  if (action === "meta") return json(meta(video));
  if (action === "captions" || action === "transcript") {
    return json(captions(video, String(p.lang || "")));
  }
  if (action === "diag") return json(diag(video));
  if (action === "thumb") return thumb(video, String(p.url || ""));
  return json({ ok: false, error: "unknown action" });
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function fetchRaw(url, options) {
  const opts = options || { muteHttpExceptions: true };
  if (opts.muteHttpExceptions === undefined) opts.muteHttpExceptions = true;
  const r = UrlFetchApp.fetch(url, opts);
  return { code: r.getResponseCode(), text: r.getContentText() };
}

function extractJsonObject(html, marker) {
  let i = html.indexOf(marker);
  if (i < 0) return null;
  i = html.indexOf("{", i + marker.length);
  if (i < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let k = i; k < html.length; k++) {
    const c = html.charAt(k);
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
          try { return JSON.parse(html.slice(i, k + 1)); } catch (err) { return null; }
        }
      }
    }
  }
  return null;
}

// --- innertube player (POST) — HTML parse se azad -------------------------
function innertube(video) {
  const clients = [
    { clientName: "WEB", clientVersion: "2.20240313.05.00" },
    { clientName: "ANDROID", clientVersion: "19.09.37", androidSdkVersion: 30 },
    { clientName: "IOS", clientVersion: "19.09.3", deviceMake: "Apple", deviceModel: "iPhone14,3" },
    { clientName: "TVHTML5", clientVersion: "7.20240313.10.00" },
  ];
  const tries = [];
  for (let i = 0; i < clients.length; i++) {
    try {
      const body = {
        context: { client: clients[i] },
        videoId: video,
        contentCheckOk: true,
        racyCheckOk: true,
      };
      const r = fetchRaw("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify(body),
        muteHttpExceptions: true,
      });
      let data = null;
      try { data = JSON.parse(r.text); } catch (err) { }
      const playability = data && data.playabilityStatus ? data.playabilityStatus.status : null;
      tries.push({ client: clients[i].clientName, http: r.code, playability: playability, hasDetails: !!(data && data.videoDetails), hasCaptions: !!(data && data.captions) });
      if (data && data.videoDetails && playability === "OK") {
        return { pr: data, via: "innertube:" + clients[i].clientName, tries: tries };
      }
    } catch (err) {
      tries.push({ client: clients[i].clientName, error: String(err) });
    }
  }
  // fallback: watch page + consent cookie (v1 ka route, cookie ke saath)
  try {
    const r = fetchRaw("https://www.youtube.com/watch?v=" + video, {
      muteHttpExceptions: true,
      headers: {
        "Accept-Language": "en",
        "Cookie": "CONSENT=YES+cb.20210328-17-p0.en+FX+678; SOCS=CAI",
      },
    });
    const html = r.text || "";
    const pr = extractJsonObject(html, "ytInitialPlayerResponse = ")
      || extractJsonObject(html, "ytInitialPlayerResponse=")
      || extractJsonObject(html, 'ytInitialPlayerResponse"] = ');
    tries.push({ client: "watch-html+consent", http: r.code, hasMarker: html.indexOf("ytInitialPlayerResponse") >= 0, len: html.length });
    if (pr && pr.videoDetails) return { pr: pr, via: "watch-html+consent", tries: tries };
  } catch (err) {
    tries.push({ client: "watch-html+consent", error: String(err) });
  }
  return { pr: null, via: "", tries: tries };
}

function parseJson3(text) {
  let data;
  try { data = JSON.parse(text); } catch (err) { return []; }
  const lines = [];
  (data.events || []).forEach(function (ev) {
    if (!ev.segs) return;
    const s = ev.segs.map(function (x) { return x.utf8 || ""; }).join("")
      .replace(/\s+/g, " ").trim();
    if (s) lines.push({ t: Math.round((ev.tStartMs || 0) / 100) / 10, text: s });
  });
  return lines;
}

function pickTrack(tracks, lang) {
  const want = (lang || "").toLowerCase();
  if (want) {
    return tracks.find(function (t) { return (t.languageCode || "").toLowerCase().indexOf(want) === 0; })
      || tracks.find(function (t) { return t.kind === "asr"; })
      || tracks[0];
  }
  return tracks.find(function (t) { return t.kind === "asr"; }) || tracks[0];
}

function meta(video) {
  const it = innertube(video);
  const pr = it.pr;
  if (!pr || !pr.videoDetails) return { ok: false, error: "no player response", diag: it.tries };
  const d = pr.videoDetails;
  return {
    ok: true, id: video, title: d.title || "", author: d.author || "",
    duration_s: Number(d.lengthSeconds || 0), view_count: Number(d.viewCount || 0),
    source: "sovereign-phone-bridge-v2", via: it.via,
  };
}

function captions(video, lang) {
  // fast path: direct timedtext (manual tracks ke liye)
  if (lang) {
    try {
      const direct = fetchRaw("https://www.youtube.com/api/timedtext?v=" + video + "&lang=" + lang + "&fmt=json3");
      if (direct.text.trim().indexOf("{") === 0) {
        const parsed = parseJson3(direct.text);
        if (parsed.length) {
          return { ok: true, id: video, lines: parsed, n: parsed.length, source: "timedtext-json3:" + lang };
        }
      }
    } catch (err) { /* next route */ }
  }
  const it = innertube(video);
  const pr = it.pr;
  if (!pr) return { ok: false, id: video, error: "no player response", n: 0, diag: it.tries };
  const tracks = (pr.captions && pr.captions.playerCaptionsTracklistRenderer
    && pr.captions.playerCaptionsTracklistRenderer.captionTracks) || [];
  if (!tracks.length) {
    return {
      ok: false, id: video, error: "no caption tracks", n: 0,
      playability: (pr.playabilityStatus || {}).status || null,
      hasDetails: !!pr.videoDetails, diag: it.tries,
    };
  }
  const track = pickTrack(tracks, lang);
  const cr = fetchRaw(track.baseUrl + "&fmt=json3");
  const lines = parseJson3(cr.text);
  return {
    ok: lines.length > 0, id: video, lines: lines, n: lines.length,
    source: "captionTracks:" + (track.languageCode || "?")
      + (track.kind === "asr" ? ":asr" : ":manual") + " via " + it.via,
    title: (pr.videoDetails || {}).title || "",
    duration_s: Number((pr.videoDetails || {}).lengthSeconds || 0),
  };
}

function diag(video) {
  const it = innertube(video);
  return {
    ok: !!it.pr, id: video, via: it.via || null,
    playability: it.pr && it.pr.playabilityStatus ? it.pr.playabilityStatus.status : null,
    tries: it.tries,
  };
}

function thumb(video, imageUrl) {
  if (!imageUrl) return json({ ok: false, error: "url param (image) required" });
  const img = fetchRaw(imageUrl);
  if (img.code !== 200) {
    return json({ ok: false, error: "image fetch failed", http: img.code });
  }
  const blob = UrlFetchApp.fetch(imageUrl, { muteHttpExceptions: true }).getBlob();
  const boundary = "sovereign" + Date.now();
  const head = "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{}\r\n"
    + "--" + boundary + "\r\nContent-Type: " + blob.getContentType() + "\r\n\r\n";
  const tail = "\r\n--" + boundary + "--";
  const bytes = Utilities.newBlob(head).getBytes()
    .concat(blob.getBytes())
    .concat(Utilities.newBlob(tail).getBytes());
  const r = UrlFetchApp.fetch(
    "https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=" + video + "&uploadType=multipart",
    {
      method: "post",
      headers: {
        Authorization: "Bearer " + ScriptApp.getOAuthToken(),
        "Content-Type": "multipart/related; boundary=" + boundary,
      },
      payload: bytes,
      muteHttpExceptions: true,
    });
  return json({
    ok: r.getResponseCode() === 200,
    http: r.getResponseCode(),
    body: r.getContentText().slice(0, 300),
  });
}
