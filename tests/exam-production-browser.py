"""Production entry point and deferred exam bank verification. Requires Playwright/Chromium."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading
from playwright.sync_api import sync_playwright, expect

class LocalApp(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass
    def do_GET(self):
        if self.path.startswith('/api/'):
            self.send_response(503); self.end_headers(); return
        return super().do_GET()

def run(port,args,assets):
    origin=f'http://127.0.0.1:{port}'
    checks=[]
    def ok(name,condition=True):
        assert condition,name
        checks.append(name)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.browser,args=['--disable-dev-shm-usage','--no-sandbox'])
        for width,exam,subject in [(320,'ege','Мат. база'),(1280,'oge','Математика')]:
            context=browser.new_context(viewport={'width':width,'height':840},service_workers='block')
            page=context.new_page(); errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
            page.goto(origin+'/#/learning')
            expect(page.locator('.learning-track')).to_have_count(5);expect(page.locator('.learning-track[data-track=digital]')).to_be_visible()
            bank_paths=lambda:page.evaluate("performance.getEntriesByType('resource').map(e=>e.name).filter(n=>n.includes('/assets/exam-full-'))")
            ok(f'{width}: no mock bank requests on learning landing',not bank_paths())
            track=page.locator('.learning-track[data-track='+exam+']')
            expect(track).to_contain_text('25 полных пробников')
            track.click()
            expect(page.locator('.exam-subject-card').first).to_be_visible()
            ok(f'{width}: five versioned bank chunks requested only on exam entry', len({Path(s).name for s in bank_paths()})==len(assets))
            page.locator('.exam-subject-card').filter(has=page.get_by_text(subject,exact=True)).click()
            expect(page.locator('.exam-list-controls select option')).to_have_count(25)
            source_panel=page.locator('.exam-resources')
            source_panel.locator('summary').click()
            expect(source_panel.locator('a[href*="umschool.one/promotions/probnik-"]')).to_be_visible()
            expect(source_panel.locator('a[href*="foxford.ru/catalog/trial-exams"]')).to_be_visible()
            ok(f'{width}: independent public sources separated from author work')
            source_panel.locator('summary').click()
            page.locator('.exam-list-controls select').select_option('25')
            page.get_by_role('button',name='Начать полный вариант').click()
            expect(page.locator('.exam-task')).to_be_visible()
            ok(f'{width}: all answers hidden before surrender',page.locator('.exam-worked').count()==0)
            ok(f'{width}: no horizontal overflow',page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'))
            ok(f'{width}: no runtime errors',not errors)
            if args.screenshot_dir:
                dest=Path(args.screenshot_dir);dest.mkdir(parents=True,exist_ok=True)
                page.screenshot(path=str(dest/f'exam-{width}.png'),animations='disabled')
            context.close()
        browser.close()
    print(f'{len(checks)}/{len(checks)} production browser checks passed')
    for item in checks: print('PASS',item)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--browser')
    parser.add_argument('--screenshot-dir')
    args=parser.parse_args()
    root=Path(__file__).resolve().parents[1]
    dist=root/'dist'
    assets=list((dist/'assets').glob('exam-full-*.js'))
    sw=(dist/'sw.js').read_text(encoding='utf-8')
    assert len(assets)==5,'Missing split exam bank chunks'
    assert all(a.name not in sw for a in assets),'Exam bank must not enter service worker precache'
    assert 'spriq-exam-mocks-2027-v1' in sw,'Missing immutable bank runtime cache'
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(LocalApp,directory=str(dist)))
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    try: run(server.server_port,args,assets)
    finally: server.shutdown();server.server_close();thread.join()

if __name__=='__main__':main()
