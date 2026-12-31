"""Opt-in real offline media smoke: synthetic speech and printed text only.

Run with the installed media Python interpreter. The default local fixture is the
original synthetic RU sample made in media-preflight; no microphone/user DB/cloud.
"""
from __future__ import annotations

import argparse
from fractions import Fraction
import io
import json
from pathlib import Path
import sys
import time
import wave

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
import media_ai
import speech_asr


def pcm_from_wav(raw):
    import av
    import numpy as np
    resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
    chunks = []
    with av.open(io.BytesIO(raw), format="wav") as container:
        for frame in container.decode(audio=0):
            frame.pts = None
            chunks.extend(x.to_ndarray().reshape(-1).copy() for x in resampler.resample(frame))
        chunks.extend(x.to_ndarray().reshape(-1).copy() for x in resampler.resample(None))
    return np.concatenate(chunks).astype(np.int16)


def encoded(samples, fmt, codec, video=False):
    import av
    import numpy as np
    output = io.BytesIO()
    with av.open(output, "w", format=fmt) as container:
        if video:
            visual = container.add_stream("mpeg4", rate=2)
            visual.width = visual.height = 64
            visual.pix_fmt = "yuv420p"
        sound = container.add_stream(codec, rate=16000)
        sound.codec_context.layout = "mono"
        for offset in range(0, len(samples), 1024):
            frame = av.AudioFrame.from_ndarray(samples[offset:offset+1024].reshape(1,-1),format="s16",layout="mono")
            frame.sample_rate = 16000
            frame.pts = offset
            frame.time_base = Fraction(1,16000)
            for packet in sound.encode(frame):
                container.mux(packet)
        for packet in sound.encode(None):
            container.mux(packet)
        if video:
            for index in range(max(1, int(len(samples)/8000))):
                frame = av.VideoFrame.from_ndarray(np.full((64,64,3), (index*8)%255,dtype=np.uint8),format="rgb24")
                frame.pts = index
                frame.time_base = Fraction(1,2)
                for packet in visual.encode(frame):
                    container.mux(packet)
            for packet in visual.encode(None):
                container.mux(packet)
    return output.getvalue()


def sample_image(fmt, lines):
    from PIL import Image, ImageDraw, ImageFont
    candidates = [Path("C:/Windows/Fonts/arial.ttf"), Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")]
    font_path = next((p for p in candidates if p.is_file()), None)
    if font_path is None:
        raise RuntimeError("A local Cyrillic-capable font is required for this synthetic OCR fixture.")
    image = Image.new("RGB",(1400,320),"white")
    draw=ImageDraw.Draw(image)
    font=ImageFont.truetype(str(font_path),52)
    for index,line in enumerate(lines):
        draw.text((40,32+index*100),line,fill="black",font=font)
    output=io.BytesIO()
    image.save(output,format=fmt)
    return output.getvalue()


def check_transcript(kind, data, locale):
    started=time.monotonic()
    result=media_ai.transcribe_media(data,locale)
    text=result["transcript"].lower()
    assert result["language"]=="ru" and "список" in text and "перв" in text, result
    assert result["segments"] and all(0<=s["start"]<=s["end"]<=result["durationSeconds"] for s in result["segments"])
    print(json.dumps({"format":kind,"seconds":round(time.monotonic()-started,2),**result},ensure_ascii=False),flush=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--audio-fixture",type=Path,default=ROOT/"backend/speech_runtime/media-preflight/sample-ru.wav")
    options=parser.parse_args()
    raw=options.audio_fixture.read_bytes()
    samples=pcm_from_wav(raw)
    status=media_ai.media_status()
    assert status["transcription"]["available"] and status["ocr"]["available"],status
    check_transcript("wav",raw,"ru")
    for fmt,codec,video in (("mp3","libmp3lame",False),("mp4","aac",True),("avi","pcm_s16le",True)):
        check_transcript(fmt,encoded(samples,fmt,codec,video),"auto")
    for fmt,locale,lines in (("PNG","ru",["Функция объединяет данные.","Результат: 42. Python test"]),
                             ("BMP","en",["Local study notes","Climate and energy: 42"]),
                             ("JPEG","auto",["Функция объединяет данные.","Результат: 42. Python test"])):
        start=time.monotonic()
        result=media_ai.extract_image_text(sample_image(fmt,lines),locale)
        assert "42" in result["text"] and ("Local study notes" in result["text"] if locale=="en" else "Результат" in result["text"]), result
        print(json.dumps({"format":fmt,"seconds":round(time.monotonic()-start,2),**result},ensure_ascii=False),flush=True)
    w=io.BytesIO()
    with wave.open(w,"wb") as file:
        file.setnchannels(1);file.setsampwidth(2);file.setframerate(16000);file.writeframes(samples.tobytes())
    start=time.monotonic()
    result=speech_asr.transcribe(w.getvalue(),"ru-RU")
    assert result["locale"]=="ru-RU" and "список" in result["transcript"].lower() and result["words"],result
    print(json.dumps({"format":"vosk-ru","seconds":round(time.monotonic()-start,2),**result},ensure_ascii=False),flush=True)
    print("PASS: real local WAV/MP3/MP4-video/AVI-video, PNG/BMP/JPEG OCR, Vosk RU; no user recordings.",flush=True)


if __name__=="__main__":
    main()
