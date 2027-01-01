"""Check shipped build: interview data is fetched on entering the interview tool, not on Overview."""
import argparse, re
from pathlib import Path
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*_): pass
p=argparse.ArgumentParser();p.add_argument('--browser',default=None);args=p.parse_args()
dist=Path(__file__).resolve().parents[1]/'dist'
banks=list((dist/'assets').glob('interview-bank-*.js'))+list((dist/'assets').glob('interview-roadmaps-*.js'))
assert banks
sw=(dist/'sw.js').read_text(encoding='utf-8')
assert all('assets/'+f.name not in sw for f in banks)
with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(dist))) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=args.browser,headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
            ctx=browser.new_context(service_workers='block',viewport={'width':1280,'height':900})
            ctx.route('**/api/**',lambda r:r.fulfill(status=503,content_type='application/json',body='{}'))
            page=ctx.new_page();requests=[];errors=[]
            page.on('request',lambda r:requests.append(r.url));page.on('pageerror',lambda e:errors.append(str(e)))
            origin='http://127.0.0.1:'+str(server.server_port)
            page.goto(origin+'/#/overview');expect(page.get_by_role('heading',name='Ваш учебный день')).to_be_visible(timeout=20000)
            page.wait_for_timeout(500);assert not any('/interview-bank-' in u or '/interview-roadmaps-' in u for u in requests),requests
            page.goto(origin+'/#/study_assistant')
            page.get_by_role('button',name=re.compile('Тренажёр собеседований')).first.click(timeout=20000)
            expect(page.get_by_test_id('interview-roadmap')).to_be_visible(timeout=20000)
            assert all(any('/'+f.name in u for u in requests) for f in banks),requests
            assert not errors,errors
            print('Production: no interview bank or roadmap downloaded on Overview; requested on interview entry; optional banks excluded from precache.')
            ctx.close();browser.close()
    finally: server.shutdown()
