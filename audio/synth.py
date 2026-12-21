"""Synthesizes all music and ambience for The Second Lantern.
Everything here is generated from math (no samples), so the audio is original and free to use.
Output: WAV files in out/, then mp3 via ffmpeg.
"""
import numpy as np, os, sys
from scipy.signal import fftconvolve, butter, sosfilt

SR = 32000
OUT = sys.argv[1] if len(sys.argv) > 1 else 'out'
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)

SA = 146.83  # D3
def hz(semi, octave=0):
    return SA * 2 ** ((semi + 12 * octave) / 12)

def env_adsr(n, a, d, s, r, sus_len):
    a, d, r = int(a * SR), int(d * SR), int(r * SR)
    e = np.zeros(n)
    sl = max(0, int(sus_len * SR) - a - d)
    seg = np.concatenate([np.linspace(0, 1, max(a, 1)), np.linspace(1, s, max(d, 1)), np.full(sl, s), np.linspace(s, 0, max(r, 1))])
    m = min(n, len(seg)); e[:m] = seg[:m]
    return e

def lowpass(x, f, order=2):
    return sosfilt(butter(order, f / (SR / 2), 'low', output='sos'), x)
def highpass(x, f, order=2):
    return sosfilt(butter(order, f / (SR / 2), 'high', output='sos'), x)
def bandpass(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo / (SR / 2), hi / (SR / 2)], 'band', output='sos'), x)

# ------------------------------------------------------------------ instruments
def flute(freqs, durs, vib=0.006, breath=0.05, bright=1.0):
    """bansuri-like voice with gentle glides between notes. freqs/durs per note; 0 freq = rest"""
    total = int(sum(durs) * SR) + int(1.0 * SR)
    f = np.zeros(total); amp = np.zeros(total)
    pos = 0; last = None
    for fr, du in zip(freqs, durs):
        n = int(du * SR)
        if fr > 0:
            start = last if last else fr
            gl = min(n, int(0.07 * SR))
            seg = np.full(n, fr, dtype=float)
            seg[:gl] = np.geomspace(start, fr, gl) if last else fr
            f[pos:pos + n] = seg
            e = env_adsr(n + int(0.25 * SR), 0.06 if last is None else 0.03, 0.1, 0.85, 0.22, du)
            amp[pos:pos + len(e)] = np.maximum(amp[pos:pos + len(e)], e[:total - pos])
            last = fr
        else:
            last = None
        pos += n
    # hold pitch through release
    for i in range(1, total):
        if f[i] == 0: f[i] = f[i - 1]
    t = np.arange(total) / SR
    vibr = 1 + vib * np.sin(2 * np.pi * 5.2 * t) * np.clip(amp, 0, 1)
    ph = 2 * np.pi * np.cumsum(f * vibr) / SR
    tone = np.sin(ph) + 0.22 * bright * np.sin(2 * ph) + 0.07 * bright * np.sin(3 * ph)
    noise = bandpass(rng.standard_normal(total), 900, 4200) * breath
    return (tone + noise * (0.4 + amp)) * amp * 0.5

def ks_pluck(fr, dur, decay=0.996, bright=0.5, buzz=0.0):
    n = int(dur * SR); N = max(2, int(SR / fr))
    buf = rng.uniform(-1, 1, N)
    buf = lowpass(buf, 1000 + 6000 * bright, 1) if N > 8 else buf
    out = np.zeros(n + N)
    out[:N] = buf
    i = N
    while i < n:
        blk = out[i - N:i]
        nxt = decay * 0.5 * (blk + np.concatenate([blk[1:], out[i:i + 1]]))
        m = min(N, n - i)
        out[i:i + m] = nxt[:m]
        i += m
    y = out[:n]
    if buzz:  # tanpura jawari-ish shimmer
        y = y + buzz * np.tanh(4 * y) * np.sin(2 * np.pi * np.arange(n) / SR * fr * 8) * 0.15
    y *= np.linspace(1, 0.0, n) ** 0.5
    return y

def bell(fr, dur, a=0.4):
    n = int(dur * SR); t = np.arange(n) / SR
    y = np.zeros(n)
    for ratio, g, dk in [(1, 1, 1.6), (2.76, 0.4, 2.6), (5.4, 0.18, 4), (8.9, 0.08, 6)]:
        y += g * np.sin(2 * np.pi * fr * ratio * t) * np.exp(-t * dk)
    y *= np.minimum(1, t / 0.004)
    return y * a

def drum(kind, dur=0.6):
    n = int(dur * SR); t = np.arange(n) / SR
    if kind == 'dha':  # low, pitch falls
        f = 70 + 60 * np.exp(-t * 18)
        y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)
        y += 0.3 * lowpass(rng.standard_normal(n), 800) * np.exp(-t * 40)
        return y * 0.9
    if kind == 'na':  # ringing high
        y = np.sin(2 * np.pi * 420 * t) * np.exp(-t * 14) + 0.5 * np.sin(2 * np.pi * 860 * t) * np.exp(-t * 22)
        y += 0.4 * highpass(rng.standard_normal(n), 2000) * np.exp(-t * 80)
        return y * 0.45
    if kind == 'ti':
        y = highpass(rng.standard_normal(n), 3000) * np.exp(-t * 60)
        return y * 0.25

def pad(freqs, dur, vol=0.12):
    n = int(dur * SR); t = np.arange(n) / SR
    y = np.zeros(n)
    for f in freqs:
        for det in (-0.12, 0.12):
            y += np.sin(2 * np.pi * (f + det) * t + rng.uniform(0, 6))
    y = lowpass(y, 1400)
    e = np.minimum(1, t / 1.5) * np.minimum(1, (dur - t) / 1.5)
    return y * e * vol / len(freqs)

def reverb(x, secs=2.4, mix=0.32, damp=3000):
    n = int(secs * SR)
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / SR * (6.9 / secs))
    ir = lowpass(ir, damp)
    ir[:int(0.012 * SR)] = 0
    ir /= np.sqrt(np.sum(ir ** 2))
    wet = fftconvolve(x, ir)[:len(x)]
    return x * (1 - mix) + wet * mix * 1.4

def place(buf, y, t0):
    i = int(t0 * SR)
    if i < 0: y = y[-i:]; i = 0
    m = min(len(y), len(buf) - i)
    if m > 0: buf[i:i + m] += y[:m]

# ------------------------------------------------------------------ composition helpers
SCALES = {
    'bhupali': [0, 2, 4, 7, 9],
    'shivaranjani': [0, 2, 3, 7, 9],
    'durga': [0, 2, 5, 7, 9],
    'malkauns': [0, 3, 5, 8, 10],
}

def degree_to_semi(scale, d):
    o, i = divmod(d, len(scale))
    return scale[i] + 12 * o

def make_phrases(scale, bars, beats, seed, density=0.6, home=0):
    """random-walk melody that rests and returns home; returns list of (beat_start, beats_len, degree)"""
    r = np.random.default_rng(seed)
    notes = []; d = home + 5
    b = 0.0
    total = bars * beats
    while b < total - 0.01:
        phrase_end = min(total, b + beats * 2)
        while b < phrase_end - 0.01:
            ln = r.choice([0.5, 1, 1, 1.5, 2], p=[0.15, 0.35, 0.2, 0.15, 0.15])
            if b + ln > phrase_end: ln = phrase_end - b
            step = r.choice([-2, -1, -1, 0, 1, 1, 2], p=[0.1, 0.25, 0.1, 0.05, 0.25, 0.15, 0.1])
            d = int(np.clip(d + step, home + 2, home + 10))
            if r.random() < density:
                notes.append((b, ln, d))
            b += ln
        # cadence: land on home or fifth, then breathe
        if notes:
            notes[-1] = (notes[-1][0], notes[-1][1] + 0.5, home + 5 if r.random() < 0.6 else home + 8)
        b += beats * r.choice([0.5, 1])
    return notes

def render_loop(name, L, X, events_fn, master=0.8, rev=(2.4, 0.32)):
    """render 3 cycles of a periodic piece, keep [L, 2L+X] so the head carries the reverb of the
    previous cycle and the tail is the start of the next one (for a crossfade in the game)."""
    total = 3 * L + 4
    buf = np.zeros(int(total * SR))
    for c in range(3):
        events_fn(buf, c * L)
    buf = reverb(buf, *rev)
    seg = buf[int(L * SR):int((2 * L + X) * SR)]
    seg = seg / (np.max(np.abs(seg)) + 1e-9) * master
    write(name, seg)

def write(name, y):
    import wave
    y16 = (np.clip(y, -1, 1) * 32767).astype(np.int16)
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(y16.tobytes())
    print('wrote', name, round(len(y) / SR, 2), 's')

# ------------------------------------------------------------------ pieces
def tanpura(buf, t0, L, beat, vol=0.18, pa=7):
    """Pa - Sa' - Sa' - Sa, round and round"""
    seq = [hz(pa - 12), hz(0), hz(0), hz(-12)]
    t = 0; i = 0
    while t < L - 0.01:
        place(buf, ks_pluck(seq[i % 4], beat * 4.5, decay=0.9985, bright=0.35, buzz=1.0) * vol, t0 + t)
        t += beat; i += 1

def melody_events(scale, notes, beat, oct_shift, vol, voice='flute', seed=0, bright=1.0):
    def fn(buf, t0):
        if voice == 'flute':
            # group consecutive notes into legato phrases
            phrases = []; cur = []
            for (b, ln, d) in notes:
                if cur and abs(cur[-1][0] + cur[-1][1] - b) > 0.01:
                    phrases.append(cur); cur = []
                cur.append((b, ln, d))
            if cur: phrases.append(cur)
            for ph in phrases:
                fr = [hz(degree_to_semi(scale, d) + 12 * oct_shift - 12) for (_, _, d) in ph]
                du = [ln * beat for (_, ln, _) in ph]
                place(buf, flute(fr, du, bright=bright) * vol, t0 + ph[0][0] * beat)
        elif voice == 'pluck':
            for (b, ln, d) in notes:
                fr = hz(degree_to_semi(scale, d) + 12 * oct_shift - 12)
                place(buf, ks_pluck(fr, max(1.2, ln * beat * 1.6), decay=0.997, bright=0.7) * vol, t0 + b * beat)
        elif voice == 'bell':
            for (b, ln, d) in notes:
                fr = hz(degree_to_semi(scale, d) + 12 * oct_shift - 12)
                place(buf, bell(fr, 3.5, 0.5) * vol, t0 + b * beat)
    return fn

def drums_events(pattern, beat, bars, beats, vol):
    def fn(buf, t0):
        for bar in range(bars):
            for (pos, kind) in pattern:
                place(buf, drum(kind) * vol, t0 + (bar * beats + pos) * beat)
    return fn

def piece(name, scale, bpm, bars, seed, voices, drone_vol=0.18, drums=None, pads=None, master=0.8, rev=(2.4, 0.32), density=0.6):
    beat = 60 / bpm; beats = 4
    L = bars * beats * beat; X = 2.5
    notes = make_phrases(SCALES[scale], bars, beats, seed, density)
    fns = [lambda buf, t0: tanpura(buf, t0, L, beat * 2, drone_vol)]
    for v in voices:
        kind, octs, vol = v[0], v[1], v[2]
        nn = notes if len(v) < 4 else make_phrases(SCALES[scale], bars, beats, seed + v[3], density * 0.8)
        fns.append(melody_events(SCALES[scale], nn, beat, octs, vol, kind))
    if drums:
        fns.append(drums_events(drums[0], beat, bars, beats, drums[1]))
    if pads:
        def padfn(buf, t0):
            ch_dur = L / len(pads)
            for i, ch in enumerate(pads):
                place(buf, pad([hz(s) for s in ch], ch_dur + 1.5, pads_vol), t0 + i * ch_dur - 0.75)
        pads_vol = 0.5
        fns.append(padfn)
    def events(buf, t0):
        for f in fns: f(buf, t0)
    render_loop(name, L, X, events, master, rev)
    return L, X

LOOPS = {}
TALA = [(0, 'dha'), (1, 'na'), (1.5, 'ti'), (2, 'na'), (3, 'dha'), (3.5, 'na')]
SOFT_TALA = [(0, 'dha'), (2, 'na'), (3, 'ti')]

LOOPS['music_title'] = piece('music_title', 'bhupali', 64, 14, 11, [('flute', 1, 0.55)], pads=[[0, 7, 16], [-3, 4, 12], [-5, 2, 11], [0, 7, 14]])
LOOPS['music_ch1'] = piece('music_ch1', 'shivaranjani', 60, 14, 21, [('flute', 1, 0.6), ('pluck', 0, 0.25, 5)], pads=[[0, 7, 15], [-3, 3, 10], [-5, 2, 10], [0, 3, 7]])
LOOPS['music_ch2'] = piece('music_ch2', 'bhupali', 84, 18, 31, [('pluck', 1, 0.45), ('flute', 1, 0.35, 3)], drums=(TALA, 0.35), density=0.7)
LOOPS['music_ch3'] = piece('music_ch3', 'durga', 66, 14, 41, [('flute', 1, 0.5), ('pluck', 0, 0.3, 7)], drums=(SOFT_TALA, 0.25), pads=[[0, 7, 14], [-7, 0, 9], [5, 9, 12], [0, 7, 14]], rev=(3.0, 0.38))
LOOPS['music_ch4'] = piece('music_ch4', 'malkauns', 56, 12, 51, [('bell', 1, 0.35), ('flute', 1, 0.4, 9)], pads=[[0, 3, 10], [-4, 3, 8], [-2, 5, 10], [0, 3, 10]], rev=(3.4, 0.42), density=0.5)
LOOPS['music_end'] = piece('music_end', 'bhupali', 62, 14, 61, [('flute', 1, 0.5), ('bell', 2, 0.15, 4)], pads=[[0, 4, 7, 12], [-3, 4, 9], [-5, 2, 7, 11], [0, 4, 7, 12]], rev=(3.0, 0.38))

# ------------------------------------------------------------------ ambience
def amb(name, L, gen, X=1.5, master=0.7):
    total = L + X
    y = gen(int(total * SR))
    # make it loop: the last X seconds crossfade into the first in the game
    y = y / (np.max(np.abs(y)) + 1e-9) * master
    write(name, y)
    LOOPS[name] = (L, X)

def brown(n):
    w = rng.standard_normal(n); b = np.cumsum(w); b -= lowpass(b, 0.5, 1); return b / (np.max(np.abs(b)) + 1e-9)

def gen_river(n):
    t = np.arange(n) / SR
    y = lowpass(brown(n), 700) * (0.7 + 0.3 * np.sin(2 * np.pi * 0.11 * t))
    lap = bandpass(rng.standard_normal(n), 300, 1500)
    gate = np.zeros(n)
    for s in rng.uniform(0, n / SR - 1, 14):
        i = int(s * SR); m = int(0.5 * SR); gate[i:i + m] += np.hanning(m)[:n - i] * rng.uniform(0.3, 1)
    return y * 0.8 + lap * gate * 0.35

def chirp(dur, f0, f1):
    n = int(dur * SR); t = np.arange(n) / SR
    f = np.geomspace(f0, f1, n) * (1 + 0.05 * np.sin(2 * np.pi * 40 * t))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.hanning(n)

def gen_birds(n):
    y = lowpass(rng.standard_normal(n), 400) * 0.08 + gen_river(n) * 0.25
    for s in rng.uniform(0, n / SR - 1, 26):
        base = rng.uniform(2400, 4200)
        for k in range(rng.integers(2, 5)):
            c = chirp(rng.uniform(0.05, 0.12), base, base * rng.uniform(0.7, 1.4))
            place(y, c * rng.uniform(0.15, 0.35), s + k * 0.13)
    # a far cuckoo-like call
    for s in rng.uniform(2, n / SR - 2, 2):
        place(y, chirp(0.35, 900, 760) * 0.25, s); place(y, chirp(0.45, 760, 640) * 0.25, s + 0.42)
    return y

def gen_wind(n):
    t = np.arange(n) / SR
    w = rng.standard_normal(n)
    y = np.zeros(n)
    for lo, hi, g, rate in [(200, 600, 1, 0.07), (500, 1400, 0.5, 0.13)]:
        y += bandpass(w, lo, hi) * g * (0.55 + 0.45 * np.sin(2 * np.pi * rate * t + rng.uniform(0, 6)))
    return y

def gen_night(n):
    t = np.arange(n) / SR
    y = gen_river(n) * 0.35
    for f, rate, ph, g in [(4300, 28, 0, 0.12), (4700, 31, 1.2, 0.09), (3900, 24, 2.1, 0.07)]:
        pulse = (np.sin(2 * np.pi * rate * t) > 0.3).astype(float)
        chirpgate = (np.sin(2 * np.pi * 0.7 * t + ph) > 0).astype(float)
        y += np.sin(2 * np.pi * f * t) * lowpass(pulse * chirpgate, 300) * g
    # frogs
    for s in rng.uniform(0, n / SR - 1, 10):
        m = int(0.18 * SR); tt = np.arange(m) / SR
        place(y, np.sin(2 * np.pi * (180 + 40 * np.sin(2 * np.pi * 25 * tt)) * tt) * np.hanning(m) * 0.2, s)
    return y

def gen_room(n):
    t = np.arange(n) / SR
    y = lowpass(rng.standard_normal(n), 300) * 0.25
    for k in range(int(n / SR)):  # slow clock tick
        place(y, highpass(rng.standard_normal(int(0.02 * SR)), 2500) * np.exp(-np.arange(int(0.02 * SR)) / SR * 300) * 0.4, k + 0.03)
    return y

amb('amb_river', 16, gen_river)
amb('amb_birds', 18, gen_birds)
amb('amb_wind', 16, gen_wind)
amb('amb_night', 16, gen_night)
amb('amb_room', 12, gen_room, master=0.4)

import json
json.dump({k: [round(v[0], 4), v[1]] for k, v in LOOPS.items()}, open(os.path.join(OUT, 'loops.json'), 'w'))
print(json.dumps({k: [round(v[0], 3), v[1]] for k, v in LOOPS.items()}))
