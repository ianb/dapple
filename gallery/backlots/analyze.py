"""Rebuild the two level curves in memorize-tea.ts with Python 3 and FFmpeg."""

import array
import math
from pathlib import Path
import subprocess

HERE = Path(__file__).resolve().parent
SONG = HERE / "assets/zimpl-memorize.mp3"
ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"


def levels(audio_filter, ceiling):
    raw = subprocess.check_output([
        "ffmpeg", "-loglevel", "error", "-i", str(SONG), "-af", audio_filter,
        "-ar", "16000", "-ac", "1", "-f", "f32le", "-",
    ])
    samples = array.array("f", raw)
    # Measure power in 10 ms windows. Average four at a time for 25 levels
    # per second, treating the last partial window as padded with silence.
    rms = [
        math.sqrt(sum(x * x for x in samples[i:i + 160]) / 160)
        for i in range(0, len(samples), 160)
    ]
    return "".join(
        ALPHABET[min(63, round(63 * sum(rms[i:i + 4]) / 4 / ceiling))]
        for i in range(0, len(rms), 4)
    )


if __name__ == "__main__":
    low = levels("lowpass=f=105", 0.55)
    high = levels("highpass=f=5500", 0.085)
    (HERE / "memorize-tea.ts").write_text(
        "// Generated from the unmodified MP3 by analyze.py\n"
        f'export const alphabet="{ALPHABET}";\n'
        f'export const low="{low}";\n'
        f'export const high="{high}";\n',
        encoding="utf-8",
    )
