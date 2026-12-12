// Line 1: apna secret key khud rakhein (koi bhi lambi random string).
// Isi key ke saath URL milega — wo URL sirf chat mein dein.
const KEY = "SET-YOUR-OWN-SECRET-KEY";

// ---------------------------------------------------------------------------
// Sovereign phone bridge v3 — watch-page FIRST (proven: 200 + player response),
// bulletproof extraction (ALL marker occurrences, balanced-brace parse),
// retry-on-429, innertube fallback (corrected per-client requests).
// Actions (GET, ?key= gate):
//   action=ping                       -> health (v:4)
//   action=meta&video=ID              -> title/duration/views
//   action=captions&video=ID&lang=XX  -> {ok, lines:[{t,text}], n, source}
//                                        lang khali = pehla/ASR track
//   action=diag&video=ID              -> raw route diagnostics
//   action=thumb&video=ID&url=IMAGE   -> thumbnails.set (your channel)
// ---------------------------------------------------------------------------

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.key !== KEY) return json({ ok: false, error: "bad key" });
  const action = p.action || "ping";
  const video = String(p.video || "").replace(/[^A-Za-z0-9_-]/g, "");
  if (action === "ping") {
    return json({ ok: true, service: "sovereign-phone-bridge", v: 5, at: new Date().toISOString() });
  }
  if (!video) return json({ ok: false, error: "video param required" });
  if (action === "meta") return json(meta(video));
  if (action === "captions" || action === "transcript") {
    return json(captions(video, String(p.lang || "")));
  }
  if (action === "ts") return json(ts(video, String(p.lang || "")));
  if (action === "diag") return json(diag(video));
  if (action === "raw") return json(rawPeek(video));
  if (action === "thumb") return thumb(video, String(p.url || ""));
  return json({ ok: false, error: "unknown action" });
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function fetchRaw(url, options) {
  const opts = options || {};
  if (opts.muteHttpExceptions === undefined) opts.muteHttpExceptions = true;
  return UrlFetchApp.fetch(url, opts);
}

// balanced scan: EVERY occurrence of `key`, parse balanced open..close that
// follows within a few chars. Invalid parses are skipped silently — so the
// escaped string-copies in ytcfg die here and the REAL raw object survives.
function extractAll(html, key, open, close) {
  const out = [];
  let pos = 0;
  for (let guard = 0; guard < 24; guard++) {
    const i = html.indexOf(key, pos);
    if (i < 0) break;
    pos = i + key.length;
    const s = html.indexOf(open, pos);
    if (s < 0 || s - pos > 12) continue;
    let depth = 0, inStr = false, esc = false;
    for (let k = s; k < html.length; k++) {
      const c = html.charAt(k);
      if (inStr) {
        if (esc) esc = false;
        else if (c === "\\") esc = true;
        else if (c === '"') inStr = false;
      } else {
        if (c === '"') inStr = true;
        else if (c === open) depth++;
        else if (c === close) {
          depth--;
          if (depth === 0) {
            try { out.push(JSON.parse(html.slice(s, k + 1))); } catch (err) { }
            break;
          }
        }
      }
    }
  }
  return out;
}

function firstWith(list, pred) {
  for (let i = 0; i < list.length; i++) {
    if (pred(list[i])) return list[i];
  }
  return null;
}

// watch page — 3 attempts, 429 ke baad wait (rate-limit = wall nahi)
function fetchWatch(video) {
  let last = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = fetchRaw("https://www.youtube.com/watch?v=" + video + "&bpctr=9999999999&has_verified=1", {
        muteHttpExceptions: true,
        headers: {
          "Accept-Language": "en",
          "User-Agent": "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
          "Cookie": "CONSENT=YES+cb.20210328-17-p0.en+FX+678; SOCS=CAI",
        },
      });
      const html = r.getContentText() || "";
      last = { code: r.getResponseCode(), html: html };
      if (last.code === 200 && html.indexOf("ytInitialPlayerResponse") >= 0) return last;
    } catch (err) {
      last = { code: 0, html: "", error: String(err) };
    }
    Utilities.sleep(1500);
  }
  return last;
}

// pieces from HTML: tracks / details / playability — har marker ki HAR copy try
// JS-string unescape (ek level) — ytcfg ke escaped blob ko raw JSON banata hai
function unescapeJs(s) {
  let out = [];
  for (let i = 0; i < s.length; i++) {
    const c = s.charAt(i);
    if (c === "\\" && i + 1 < s.length) {
      const n = s.charAt(i + 1);
      if (n === '"') { out.push('"'); i++; continue; }
      if (n === "\\") { out.push("\\"); i++; continue; }
      if (n === "n") { out.push("\n"); i++; continue; }
      if (n === "r") { out.push("\r"); i++; continue; }
      if (n === "t") { out.push("\t"); i++; continue; }
      if (n === "u") { out.push(String.fromCharCode(parseInt(s.substr(i + 2, 4), 16))); i += 5; continue; }
      out.push(c); continue;
    }
    out.push(c);
  }
  return out.join("");
}

function piecesRaw(html) {
  const tracks = firstWith(extractAll(html, '"captionTracks"', "[", "]"),
    function (x) { return x && x.length; }) || null;
  const details = firstWith(extractAll(html, '"videoDetails"', "{", "}"),
    function (x) { return x && x.title; }) || null;
  const play = firstWith(extractAll(html, '"playabilityStatus"', "{", "}"),
    function (x) { return x && x.status; }) || null;
  return { tracks: tracks, details: details, playability: play };
}

function piecesFromHtml(html) {
  let pz = piecesRaw(html);
  if (pz.tracks || pz.details) return pz;
  // escaped blob form: ek level unescape karke dobara try
  try {
    pz = piecesRaw(unescapeJs(html));
    if (pz.tracks || pz.details) return pz;
  } catch (err) { }
  return pz;
}

// X-ray: marker ke aas-paas ka window + kis form mein hai — diagnosis ke liye
function rawPeek(video) {
  const w = fetchWatch(video);
  const html = (w && w.html) || "";
  const idx = html.indexOf("ytInitialPlayerResponse");
  return {
    ok: idx >= 0, code: w ? w.code : 0, len: html.length,
    markerAt: idx,
    around: idx >= 0 ? html.substr(Math.max(0, idx - 60), 600) : "",
    hasRawVideoDetails: html.indexOf('"videoDetails"') >= 0,
    hasEscVideoDetails: html.indexOf('\\"videoDetails\\"') >= 0,
  };
}

// innertube fallback — corrected per-client requests (body defines client)
function innertube(video) {
  const clients = [
    {
      name: "ANDROID",
      url: "https://www.youtube.com/youtubei/v1/player?key=AIzaSyA8eiZmM1FaDVjRy-df2KTyQ_vz_yYM39w&prettyPrint=false",
      ua: "com.google.android.youtube/19.44.38 (Linux; U; Android 11) gzip",
      body: {
        context: { client: { clientName: "ANDROID", clientVersion: "19.44.38", androidSdkVersion: 30, hl: "en", gl: "US", timeZone: "UTC", utcOffsetMinutes: 0 } },
        videoId: video, contentCheckOk: true, racyCheckOk: true,
        params: "CgIQBg==",
        playbackContext: { contentPlaybackContext: { html5Preference: "HTML5_PREF_WANTS" } },
      },
    },
    {
      name: "WEB_EMBEDDED",
      url: "https://www.youtube.com/youtubei/v1/player?key=AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8&prettyPrint=false",
      ua: "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
      body: {
        context: {
          client: { clientName: "WEB_EMBEDDED_PLAYER", clientVersion: "1.20240313.05.00", hl: "en", gl: "US" },
          thirdParty: { embedUrl: "https://www.youtube.com/" },
        },
        videoId: video, contentCheckOk: true, racyCheckOk: true,
      },
    },
    {
      name: "IOS",
      url: "https://www.youtube.com/youtubei/v1/player?key=AIzaSyB-63vPrdThhKuerbB2N_l7Kwwcxj6yUAc&prettyPrint=false",
      ua: "com.google.ios.youtube/19.44.3 (iPhone14,3; U; CPU iOS 15_6 like Mac OS X)",
      body: {
        context: { client: { clientName: "IOS", clientVersion: "19.44.3", deviceMake: "Apple", deviceModel: "iPhone14,3", osName: "iPhone", osVersion: "15.6.0.19G71", hl: "en", gl: "US", timeZone: "UTC", utcOffsetMinutes: 0 } },
        videoId: video, contentCheckOk: true, racyCheckOk: true,
      },
    },
  ];
  const tries = [];
  for (let i = 0; i < clients.length; i++) {
    try {
      const r = fetchRaw(clients[i].url, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify(clients[i].body),
        muteHttpExceptions: true,
        headers: { "User-Agent": clients[i].ua },
      });
      let data = null;
      try { data = JSON.parse(r.getContentText()); } catch (err) { }
      const playability = data && data.playabilityStatus ? data.playabilityStatus.status : null;
      tries.push({ client: clients[i].name, http: r.getResponseCode(), playability: playability, hasDetails: !!(data && data.videoDetails), hasCaptions: !!(data && data.captions) });
      if (data && data.videoDetails) {
        const tracks = (data.captions && data.captions.playerCaptionsTracklistRenderer
          && data.captions.playerCaptionsTracklistRenderer.captionTracks) || [];
        return {
          tracks: tracks.length ? tracks : null,
          details: data.videoDetails,
          playability: data.playabilityStatus || null,
          via: "innertube:" + clients[i].name,
          tries: tries,
        };
      }
    } catch (err) {
      tries.push({ client: clients[i].name, error: String(err) });
    }
  }
  return { tracks: null, details: null, playability: null, via: "", tries: tries };
}

// pieces: watch-page pehle (proven), innertube fallback
function pieces(video) {
  const w = fetchWatch(video);
  const fromHtml = w && w.html ? piecesFromHtml(w.html) : { tracks: null, details: null, playability: null };
  const out = {
    tracks: fromHtml.tracks, details: fromHtml.details,
    playability: fromHtml.playability, via: "watch-html",
    tries: [{ client: "watch-html", http: w ? w.code : 0, hasMarker: !!(w && w.html && w.html.indexOf("ytInitialPlayerResponse") >= 0), len: w ? (w.html || "").length : 0 }],
  };
  if (out.tracks || out.details) return out;
  const it = innertube(video);
  it.tries = out.tries.concat(it.tries);
  return it;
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
  const pz = pieces(video);
  if (!pz.details) return { ok: false, error: "no player response", diag: pz.tries };
  return {
    ok: true, id: video, title: pz.details.title || "", author: pz.details.author || "",
    duration_s: Number(pz.details.lengthSeconds || 0), view_count: Number(pz.details.viewCount || 0),
    source: "sovereign-phone-bridge-v3", via: pz.via,
  };
}

function captions(video, lang) {
  // fast path: direct timedtext (manual tracks)
  if (lang) {
    try {
      const r = fetchRaw("https://www.youtube.com/api/timedtext?v=" + video + "&lang=" + lang + "&fmt=json3");
      const txt = r.getContentText() || "";
      if (txt.trim().indexOf("{") === 0) {
        const parsed = parseJson3(txt);
        if (parsed.length) {
          return { ok: true, id: video, lines: parsed, n: parsed.length, source: "timedtext-json3:" + lang };
        }
      }
    } catch (err) { /* next route */ }
  }
  const pz = pieces(video);
  if (!pz.tracks || !pz.tracks.length) {
    return {
      ok: false, id: video, error: "no caption tracks", n: 0,
      playability: pz.playability ? pz.playability.status : null,
      hasDetails: !!pz.details, diag: pz.tries,
    };
  }
  const track = pickTrack(pz.tracks, lang);
  const r = fetchRaw(track.baseUrl + "&fmt=json3");
  const lines = parseJson3(r.getContentText() || "");
  return {
    ok: lines.length > 0, id: video, lines: lines, n: lines.length,
    source: "captionTracks:" + (track.languageCode || "?")
      + (track.kind === "asr" ? ":asr" : ":manual") + " via " + pz.via,
    title: pz.details ? pz.details.title : "",
    duration_s: pz.details ? Number(pz.details.lengthSeconds || 0) : 0,
  };
}


// ts: get_transcript flow — PUBLIC transcript with REAL timestamps.
// next (params) -> get_transcript (segments with startMs). Apps Script IP se.
function ts(video, lang) {
  const hdrs = {
    "Accept-Language": "en",
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Origin": "https://www.youtube.com",
    "Referer": "https://www.youtube.com/",
    "X-Youtube-Client-Name": "1",
    "X-Youtube-Client-Version": "2.20240726.00.00"
  };
  let r1 = null, t1 = "";
  try {
    r1 = fetchRaw("https://www.youtube.com/youtubei/v1/next?prettyPrint=false", {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({ context: { client: { clientName: "WEB", clientVersion: "2.20240726.00.00", hl: lang || "en", gl: "US" } }, videoId: video }),
      headers: hdrs,
      muteHttpExceptions: true
    });
    t1 = r1.getContentText() || "";
  } catch (err) {
    return { ok: false, stage: "next", error: String(err) };
  }
  const m = t1.match(/"getTranscriptEndpoint":\{"params":"([^"]+)"/);
  if (!m) {
    return { ok: false, stage: "next", http: r1.getResponseCode(), len: t1.length, has: t1.indexOf("getTranscriptEndpoint") >= 0, head: t1.slice(0, 300) };
  }
  const vm = t1.match(/"visitorData":"([^"]+)"/);
  const hdrs2 = {};
  for (const k in hdrs) hdrs2[k] = hdrs[k];
  if (vm) hdrs2["X-Goog-Visitor-Id"] = vm[1];
  let r2 = null, t2 = "";
  try {
    r2 = fetchRaw("https://www.youtube.com/youtubei/v1/get_transcript?prettyPrint=false", {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({ context: { client: { clientName: "WEB", clientVersion: "2.20240726.00.00", hl: lang || "en", gl: "US" }, request: { useSsl: true } }, params: m[1] }),
      headers: hdrs2,
      muteHttpExceptions: true
    });
    t2 = r2.getContentText() || "";
  } catch (err) {
    return { ok: false, stage: "get_transcript", error: String(err) };
  }
  let data = null;
  try { data = JSON.parse(t2); } catch (err) { }
  if (!data || r2.getResponseCode() !== 200) {
    return { ok: false, stage: "get_transcript", http: r2.getResponseCode(), paramsHead: m[1].slice(0, 40), len: t2.length, head: t2.slice(0, 400) };
  }
  const lines = [];
  (function walk(o) {
    if (!o || typeof o !== "object") return;
    if (o.transcriptSegmentRenderer) {
      const s = o.transcriptSegmentRenderer;
      const text = ((s.snippet && s.snippet.runs) || []).map(function (x) { return x.text || ""; }).join("").replace(/\s+/g, " ").trim();
      if (text) lines.push({ t: Math.round(Number(s.startMs || 0) / 100) / 10, text: text });
    }
    for (const k in o) walk(o[k]);
  })(data);
  return { ok: lines.length > 0, id: video, n: lines.length, lines: lines, source: "get_transcript:apps-script" + (lang ? ":" + lang : ""), http: 200 };
}

function diag(video) {
  const pz = pieces(video);
  return {
    ok: !!(pz.tracks || pz.details), id: video, via: pz.via || null,
    playability: pz.playability ? pz.playability.status : null,
    hasTracks: !!(pz.tracks && pz.tracks.length), hasDetails: !!pz.details,
    tries: pz.tries,
  };
}

function thumb(video, imageUrl) {
  if (!imageUrl) return json({ ok: false, error: "url param (image) required" });
  const img = fetchRaw(imageUrl);
  if (img.getResponseCode() !== 200) {
    return json({ ok: false, error: "image fetch failed", http: img.getResponseCode() });
  }
  const blob = img.getBlob();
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
