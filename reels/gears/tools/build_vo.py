#!/usr/bin/env python3
"""Assemble the voiceover from per-line TTS clips and derive every timing the reel needs.

    python3 tools/build_vo.py <tag> [--end 29.2] [--lead 0.10] [--gap-min 0.10] [--gap-max 0.30]

reads   script.json, audio/lines_<tag>/line_01.mp3 ...
writes  audio/vo.wav, audio/lines.json, audio/words_new.json, web/words.js

Word times inside a line come from the clip itself: the pauses in the audio are anchored to the
word boundary the syllable model predicts for them, then words are spread by syllable weight
between anchors. No ASR model is needed.
"""
import json
import os
import re
import subprocess
import sys

import numpy as np
import soundfile as sf

SR = 44100
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(HERE)
FFMPEG = os.environ.get('FFMPEG', 'ffmpeg')


def decode(path, tempo=1.0):
    af = [] if abs(tempo - 1) < 1e-6 else ['-af', f'atempo={tempo:.5f}']
    out = subprocess.run([FFMPEG, '-v', 'error', '-i', path, *af, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(out, dtype=np.float32).astype(np.float64)


def envelope(x, hop=0.005, win=0.02):
    h, w = int(hop * SR), int(win * SR)
    n = max(1, (len(x) - w) // h + 1)
    idx = np.arange(n)[:, None] * h + np.arange(w)[None, :]
    idx = np.clip(idx, 0, len(x) - 1)
    return np.sqrt(np.mean(x[idx] ** 2, axis=1)), hop


def trim(x):
    env, hop = envelope(x)
    thr = max(env.max() * 10 ** (-38 / 20), 1e-4)
    on = np.where(env > thr)[0]
    a = max(0, int(on[0] * hop * SR) - int(0.015 * SR))
    b = min(len(x), int((on[-1] * hop + 0.02) * SR) + int(0.04 * SR))
    return x[a:b]


def tighten(x, max_gap=0.40):
    """Cut long internal silences down to `max_gap` (keeping a breath on both sides).
    Returns the new signal and a function that maps an old time to the new timeline."""
    cut = []
    for a, b in pauses(x, min_len=max_gap):
        pre, post = max_gap * .45, max_gap * .55
        if b - a > max_gap + .02:
            cut.append((a + pre, b - post))
    if not cut:
        return x, lambda t: t
    keep = np.ones(len(x), bool)
    for a, b in cut:
        keep[int(a * SR):int(b * SR)] = False
    y = x[keep]

    def remap(t):
        d = 0.0
        for a, b in cut:
            if t >= b:
                d += b - a
            elif t > a:
                d += t - a
                break
            else:
                break
        return t - d
    return y, remap


def pauses(x, min_len=0.11):
    env, hop = envelope(x)
    thr = max(env.max() * 10 ** (-34 / 20), 1e-4)
    quiet = env < thr
    out, i, n = [], 0, len(quiet)
    dur = len(x) / SR
    while i < n:
        if quiet[i]:
            j = i
            while j < n and quiet[j]:
                j += 1
            s, e = i * hop, j * hop + 0.02
            if e - s >= min_len and s > 0.05 and e < dur - 0.05:
                out.append((s, e))
            i = j
        else:
            i += 1
    return out


VOW = re.compile(r'[aeiouy]+')


def syl(s):
    """Rough syllable weight of a spoken token (Roman Urdunglish)."""
    if re.fullmatch(r'[A-Z]{2,}', s):          # acronyms are spelled out: AI -> 2
        return len(s)
    s = re.sub(r'[^a-z ]', ' ', s.lower())
    return max(1, len(VOW.findall(s)))


def word_times(tokens, x):
    """Local (start, end) per token, in seconds of the trimmed clip."""
    dur = len(x) / SR
    w = [syl(t) for t in tokens]
    n = len(w)
    anchors, lo_word, lo_t = {}, 0, 0.0
    for p_s, p_e in pauses(x):
        seg_w = sum(w[lo_word:])
        if seg_w <= 0:
            break
        best, acc = None, 0
        for b in range(lo_word + 1, n):
            acc += w[b - 1]
            t_exp = lo_t + (dur - lo_t) * acc / seg_w
            d = abs(t_exp - (p_s + p_e) / 2)
            if best is None or d < best[0]:
                best = (d, b)
        if best and best[0] <= 0.5:
            anchors[best[1]] = (p_s, p_e)
            lo_word, lo_t = best[1], p_e
    segs, cur, t0 = [], 0, 0.0
    for b in sorted(anchors):
        p_s, p_e = anchors[b]
        segs.append((cur, b, t0, p_s))
        cur, t0 = b, p_e
    segs.append((cur, n, t0, dur))
    times = [None] * n
    for a, b, t0, t1 in segs:
        sw, acc = sum(w[a:b]), 0
        for i in range(a, b):
            s = t0 + (t1 - t0) * acc / sw
            acc += w[i]
            times[i] = (s, t0 + (t1 - t0) * acc / sw)
    return times, anchors


def main():
    tag = sys.argv[1]
    opt = lambda k, d: float(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
    target_end, lead, gap_min, gap_max = opt('--end', 29.2), opt('--lead', 0.10), opt('--gap-min', 0.10), opt('--gap-max', 0.30)
    spec = json.load(open('script.json'))
    lines, n = spec['lines'], len(spec['lines'])
    dur_total = float(spec['duration'])
    src = [f'audio/lines_{tag}/line_{i + 1:02d}.mp3' for i in range(n)]
    for p in src:
        if not os.path.exists(p):
            sys.exit(f'missing {p}')

    extra = [float(l.get('gap_after', 0)) for l in lines[:-1]]
    before = [float(l.get('gap_before', 0)) for l in lines]
    # the voice: a fixed reading pace (default a touch brisk) and every internal
    # silence capped, because TTS leaves 0.4-0.5 s of dead air at every comma.
    # If the read still will not fit, the pace goes up in small steps.
    pace = opt('--pace', 1.12)
    avail = target_end - lead - gap_min * (n - 1) - sum(extra) - sum(before)

    def load(sp):
        out = []
        for p in src:
            out.append(tighten(trim(decode(p, sp)), max_gap=0.34 / sp)[0])
        return out

    tempo = pace
    clips = load(tempo)
    speech = sum(len(c) for c in clips) / SR
    while speech > avail and tempo < 1.6:
        tempo = round(tempo + .05, 2)
        clips = load(tempo)
        speech = sum(len(c) for c in clips) / SR
    gap = min(gap_max, max(gap_min, (target_end - lead - speech - sum(extra) - sum(before)) / (n - 1)))

    vo, t, meta, words = [], 0.0, [], []
    fade = int(0.004 * SR)
    for i, (line, c) in enumerate(zip(lines, clips)):
        c = c.copy()
        c[:fade] *= np.linspace(0, 1, fade)
        c[-fade:] *= np.linspace(1, 0, fade)
        if i == 0:
            vo.append(np.zeros(int(lead * SR)))
            t = lead
        d = len(c) / SR
        toks = [tk[0] for tk in line['tokens']]
        assert ' '.join(toks) == line['say'], f'line {i + 1}: tokens do not match "say"'
        lt, anchors = word_times(toks, c)
        for (s, e), tk in zip(lt, line['tokens']):
            words.append({'w': tk[0], 's': round(t + s, 3), 'e': round(t + e, 3), 'line': i})
        meta.append({'i': i, 'text': line['say'], 'start': round(t, 3), 'end': round(t + d, 3),
                     'pauses': [[round(t + a, 3), round(t + b, 3)] for a, b in anchors.values()]})
        vo.append(c)
        t += d
        if i < n - 1:
            g = gap + extra[i] + (before[i + 1] if i + 1 < n else 0)
            vo.append(np.zeros(int(g * SR)))
            t += g
    vo = np.concatenate(vo)
    vo_end = len(vo) / SR
    sf.write('audio/vo.wav', vo.astype(np.float32), SR)

    # captions: one chunk per entry in "caps"
    def show(tk):
        return tk[1] if len(tk) > 1 else re.sub(r'[^a-z0-9% ]', '', tk[0].lower()).strip()

    caps = []
    for i, line in enumerate(lines):
        lw = [w for w in words if w['line'] == i]
        for ch in line['caps']:
            caps.append({'text': ' '.join(show(line['tokens'][k]) for k in ch), 's': lw[ch[0]]['s'], 'e': lw[ch[-1]]['e'], 'line': i})
    for i, c in enumerate(caps):
        nx = caps[i + 1] if i + 1 < len(caps) else None
        c['e'] = round(nx['s'] if nx and nx['s'] - c['e'] < 0.5 else c['e'] + 0.25, 3)
        c['s'] = round(c['s'], 3)

    # shots: each starts a little before its anchor word
    shots = []
    for sh in spec['shots']:
        if sh['line'] < 0:                       # an outro shot: starts at the end of the voice
            shots.append({'name': sh['name'], 's': round(vo_end, 3)})
            continue
        w = next(w for w in words if w['line'] == sh['line'] and w['w'] == lines[sh['line']]['tokens'][sh['tok']][0])
        shots.append({'name': sh['name'], 's': 0.0 if sh['lead'] == 0 else round(max(0, w['s'] - sh['lead']), 3)})
    for i, sh in enumerate(shots):
        sh['e'] = shots[i + 1]['s'] if i + 1 < len(shots) else dur_total
    if shots[-1]['s'] + 1.0 > dur_total:
        sys.exit('the voiceover does not fit the reel: last shot starts too late')

    # events: [line, token, offset] -> seconds on the reel (line -1 = end of the voiceover)
    def tok_start(l, k):
        if l < 0:
            return vo_end
        return next(w for w in words if w['line'] == l and w['w'] == lines[l]['tokens'][k][0])['s']

    events = {}
    for name, v in spec.get('events', {}).items():
        many = isinstance(v[0], list)
        events[name] = [round(tok_start(l, k) + off, 3) for l, k, off in (v if many else [v])]
        if not many:
            events[name] = events[name][0]
    tok = [[w['s'] for w in words if w['line'] == i] for i in range(n)]

    json.dump(meta, open('audio/lines.json', 'w'), indent=1)
    json.dump(words, open('audio/words_new.json', 'w'), indent=0)
    json.dump({'dur': dur_total, 'vo_end': round(vo_end, 3), 'shots': shots, 'tok': tok, 'caps': caps, 'events': events},
              open('audio/cues.json', 'w'), indent=1)
    with open('web/words.js', 'w') as f:
        f.write('const WORDS=' + json.dumps(words) + ';\n')
        f.write('const CAPS=' + json.dumps(caps) + ';\n')
        f.write('const SHOT_T=' + json.dumps(shots) + ';\n')
        f.write('const TOK=' + json.dumps(tok) + ';\n')
        f.write('const EVT=' + json.dumps(events) + ';\n')
        f.write(f'const DUR={dur_total:.3f};const VO_END={vo_end:.3f};\n')

    print(f'{tag}: speech {speech:.2f}s  tempo x{tempo:.3f}  gap {gap:.3f}s  vo_end {vo_end:.2f}s')
    for m in meta:
        print(f"  L{m['i'] + 1} {m['start']:6.2f}-{m['end']:6.2f}  pauses {m['pauses']}  {m['text']}")
    print('  shots ' + '  '.join(f"{s['name']}@{s['s']:.2f}" for s in shots))
    print('  events ' + '  '.join(f"{k}@{v if not isinstance(v, list) else [round(x, 2) for x in v]}" for k, v in events.items()))
    print('  caps  ' + ' | '.join(f"{c['text']}@{c['s']:.2f}" for c in caps))


if __name__ == '__main__':
    main()
