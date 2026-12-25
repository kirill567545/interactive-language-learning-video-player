#!/usr/bin/env python3
"""QA-check the recorded character voices in src/assets/audio/.

For every cue (timings + text from samples/v-kafe.ru.srt) this reports:
  * audio duration vs the cue window (audio longer than the window gets
    its tail cut off by the player -> defect)
  * mean / peak loudness (volumedetect) — phrases should sit in a tight band
  * long internal silences (awkward pauses inside a phrase)
  * reading tempo (chars/sec) outliers

Exits non-zero when defects are found, so it can gate CI/release.
Note: true ASR transcription needs a speech model (e.g. Whisper) downloaded
separately; this script covers duration/loudness/silence heuristics, which
is what caught the clipped «я хочу капучино» (l10) and the -34 dB take (l25).

Requires ffmpeg (PATH) or the imageio-ffmpeg pip package.
Usage: python3 scripts/check_audio.py
"""
import json
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO_DIR = os.path.join(ROOT, "src", "assets", "audio")
SRT = os.path.join(ROOT, "samples", "v-kafe.ru.srt")


def ffmpeg_exe() -> str:
    exe = shutil.which("ffmpeg")
    if exe:
        return exe
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception as exc:  # pragma: no cover
        raise SystemExit("ffmpeg not found: install ffmpeg or `pip install imageio-ffmpeg`") from exc


def run_ffmpeg(args) -> str:
    return subprocess.run([ffmpeg_exe(), *args], capture_output=True, text=True).stderr


def parse_srt(path):
    cues = []
    for block in open(path, encoding="utf-8").read().strip().split("\n\n"):
        lines = block.split("\n")
        if len(lines) < 3:
            continue
        m = re.match(r"(\d+):(\d+):(\d+),(\d+) --> (\d+):(\d+):(\d+),(\d+)", lines[1])
        if not m:
            continue

        def ts(g):
            return int(g[0]) * 3600 + int(g[1]) * 60 + int(g[2]) + int(g[3]) / 1000

        cues.append((ts(m.groups()[:4]), ts(m.groups()[4:]), " ".join(lines[2:])))
    return cues


def measure(path):
    err = run_ffmpeg(["-i", path, "-af", "volumedetect", "-f", "null", "-"])
    dur_m = re.search(r"Duration: (\d+):(\d+):([\d.]+)", err)
    dur = int(dur_m.group(1)) * 3600 + int(dur_m.group(2)) * 60 + float(dur_m.group(3)) if dur_m else 0.0

    def vol(name):
        m = re.search(rf"{name}_volume: (-?[\d.]+|-inf) dB", err)
        return float(m.group(1)) if m and m.group(1) != "-inf" else -999.0

    err2 = run_ffmpeg(["-i", path, "-af", "silencedetect=noise=-42dB:d=0.8", "-f", "null", "-"])
    long_sils = [
        (round(float(a), 2), round(float(c), 2))
        for a, _b, c in re.findall(r"silence_start: ([\d.]+).*?silence_end: ([\d.]+) \| silence_duration: ([\d.]+)", err2, re.S)
        if float(c) >= 0.8
    ]
    return dur, vol("mean"), vol("max"), long_sils


def main() -> int:
    cues = parse_srt(SRT)
    defects = []
    means = []
    print(f"{'cue':<5} {'win':>5} {'dur':>6} {'mean':>7} {'max':>7} {'ch/s':>5}  flags  text")
    for i, (start, end, text) in enumerate(cues):
        path = os.path.join(AUDIO_DIR, f"l{i}.mp3")
        if not os.path.exists(path):
            print(f"l{i:<4} MISSING FILE")
            defects.append(f"l{i}: missing mp3")
            continue
        dur, mean, mx, sils = measure(path)
        win = end - start
        plain = text.replace("\u0301", "")
        cps = len(plain) / dur if dur else 0
        means.append(mean)
        flags = []
        if dur > win + 0.15:
            flags.append("OVER-WINDOW")
            defects.append(f"l{i}: audio {dur:.2f}s exceeds cue window {win:.1f}s (tail clipped)")
        if sils:
            flags.append(f"SILENCE{sils}")
            defects.append(f"l{i}: long internal silence {sils}")
        if cps and (cps < 5 or cps > 18):
            flags.append(f"TEMPO {cps:.1f}")
        print(f"l{i:<4} {win:5.1f} {dur:6.2f} {mean:7.1f} {mx:7.1f} {cps:5.1f}  {' '.join(flags):<18} {plain[:44]}")
    if means:
        spread = max(means) - min(means)
        print(f"\nmean_volume spread: {spread:.1f} dB (min {min(means):.1f}, max {max(means):.1f})")
        if spread > 6:
            defects.append(f"loudness spread {spread:.1f} dB > 6 dB — run scripts/normalize_audio.py")
    if defects:
        print("\nDEFECTS:")
        for d in defects:
            print(" -", d)
        return 1
    print("\nOK: all recordings fit their cue windows and loudness is aligned.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
