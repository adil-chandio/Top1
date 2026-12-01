// Line 1: apna secret key khud rakhein (koi bhi lambi random string).
// Isi key ke saath URL milega — wo URL sirf mujhe (chat mein) dein.
const KEY = "SET-YOUR-OWN-SECRET-KEY";

// ---------------------------------------------------------------------------
// Sovereign phone bridge — runs on Google's own servers under YOUR account.
// Google's fetcher talking to YouTube is Google talking to Google: the
// datacenter bot-wall that killed GitHub/Supabase IPs does not apply.
// Actions (GET, ?key= gate):
//   action=ping                       -> health
//   action=meta&video=ID              -> title/duration/views
//   action=captions&video=ID&lang=en  -> {ok, lines:[{t,text}], n, source}
//   action=thumb&video=ID&url=IMAGE   -> thumbnails.set (your channel, your
//                                        authority — the OAuth owner token)
// ---------------------------------------------------------------------------

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.key !== KEY) return json({ ok: false, error: "bad key" });
  const action = p.action || "ping";
  const video = String(p.video || "").replace(/[^A-Za-z0-9_-]/g, "");
  if (action === "ping") {
    return json({ ok: true, service: "sovereign-phone-bridge", at: new Date().toISOString() });
  }
  if (!video) return json({ ok: false, error: "video param required" });
  if (action === "meta") return json(meta(video));
  if (action === "captions" || action === "transcript") {
    return json(captions(video, String(p.lang || "en")));
  }
  if (action === "thumb") return thumb(video, String(p.url || ""));
  return json({ ok: false, error: "unknown action" });
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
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

function playerResponse(video) {
  const r = UrlFetchApp.fetch("https://www.youtube.com/watch?v=" + video, {
    muteHttpExceptions: true,
    headers: { "Accept-Language": "en" },
  });
  const html = r.getContentText();
  return extractJsonObject(html, "ytInitialPlayerResponse = ")
    || extractJsonObject(html, "ytInitialPlayerResponse=");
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
  const want = (lang || "en").toLowerCase();
  return tracks.find(function (t) { return (t.languageCode || "").toLowerCase().indexOf(want) === 0; })
    || tracks.find(function (t) { return t.kind === "asr"; })
    || tracks[0];
}

function meta(video) {
  const pr = playerResponse(video);
  if (!pr || !pr.videoDetails) return { ok: false, error: "no player response" };
  const d = pr.videoDetails;
  return {
    ok: true, id: video, title: d.title || "", author: d.author || "",
    duration_s: Number(d.lengthSeconds || 0), view_count: Number(d.viewCount || 0),
    source: "sovereign-phone-bridge",
  };
}

function captions(video, lang) {
  let lines = [];
  let source = "";
  try {
    const direct = UrlFetchApp.fetch(
      "https://www.youtube.com/api/timedtext?v=" + video + "&lang=" + lang + "&fmt=json3",
      { muteHttpExceptions: true });
    const txt = direct.getContentText();
    if (txt.trim().indexOf("{") === 0) {
      const parsed = parseJson3(txt);
      if (parsed.length) { lines = parsed; source = "timedtext-json3"; }
    }
  } catch (err) { /* next route */ }
  if (!lines.length) {
    const pr = playerResponse(video);
    const tracks = (pr && pr.captions && pr.captions.playerCaptionsTracklistRenderer
      && pr.captions.playerCaptionsTracklistRenderer.captionTracks) || [];
    if (!tracks.length) return { ok: false, id: video, error: "no caption tracks", n: 0 };
    const track = pickTrack(tracks, lang);
    const cr = UrlFetchApp.fetch(track.baseUrl + "&fmt=json3", { muteHttpExceptions: true });
    lines = parseJson3(cr.getContentText());
    source = "captionTracks:" + (track.languageCode || "?")
      + (track.kind === "asr" ? ":asr" : ":manual");
  }
  return { ok: lines.length > 0, id: video, lines: lines, n: lines.length, source: source };
}

function thumb(video, imageUrl) {
  if (!imageUrl) return json({ ok: false, error: "url param (image) required" });
  const img = UrlFetchApp.fetch(imageUrl, { muteHttpExceptions: true });
  if (img.getResponseCode() !== 200) {
    return json({ ok: false, error: "image fetch failed", http: img.getResponseCode() });
  }
  const blob = img.getBlob();
  // multipart/related upload per Google's media protocol (thumbnails.set)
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
