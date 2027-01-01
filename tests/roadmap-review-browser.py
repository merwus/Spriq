"""Production cross-track review smoke checks with synthetic local data only.
Build first. python tests/roadmap-review-browser.py --browser PATH
"""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading
from playwright.sync_api import sync_playwright, expect

class LocalApp(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args): pass
    def do_GET(self):
        if self.path.startswith('/api/'):
            self.send_response(503); self.end_headers(); return
        return super().do_GET()

def check(port, args):
    origin = f'http://127.0.0.1:{port}'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.browser, args=['--no-sandbox','--disable-dev-shm-usage'])
        for width in (320,1280):
            c=browser.new_context(viewport={'width':width,'height':840},service_workers='block')
            p=c.new_page(); p.set_default_timeout(12000); errors=[]; p.on('pageerror',lambda e: errors.append(str(e)))
            p.goto(origin+'/#/overview')
            expect(p.locator('.overview-dashboard')).to_be_visible()
            expect(p.locator('.cross-review')).to_have_count(0)
            p.evaluate('''() => {
              const due=Date.now()-4000;
              localStorage.setItem('spriq_code_srs_v2:guest',JSON.stringify({'python::py_vars':{langId:'python',topicId:'py_vars',reps:1,intervalDays:1,ease:2.5,dueAt:due,lastQuality:3,solvedIndependently:true}}));
              localStorage.setItem('spriq_en_srs_v1',JSON.stringify({v_a0_1:{reps:1,interval:1,ease:2.5,dueDate:'2020-01-01',lapses:0,lastQuality:'good',status:'learning'}}));
              localStorage.setItem('spriq_note_flashcards_v1',JSON.stringify([{id:'qa-card',noteId:null,subject:'Тест',front:'Сколько будет 2 + 2?',back:'4',reps:0,intervalDays:1,ease:2.5,dueAt:due}]));
              localStorage.setItem('spriq_code_srs_v2:account%3A987',JSON.stringify({'python::py_bool':{langId:'python',topicId:'py_bool',reps:1,intervalDays:1,ease:2.5,dueAt:due,lastQuality:3,solvedIndependently:true}}));
            }''')
            p.reload(); expect(p.locator('.cross-review summary')).to_be_visible()
            expect(p.locator('.cross-review summary .badge')).to_have_text('3')
            p.locator('.cross-review summary').click(); expect(p.locator('.cross-review-row')).to_have_count(3)
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
            p.locator('.cross-review-row').filter(has_text='Конспекты').click()
            expect(p.locator('.notes-page')).to_be_visible()
            expect(p.locator('.notes-page .segmented-btn.active')).to_contain_text('Карточки')
            p.get_by_role('button',name='Повторить (1)').click(); expect(p.get_by_text('Сколько будет 2 + 2?',exact=True)).to_be_visible()
            p.get_by_role('button',name='Показать ответ').click(); p.get_by_role('button',name='3 · Хорошо',exact=False).click()
            expect(p.get_by_text('Повторение завершено',exact=True)).to_be_visible()
            assert p.evaluate("JSON.parse(localStorage.getItem('spriq_note_flashcards_v1'))[0].dueAt>Date.now()")
            p.goto(origin+'/#/overview'); expect(p.locator('.cross-review summary .badge')).to_have_text('2')
            p.locator('.cross-review summary').click();p.locator('.cross-review-row').filter(has_text='Программирование').click()
            expect(p.locator('.learning-section')).to_be_visible()
            nav=p.evaluate("JSON.parse(localStorage.getItem('spriq_code_nav_v2:guest'))")
            assert nav['selectedTopicId']=='py_vars' and nav['topicTab']=='practice' and nav.get('practiceKind')=='standalone',nav
            p.goto(origin+'/#/overview');expect(p.locator('.cross-review summary')).to_be_visible()
            p.locator('.cross-review summary').click();p.locator('.cross-review-row').filter(has_text='Английский').click()
            expect(p.locator('.learning-section')).to_be_visible()
            expect(p.get_by_text('Умное повторение SRS',exact=False).first).to_be_visible(timeout=20000)
            expect(p.get_by_text('hello /',exact=False).first).to_be_visible()
            assert not errors,errors
            print(f'PASS {width}: empty state, scoped three-track queue, notes review persists, code enters direct practice, English review opens, no runtime errors')
            c.close()
        browser.close()

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--browser');args=parser.parse_args()
    root=Path(__file__).resolve().parents[1]
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(LocalApp,directory=str(root/'dist')))
    t=threading.Thread(target=server.serve_forever,daemon=True);t.start()
    try: check(server.server_port,args)
    finally: server.shutdown();server.server_close();t.join()
if __name__=='__main__':main()
