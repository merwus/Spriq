"""Opt-in local HTTP verification for media extraction using synthetic fixtures only."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import time
import urllib.parse
import urllib.request
import uuid


def multipart(fields:dict[str,str], filename:str, data:bytes, mime:str)->tuple[str,bytes]:
    boundary='spriq-fixture-'+uuid.uuid4().hex
    sep=('--'+boundary+'\r\n').encode('ascii')
    chunks=[]
    for key,value in fields.items():
        chunks.extend([sep, f'Content-Disposition: form-data; name="{key}"\r\n\r\n'.encode('ascii'),value.encode('utf-8'),b'\r\n'])
    assert filename.isascii() and all(c not in filename for c in ('\r','\n','"'))
    chunks.extend([sep,f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\nContent-Type: {mime}\r\n\r\n'.encode('ascii'),data,b'\r\n',('--'+boundary+'--\r\n').encode('ascii')])
    return 'multipart/form-data; boundary='+boundary,b''.join(chunks)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--base',default='http://127.0.0.1:8000')
    p.add_argument('--audio',type=Path,required=True,help='Synthetic WAV fixture')
    p.add_argument('--image',type=Path,required=True,help='Synthetic PNG fixture')
    args=p.parse_args();base=args.base.rstrip('/');url=urllib.parse.urlsplit(base)
    if url.hostname not in ('127.0.0.1','localhost','::1') or url.path or url.scheme not in ('http','https') or url.username or url.password: p.error('Only a local Spriq server is supported.')
    origin=f'{url.scheme}://{url.netloc}'
    with urllib.request.urlopen(base+'/api/notes/media-status',timeout=15) as response:
        status=json.load(response)
    assert status['transcription']['available'] and status['ocr']['available']
    for file,name,mime,engine in ((args.audio,'lecture.wav','audio/wav','faster-whisper'),(args.image,'lecture.png','image/png','rapidocr')):
        raw=file.read_bytes();assert 0<len(raw)<25*1024*1024
        content,body=multipart({'transcribeOnly':'true','language':'ru','style':'concise'},name,raw,mime)
        req=urllib.request.Request(base+'/api/notes/from-media',data=body,headers={'Content-Type':content,'Origin':origin})
        start=time.perf_counter()
        with urllib.request.urlopen(req,timeout=260) as response: result=json.load(response)
        assert result['engine']==engine and result['extractedText'].strip() and result['markdown']=='' and result['cards']==[] and result['transcriptReviewRequired']
        print(json.dumps({'engine':engine,'model':result.get('model'),'seconds':round(time.perf_counter()-start,2),'extractedText':result['extractedText'],'warnings':result['warnings']},ensure_ascii=False),flush=True)
    print('Local extraction of synthetic audio and image through the real HTTP API passed.',flush=True)

if __name__=='__main__':main()
