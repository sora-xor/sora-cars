"""Make or verify a black MP4 carrying an aligned vocal. Never submit a job."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile
import wave

import numpy as np

RATE, FPS = 48000, 24
FF = ["ffmpeg", "-nostdin", "-v", "error", "-xerror"]


def require(test, message):
    if not test:
        raise SystemExit(message)


def validate(video, pcm, seconds):
    tracks = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_streams", "-of", "json", video
    ]))["streams"]
    require(len(tracks) == 2 and {s["codec_type"] for s in tracks} == {"video", "audio"},
            "Expected one video track and one vocal track")
    a, v = sorted(tracks, key=lambda s: s["codec_type"])
    require((v["codec_name"], v["width"], v["height"], v["avg_frame_rate"], int(v["nb_frames"]))
            == ("h264", 1280, 720, "24/1", seconds * FPS), "Unexpected picture or frame count")
    require((a["codec_name"], a["channels"], int(a["sample_rate"])) == ("aac", 1, RATE),
            "Expected mono AAC at 48 kHz")
    require(all(float(s["start_time"]) == 0 and abs(float(s["duration"]) - seconds) < 1 / RATE
                for s in tracks), "Timing changed in the MP4")
    # Check each decoded frame, including the head and tail.
    frames = subprocess.check_output(FF + ["-i", video, "-an", "-vf", "scale=64:36",
                                           "-pix_fmt", "rgb24", "-f", "rawvideo", "-"])
    require(len(frames) == 64 * 36 * 3 * seconds * FPS and max(frames) <= 3,
            "Reference picture must stay black")
    raw = subprocess.check_output(FF + ["-i", video, "-vn", "-f", "f32le", "-"])
    y = np.frombuffer(raw, dtype="<f4")[:len(pcm)].astype(float)
    require(y.shape == pcm.shape and np.isfinite(y).all(), "Incomplete audio decode")
    similarity = np.dot(pcm, y) / max(np.linalg.norm(pcm) * np.linalg.norm(y), 1e-15)
    n = 1 << (2 * len(pcm) - 1).bit_length()
    cross = np.fft.irfft(np.fft.rfft(y, n) * np.fft.rfft(pcm, n).conj(), n)
    lag = (int(cross.argmax()) + n // 2) % n - n // 2
    require(similarity > .99 and lag == 0, f"Wrong audio or offset ({similarity:.5f}, {lag} samples)")
    print(f"{seconds * FPS} black frames, {seconds}s, correlation {similarity:.6f}, lag {lag} samples")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("wav", type=Path, help="Pre-cut mono PCM16, 48 kHz, 2 to 30 whole seconds")
    p.add_argument("mp4", type=Path)
    p.add_argument("--check", action="store_true", help="Verify an existing file without writing")
    p.add_argument("--sha256", help="Verify the chosen WAV against its previously saved digest")
    args = p.parse_args()
    digest = hashlib.sha256(args.wav.read_bytes()).hexdigest()
    if args.sha256:
        require(digest == args.sha256.lower(), "Input WAV differs from the approved vocal")
    with wave.open(str(args.wav), "rb") as wav:
        require((wav.getnchannels(), wav.getsampwidth(), wav.getframerate()) == (1, 2, RATE),
                "Use mono 48 kHz PCM16 WAV")
        seconds, remainder = divmod(wav.getnframes(), RATE)
        require(2 <= seconds <= 30 and not remainder, "Choose 2–30 whole seconds including handles")
        pcm = np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2").astype(float) / 32768
    require(len(pcm) == RATE * seconds and np.max(np.abs(pcm)) > .001, "Silent or short vocal")
    print("WAV SHA-256", digest)
    if args.check:
        validate(args.mp4, pcm, seconds)
        return
    require(args.mp4.suffix.lower() == ".mp4" and not args.mp4.exists(),
            "Give a new .mp4 path or use --check")
    with tempfile.TemporaryDirectory(dir=args.mp4.parent) as tmp:
        clip = Path(tmp) / "guide.mp4"
        subprocess.run(FF + ["-f", "lavfi", "-i", f"color=c=black:s=1280x720:r={FPS}:d={seconds}",
                             "-i", args.wav, "-map", "0:v", "-map", "1:a", "-map_metadata", "-1",
                             "-c:v", "libx264", "-preset", "fast", "-pix_fmt", "yuv420p",
                             "-c:a", "aac", "-b:a", "192k", "-movie_timescale", str(RATE),
                             "-movflags", "+faststart", clip], check=True)
        validate(clip, pcm, seconds)
        # Refuse to overwrite even if another job finished while encoding.
        os.link(clip, args.mp4)
    print("Saved", args.mp4)


if __name__ == "__main__":
    main()
