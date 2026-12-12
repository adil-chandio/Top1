// sovereign-proxy — fetch relay + transcript extractor (Supabase Edge Function, Deno)
// v4: + mode=transcript (youtubei next -> get_transcript -> json3-like lines)
// Deploy: supabase functions deploy sovereign-proxy --no-verify-jwt

const ALLOW = [
  "script.google.com",
  "script.googleusercontent.com",
  "www.youtube.com",
  "m.youtube.com",
  "www.youtube-nocookie.com",
  "music.youtube.com",
  "i.ytimg.com",
];

const UA_CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
    },
  });
}

// walk any JSON for transcriptSegmentRenderer -> {t, text}
function extractSegments(data: unknown): Array<{ t: number; text: string }> {
  const lines: Array<{ t: number; text: string }> = [];
  const walk = (o: unknown) => {
    if (!o || typeof o !== "object") return;
    const rec = o as Record<string, unknown>;
    const seg = rec.transcriptSegmentRenderer as Record<string, unknown> | undefined;
    if (seg) {
      const startMs = Number(seg.startMs ?? 0);
      const snippet = seg.snippet as { runs?: Array<{ text?: string }> } | undefined;
      const text = ((snippet && snippet.runs) || [])
        .map((r) => r.text || "")
        .join("")
        .replace(/\s+/g, " ")
        .trim();
      if (text) lines.push({ t: Math.round(startMs / 100) / 10, text });
    }
    for (const k of Object.keys(rec)) walk(rec[k]);
  };
  walk(data);
  return lines;
}

async function transcriptFlow(video: string, lang: string) {
  const ctx = {
    client: { clientName: "WEB", clientVersion: "2.20240726.00.00", hl: lang || "en", gl: "US" },
  };
  const hdrs = {
    "content-type": "application/json",
    "user-agent": UA_CHROME,
    "origin": "https://www.youtube.com",
    "referer": "https://www.youtube.com/",
    "x-youtube-client-name": "1",
    "x-youtube-client-version": "2.20240726.00.00",
  };
  // step 1: next -> getTranscriptEndpoint.params
  const r1 = await fetch("https://www.youtube.com/youtubei/v1/next?prettyPrint=false", {
    method: "POST",
    headers: hdrs,
    body: JSON.stringify({ context: ctx, videoId: video }),
    signal: AbortSignal.timeout(45000),
  });
  const t1 = await r1.text();
  const m = t1.match(/"getTranscriptEndpoint":\{"params":"([^"]+)"/);
  if (!m) {
    return {
      ok: false, stage: "next", http: r1.status, len: t1.length,
      hasTranscriptEndpoint: t1.indexOf("getTranscriptEndpoint") >= 0,
      head: t1.slice(0, 400),
    };
  const vm = t1.match(/"visitorData":"([^"]+)"/);
  const ctx2 = {
    client: { clientName: "WEB", clientVersion: "2.20240726.00.00", hl: lang || "en", gl: "US" },
    request: { useSsl: true },
  };
  const hdrs2 = Object.assign({}, hdrs);
  if (vm) hdrs2["x-goog-visitor-id"] = vm[1];
  }
  // step 2: get_transcript -> segments with startMs
  const r2 = await fetch("https://www.youtube.com/youtubei/v1/get_transcript?prettyPrint=false", {
    method: "POST",
    headers: hdrs2,
    body: JSON.stringify({ context: ctx2, params: m[1] }),
    signal: AbortSignal.timeout(45000),
  });
  const t2 = await r2.text();
  let data: unknown = null;
  try { data = JSON.parse(t2); } catch (_e) { /* non-JSON */ }
  if (!data || r2.status !== 200 || extractSegments(data).length === 0) {
    return {
      ok: false, stage: "get_transcript", http: r2.status, len: t2.length,
      paramsHead: m[1].slice(0, 60), paramsLen: m[1].length,
      head: t2.slice(0, 600),
    };
  }
  const lines = extractSegments(data);
  return {
    ok: lines.length > 0, id: video, n: lines.length, lines,
    source: "get_transcript:WEB" + (lang ? ":" + lang : ""),
    stage: "done", http: r2.status,
  };
}

Deno.serve(async (req) => {
  try {
    const url = new URL(req.url);
    const key = url.searchParams.get("key") || "";
    if (key !== "SET-YOUR-OWN-SECRET-KEY") return json({ error: "bad key" }, 401);

    // mode=transcript&video=ID&lang=XX — server-side transcript with timestamps
    if (url.searchParams.get("mode") === "transcript") {
      const video = (url.searchParams.get("video") || "").replace(/[^A-Za-z0-9_-]/g, "");
      const lang = (url.searchParams.get("lang") || "").replace(/[^a-zA-Z-]/g, "");
      if (!video) return json({ ok: false, error: "video required" });
      return json(await transcriptFlow(video, lang));
    }

    const target = url.searchParams.get("url") || "";
    if (!target) return json({ error: "url param required" }, 400);

    let parsed: URL;
    try {
      parsed = new URL(target);
    } catch (_e) {
      return json({ error: "invalid url" }, 400);
    }
    const hostOk = ALLOW.some((h) => parsed.hostname === h || parsed.hostname.endsWith("." + h));
    if (!hostOk) return json({ error: "host not allowed", host: parsed.hostname }, 403);

    const method = (url.searchParams.get("method") || "GET").toUpperCase();
    const ua = url.searchParams.get("ua") || UA_CHROME;
    const bodyParam = url.searchParams.get("body");

    const init: RequestInit = {
      method,
      redirect: "follow",
      headers: { "user-agent": ua, "accept-language": "en-US,en;q=0.9" },
      signal: AbortSignal.timeout(45000),
    };
    if (bodyParam && method !== "GET") {
      init.body = bodyParam;
      (init.headers as Record<string, string>)["content-type"] =
        url.searchParams.get("ct") || "application/json";
    }

    const r = await fetch(parsed.toString(), init);
    const text = await r.text();
    const ct = r.headers.get("content-type") || "";

    const trim = url.searchParams.get("trim");
    if (trim === "captions" && ct.indexOf("json") >= 0) {
      try {
        const d = JSON.parse(text);
        const play = d.playabilityStatus || (d.playerResponse && JSON.parse(d.playerResponse).playabilityStatus) || null;
        const cap = d.captions || (d.playerResponse && JSON.parse(d.playerResponse).captions) || null;
        return json({
          status: r.status,
          playability: play ? play.status : null,
          reason: play && play.reason ? play.reason : null,
          tracks: cap && cap.playerCaptionsTracklistRenderer
            ? (cap.playerCaptionsTracklistRenderer.captionTracks || []).map((t: Record<string, unknown>) => ({
                lang: t.languageCode, kind: t.kind || "manual", name: (t.name as Record<string, string>)?.simpleText || "",
              }))
            : null,
        });
      } catch (_e) {
        /* fallthrough */
      }
    }

    return json({
      status: r.status,
      contentType: ct,
      url: r.url,
      len: text.length,
      body: text.slice(0, 22000),
    });
  } catch (e) {
    return json({ error: String(e), stack: String((e as Error)?.stack || "") }, 200);
  }
});
