#!/usr/bin/env python3
"""Normalize the recorded character voices in src/assets/audio/.

For every l{N}.mp3 (timings from samples/v-kafe.ru.srt):
  * if the recording is longer than its cue window, time-stretch it with
    atempo to ~95% of the window (pitch-preserving), so the player never
    clips the tail of a phrase;
  * scale loudness so mean_volume lands on TARGET_MEAN_DB, capped so the
    peak stays below -1.5 dBFS (no clipping).

Re-encodes in place as 96 kbps mono mp3 (transparent for speech). Idempotent: a file that already fits
its window and loudness target passes through with ~0 dB gain.
Requires ffmpeg (PATH) or the imageio-ffmpeg pip package.

Usage: python3 scripts/normalize_audio.py [--dry-run]
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from check_audio import AUDIO_DIR, ffmpeg_exe, measure, parse_srt, SRT  # noqa: E402

TARGET_MEAN_DB = -20.0
PEAK_CEILING_DB = -1.5


def main() -> int:
    dry = "--dry-run" in sys.argv
    cues = parse_srt(SRT)
    for i, (start, end, _text) in enumerate(cues):
        path = os.path.join(AUDIO_DIR, f"l{i}.mp3")
        if not os.path.exists(path):
            print(f"l{i}: missing, skipped")
            continue
        win = end - start
        dur, mean, mx, _sils = measure(path)
        filters = []
        tempo = 1.0
        if dur > win - 0.1 and dur > 0:
            tempo = min(1.4, dur / (win * 0.95))
            filters.append(f"atempo={tempo:.4f}")
        gain = TARGET_MEAN_DB - mean
        gain = min(gain, PEAK_CEILING_DB - mx)  # never clip
        gain = max(-10.0, min(16.0, gain))
        if abs(gain) >= 0.05:
            filters.append(f"volume={gain:+.2f}dB")
        label = f"l{i}: dur={dur:.2f}s→{dur/tempo:.2f}s mean={mean:.1f}dB gain={gain:+.1f}dB" + (" (dry-run)" if dry else "")
        print(label)
        if dry or not filters:
            continue
        tmp = tempfile.mktemp(suffix=".mp3")
        subprocess.run(
            [ffmpeg_exe(), "-y", "-i", path, "-af", ",".join(filters), "-ar", "44100", "-b:a", "96k", tmp],
            capture_output=True,
            text=True,
            check=True,
        )
        shutil.move(tmp, path)
    print("done." + (" (dry-run, nothing written)" if dry else ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
