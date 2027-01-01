"""Actual interview UI with synthetic local mic/Vosk fixtures; no real microphone.
Run SPriq_URL=http://127.0.0.1:5187 SPRIQ_BROWSER=/tmp/chromium python tests/interview-voice-browser.py.
"""
import json, os, re
from playwright.sync_api import sync_playwright, expect
url=os.environ.get('SPRIQ_URL','http://127.0.0.1:5187')
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('SPRIQ_BROWSER'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    ctx=browser.new_context(viewport={'width':390,'height':844},service_workers='block',reduced_motion='reduce')
    ctx.add_init_script("""window.micProbe={opened:0,active:0,closed:0,cloud:0};
    for(const n of ['SpeechRecognition','webkitSpeechRecognition'])Object.defineProperty(window,n,{configurable:true,value:function(){window.micProbe.cloud++;throw Error('Cloud ASR forbidden')}});
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async function(){
      const f=window.micProbe;f.opened++;f.active++;
      const c=new AudioContext(),osc=c.createOscillator(),gain=c.createGain(),dst=c.createMediaStreamDestination();osc.frequency.value=170;gain.gain.value=.2;osc.connect(gain);gain.connect(dst);osc.start();await c.resume();
      for(const track of dst.stream.getTracks()){const stop=track.stop.bind(track);let done=false;Object.defineProperty(track,'stop',{value:()=>{if(done)return;done=true;stop();f.active--;f.closed++;try{osc.stop()}catch{}void c.close().catch(()=>{});}});}
      return dst.stream;
    }});""")
    p=ctx.new_page();calls=[];errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
    def api(route):
        path=route.request.url
        if '/api/speech/status' in path:
            calls.append('status')
            return route.fulfill(status=200,content_type='application/json',body=json.dumps({'asr':{'ru':{'engine':'vosk','available':True,'model':'test-ru'},'en':{'engine':'vosk','available':True,'model':'test-en'}},'maxRecordingSeconds':15}))
        if '/api/speech/transcribe' in path:
            calls.append('transcribe')
            assert route.request.headers.get('content-type')=='audio/wav'
            assert len(route.request.post_data_buffer)>44
            return route.fulfill(status=200,content_type='application/json',body=json.dumps({'engine':'vosk','locale':'ru-RU','transcript':'Я исправил ошибку и проверил результат','words':[],'confidence':0.8}))
        return route.fulfill(status=200 if '/api/auth/me' in path else 503,content_type='application/json',body='{"authenticated":false}' if '/api/auth/me' in path else '{}')
    ctx.route('**/api/**',api)
    p.goto(url.rstrip('/')+'/#/study_assistant')
    p.get_by_role('button',name=re.compile('Тренажёр собеседований')).first.click(timeout=55000)
    p.get_by_test_id('interview-role').select_option('behavioral_general')
    p.locator('.ih-config summary').click()
    p.get_by_test_id('interview-competency').select_option('STAR-история')
    p.get_by_test_id('interview-start').click()
    expect(p.get_by_role('textbox',name='Развёрнутый ответ')).to_be_visible(timeout=15000)
    assert p.evaluate('micProbe.opened')==0 and calls==[],(calls,p.evaluate('micProbe'))
    p.get_by_role('textbox',name='Развёрнутый ответ').fill('Сначала я выявил проблему.')
    p.get_by_test_id('interview-voice-open').click()
    record=p.get_by_test_id('interview-voice-record')
    expect(record).to_be_enabled(timeout=10000)
    assert p.evaluate('micProbe.opened')==0
    record.click();expect(record).to_have_text('Завершить запись',timeout=15000)
    p.wait_for_timeout(800);record.click()
    expect(p.get_by_role('textbox',name='Развёрнутый ответ')).to_have_value('Сначала я выявил проблему. Я исправил ошибку и проверил результат',timeout=15000)
    assert p.evaluate('micProbe.active')==0 and calls.count('transcribe')==1
    # Cancel an active recording on leaving the question/session.
    expect(record).to_be_enabled(timeout=10000);record.click();expect(record).to_have_text('Завершить запись',timeout=15000)
    p.get_by_role('button',name='Выйти',exact=True).click()
    p.wait_for_function('micProbe.active===0');assert calls.count('transcribe')==1
    assert p.evaluate('micProbe.cloud')==0 and not errors,errors
    print('Проверено: нет автоматического микрофона; реальный WAV в same-origin Vosk, текст добавляется к ответу, микрофон освобождён, уход отменяет запись, облачного ASR нет.')
    ctx.close();browser.close()
