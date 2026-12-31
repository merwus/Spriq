"""Explicit setup of free local speech engines and verified model downloads.

Only setup invokes the network. The regular backend never installs dependencies
or downloads models on an incoming request. Run with Python 3.11–3.14.
"""
from __future__ import annotations

import argparse
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
VENV = BACKEND / ".speech-venv"


def venv_python() -> Path:
    return VENV / ("Scripts/python.exe" if sys.platform == "win32" else "bin/python")


def run(*args: str | Path):
    subprocess.run([str(x) for x in args], cwd=ROOT, check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--models-only", action="store_true", help="Download or verify the model files using an existing isolated speech environment.")
    parser.add_argument("--dependencies-only", action="store_true", help="Install only the isolated Python engine dependencies.")
    parser.add_argument("--check", action="store_true", help="Check availability without downloads or model loading.")
    parser.add_argument("--asr-mirror", action="store_true", help="Explicitly use the pinned, hash-verified Vosk mirror when the publisher host is unreachable.")
    args = parser.parse_args()
    if args.check:
        sys.path.insert(0, str(BACKEND))
        import json
        from speech_tts import get_tts_voices
        from speech_asr import get_asr_languages
        print(json.dumps({"tts": get_tts_voices(), "asr": get_asr_languages()}, ensure_ascii=True, indent=2))
        return
    if args.models_only and args.dependencies_only:
        parser.error("Choose at most one setup-only mode.")
    python = venv_python()
    if not args.models_only:
        if not python.is_file():
            run(sys.executable, "-m", "venv", VENV)
        run(python, "-m", "pip", "install", "--disable-pip-version-check", "-r", BACKEND / "requirements-speech.txt")
    if not python.is_file():
        parser.error("First install the isolated speech dependencies.")
    if not args.dependencies_only:
        run(python, ROOT / "scripts" / "setup_speech_voices.py")
        run(python, ROOT / "scripts" / "setup_speech_recognition.py", *(["--mirror"] if args.asr_mirror else []))
    print("Speech setup finished. Run python scripts/setup_speech.py --check for availability.")


if __name__ == "__main__":
    main()
