"""Opt-in end-to-end voice conversation smoke: synthetic utterances only, no recordings or user data retained.

Run against a locally started Spriq frontend/backend after installing the voice and AI models.
    python scripts/check_voice_conversation.py --base http://localhost:5173 --profile quality
"""
from __future__ import annotations

import argparse
import io
import json
import math
import struct
import time
import urllib.parse
import urllib.request
import wave

CASES = (
    ('en-US', 'Hello, I would like a coffee.'),
    ('de-DE', 'Guten Tag, ich möchte einen Kaffee.'),
    ('fr-FR', 'Bonjour, je voudrais un café.'),
    ('es-ES', 'Hola, quisiera un café.'),
    ('zh-CN', '你好，我想喝一杯咖啡。'),
)


def pcm16_mono_16k(data: bytes) -> bytes:
    """Convert authenticated Piper WAV in memory; no temporary audio paths."""
    with wave.open(io.BytesIO(data), 'rb') as src:
        channels, rate, count = src.getnchannels(), src.getframerate(), src.getnframes()
        if src.getsampwidth() != 2 or not (1 <= channels <= 2) or not (8000 <= rate <= 48000) or count > rate * 15:
            raise ValueError('Unexpected synthetic WAV format')
        samples = struct.unpack('<' + 'h' * (count * channels), src.readframes(count))
    mono = [sum(samples[i:i+channels]) / channels for i in range(0, len(samples), channels)]
    ratio = rate / 16000
    out = []
    for i in range(math.floor(len(mono) / ratio)):
        pos = i * ratio
        j = int(pos)
        v = mono[j] * (1-(pos-j)) + mono[min(j+1,len(mono)-1)] * (pos-j)
        out.append(max(-32768,min(32767,round(v))))
    stream = io.BytesIO()
    with wave.open(stream, 'wb') as dst:
        dst.setnchannels(1); dst.setsampwidth(2); dst.setframerate(16000)
        dst.writeframes(struct.pack('<' + 'h' * len(out), *out))
    return stream.getvalue()


def request(base: str, path: str, body=None, raw=None, mime='application/json', timeout=100):
    if body is not None:
        raw = json.dumps(body, ensure_ascii=False).encode('utf-8')
    origin = urllib.parse.urlsplit(base)
    headers = {'Origin':f'{origin.scheme}://{origin.netloc}','Content-Type':mime}
    return urllib.request.urlopen(urllib.request.Request(base + path, data=raw, headers=headers), timeout=timeout)


def json_request(base, path, body=None, **kw):
    with request(base, path, body, **kw) as response:
        return json.load(response)


def synthesize(base, locale, text):
    with request(base,'/api/speech/synthesize',{'text':text,'locale':locale,'rate':1}) as response:
        assert response.headers.get('X-Speech-Engine') == 'piper', 'Expected local Piper'
        audio=response.read(5_000_000)
    assert audio[:4]==b'RIFF' and audio[8:12]==b'WAVE' and len(audio)>44
    return audio


def chat(base, locale, profile, transcript):
    started=time.perf_counter(); first=None; chunks=[]; done=None; ended=None; event=None
    payload={'locale':locale,'level':'A1','scenario':'cafe','profile':profile,'rate':1,'messages':[{'role':'user','content':transcript}]}
    with request(base,'/api/conversation/turn',payload) as response:
        assert 'text/event-stream' in response.headers['Content-Type']
        for raw in response:
            line=raw.decode('utf-8').rstrip('\r\n')
            if line.startswith('event:'):
                event=line[6:].strip()
            elif line.startswith('data:'):
                data=json.loads(line[5:].strip())
                if event=='delta':
                    assert isinstance(data.get('text'),str)
                    if data['text'] and first is None: first=time.perf_counter()-started
                    chunks.append(data['text'])
                elif event=='done': done=data
                elif event=='error': raise RuntimeError(f"Conversation failed: {data.get('code')}: {data.get('message')}")
                elif event=='end': ended=data
    text=''.join(chunks)
    assert text.strip() and done and done['text']==text and ended and ended.get('ok') is True
    assert '<think>' not in text and '<|im_start|>' not in text
    return text, round(first or 0,2), round(time.perf_counter()-started,2)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base',default='http://127.0.0.1:8000')
    parser.add_argument('--profile',choices=('quality','fast'),default='quality')
    parser.add_argument('--locale',choices=[c[0] for c in CASES])
    args=parser.parse_args(); base=args.base.rstrip('/')
    address=urllib.parse.urlsplit(base)
    if address.scheme not in ('http','https') or address.hostname not in ('localhost','127.0.0.1','::1') or address.path or address.username or address.password:
        parser.error('This smoke sends only to a local Spriq loopback server.')
    status=json_request(base,'/api/conversation/status')
    assert status.get('limits',{}).get('maxHistoryChars',0)>0
    start=time.perf_counter(); warm=json_request(base,'/api/conversation/warmup',{'profile':args.profile})
    print(json.dumps({'profile':args.profile,'warmupSeconds':round(time.perf_counter()-start,2),'available':warm.get('available',warm.get('ok'))},ensure_ascii=False),flush=True)
    for locale,phrase in CASES:
        if args.locale and args.locale!=locale: continue
        start=time.perf_counter(); input_audio=synthesize(base,locale,phrase)
        wav=pcm16_mono_16k(input_audio)
        asr=json_request(base,'/api/speech/transcribe?locale='+urllib.parse.quote(locale),raw=wav,mime='audio/wav')
        transcript=asr.get('transcript','').strip()
        assert transcript and asr.get('engine')=='vosk','Expected actual recognized utterance'
        asr_duration=round(time.perf_counter()-start,2)
        reply,first,total=chat(base,locale,args.profile,transcript)
        start=time.perf_counter(); output=synthesize(base,locale,reply[:500]); tts=round(time.perf_counter()-start,2)
        print(json.dumps({'locale':locale,'recognized':transcript,'reply':reply,'syntheticInputAndASRSeconds':asr_duration,'firstTokenSeconds':first,'generationSeconds':total,'replyTTSSec':tts,'replyWavBytes':len(output)},ensure_ascii=False),flush=True)
    print('Real Piper → Vosk → local model SSE → Piper passed; all audio kept in memory.',flush=True)

if __name__=='__main__':main()
