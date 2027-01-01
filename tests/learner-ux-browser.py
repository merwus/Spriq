"""Production entry point smoke tests. Build first; requires Python Playwright and Chromium.
Run python tests/learner-ux-browser.py [--browser PATH] [--screenshot-dir DIR].
No user profile, external service, or live learner data used."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import argparse, json, threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

class LocalApp(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args): pass
    def do_GET(self):
        if self.path.startswith('/api/'):
            self.send_response(503); self.end_headers(); return
        return super().do_GET()

def run(port,args):
    successes=[]
    def ok(name,condition=True):
        assert condition,name
        successes.append(name)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.browser,args=['--disable-dev-shm-usage','--no-sandbox'])
        for width,theme,motion in [(320,'light','reduce'),(390,'dark','no-preference'),(1280,'light','no-preference')]:
            ctx=browser.new_context(viewport={'width':width,'height':840},service_workers='block',reduced_motion=motion)
            p=ctx.new_page(); p.set_default_timeout(10000);errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
            origin=f'http://127.0.0.1:{port}';p.goto(origin)
            p.evaluate("""([theme])=>{localStorage.setItem('spriq_app_state_v1',JSON.stringify({theme}));
                localStorage.setItem('spriq_last_learning_spot_v2_guest','{"label":{}}');
                localStorage.setItem('spriq_learning_section_v1','oge');}""",[theme])
            p.reload();expect(p.locator('.overview-continue')).to_have_text('Выбрать направление')
            tag=f'{width}/{theme}'
            ok(tag+' no chart placeholder buttons',p.locator('.overview-weekbar,.overview-day').count()==0)
            ok(tag+' main exposes six actions including optional study plan',p.locator('main button:visible').count()==6)
            expect(p.get_by_role('button',name='Настроить мой план')).to_be_visible()
            ok(tag+' no horizontal overflow',p.evaluate('document.documentElement.scrollWidth<=innerWidth'))
            if args.screenshot_dir:
                Path(args.screenshot_dir).mkdir(parents=True,exist_ok=True)
                p.screenshot(path=str(Path(args.screenshot_dir)/f'overview-{width}-{theme}.png'),animations='disabled')
            resources=p.evaluate("performance.getEntriesByType('resource').map(e=>e.name)")
            ok(tag+' no curriculum requests before search',not any('cs-handbook' in r or 'curriculum-core' in r for r in resources))
            p.locator('.overview-history-toggle').click(); expect(p.locator('.overview-day')).to_have_count(140)
            p.locator('.overview-history-toggle').click();expect(p.locator('.overview-day')).to_have_count(0)
            ok(tag+' optional history remains functional')
            p.locator('.overview-continue').click();expect(p.locator('.learning-track')).to_have_count(5);expect(p.locator('.learning-track[data-track=digital]')).to_be_visible()
            p.locator('.learning-track[data-track=ege]').click();expect(p.get_by_role('button',name='Все разделы обучения')).to_be_visible()
            ok(tag+' two-click first course journey ignores stale previous subsection')
            def home():
                p.locator('.brand-row:visible,.mobile-brand-btn:visible').first.click()
                expect(p.locator('.overview-dashboard')).to_be_visible()
            home();p.locator('.overview-link').filter(has_text='Свои программы').click()
            card=p.locator('.course-catalog-card').first
            expect(card).to_be_visible(); title=card.locator('.course-title-open').inner_text()
            fav=card.locator('button[aria-pressed]').first;fav.focus();fav.press('Space');expect(fav).to_have_attribute('aria-pressed','true')
            ok(tag+' favorite does not enter course',p.locator('.cp-lesson-card').count()==0)
            expect(card.locator('.course-keywords button').first).to_be_hidden()
            card.locator('.course-keyword-disclosure summary').click();expect(card.locator('.course-keywords button').first).to_be_visible()
            card.locator('.course-title-open').focus();p.keyboard.press('Enter');expect(p.locator('.cp-lesson-card')).to_be_visible()
            p.locator('.cp-route-step').nth(1).click()
            step=p.locator('.cp-route-step[aria-current=step]').get_attribute('aria-label')
            summary=p.locator('.cp-comments-card summary');summary.click()
            note=p.get_by_role('textbox',name='Личная заметка к шагу');note.fill('Моя личная заметка')
            p.get_by_role('button',name='Сохранить',exact=True).click();expect(p.locator('.cp-comments-card')).to_contain_text('Моя личная заметка')
            p.locator('.cp-extra-actions summary').click();expect(p.get_by_role('button',name='Скачать программу (.json)')).to_be_visible()
            ok(tag+' real second step, personal note and export accessible')
            home();expect(p.locator('.overview-hero h2')).to_have_text(title);p.reload()
            p.locator('.overview-continue').click();expect(p.locator('.cp-route-step[aria-current=step]')).to_have_attribute('aria-label',step)
            p.locator('.cp-comments-card summary').click();expect(p.locator('.cp-comments-card')).to_contain_text('Моя личная заметка')
            ok(tag+' exact step and note restored after reload')
            home();p.keyboard.press('Control+k');search=p.get_by_role('combobox');expect(search).to_be_focused()
            expect(p.get_by_role('option')).to_have_count(6);search.fill('Python');expect(p.get_by_role('option').first).to_be_visible()
            search.press('Enter');expect(p.locator('.learning-section')).to_be_visible()
            ok(tag+' lazy keyboard search resolves a programming result')
            home();p.keyboard.press('Control+k');expect(search).to_be_focused();search.press('Escape');expect(p.get_by_role('dialog')).to_have_count(0)
            ok(tag+' search closes with Escape',not errors)
            ctx.close()
        # Auth state is a synthetic API contract fixture: exercise the real production
        # form and the server's 409/success responses without modifying real accounts.
        ctx=browser.new_context(service_workers='block');p=ctx.new_page();calls=[]
        user={'id':91,'username':'Учебный пользователь','avatarColor':'#0f766e','email':'qa@example.invalid',
              'role':'user','isPro':False,'createdAt':'2026-01-01'}
        def api(route):
            uri=route.request.url
            if uri.endswith('/api/auth/me'):return route.fulfill(json={'authenticated':True,'user':user})
            if uri.endswith('/api/auth/profile'):
                delta=route.request.post_data_json;calls.append(delta)
                if delta.get('username')=='Занято':return route.fulfill(status=409,json={'detail':'Имя занято'})
                user.update(delta);return route.fulfill(json={'user':user})
            if uri.endswith('/api/user/progress'):return route.fulfill(json={'userId':91,'progress':None,'updatedAt':'2026-01-01T10:00:00Z'})
            return route.fulfill(status=503,body='offline')
        p.route('**/api/**',api);p.goto(f'http://127.0.0.1:{port}/#/profile')
        name=p.get_by_role('textbox',name='Имя пользователя');expect(name).to_have_value('Учебный пользователь')
        name.fill('Занято');ok('profile edits make no request while typing',not calls)
        name.press('Enter');expect(p.locator('.profile-identity-message')).to_contain_text('уже занято');expect(name).to_have_value('Занято')
        expect(p.locator('.desktop-actions .profile-name')).to_have_text('Учебный пользователь')
        ok('409 preserves the editable draft and never presents it as saved',len(calls)==1)
        name.fill('Подтверждено');name.press('Enter');expect(p.locator('.profile-identity-message')).to_have_text('Профиль сохранён.')
        expect(p.locator('.desktop-actions .profile-name')).to_have_text('Подтверждено')
        ok('retry applies the confirmed identity',len(calls)==2 and calls[-1]=={'username':'Подтверждено'})
        p.get_by_role('button',name='Цвет аватара: #0284c7').click();p.get_by_role('button',name='Сохранить профиль').click()
        expect(p.locator('.profile-identity-message')).to_have_text('Профиль сохранён.')
        ok('color-only edit does not resubmit legacy names',calls[-1]=={'avatarColor':'#0284c7'})
        p.reload();expect(name).to_have_value('Подтверждено')
        ok('confirmed name survives re-open and progress hydration')
        ctx.close()
        # A lazy bundle failure keeps the shell usable and offers an explicit recovery.
        ctx=browser.new_context(service_workers='block');p=ctx.new_page()
        p.route('**/assets/LearningPage-*.js',lambda route:route.abort())
        p.goto(f'http://127.0.0.1:{port}/#/overview');p.locator('.overview-continue').click()
        expect(p.get_by_role('alert')).to_contain_text('Не удалось открыть раздел')
        p.get_by_role('button',name='К обзору').click();expect(p.locator('.overview-continue')).to_be_visible()
        ok('failed route chunk offers a usable return without a blank screen');ctx.close()
        browser.close()
    print(json.dumps({'passed':len(successes),'checks':successes},ensure_ascii=False,indent=2))
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--browser');ap.add_argument('--screenshot-dir');args=ap.parse_args()
    root=Path(__file__).resolve().parents[1]/'dist'
    if not (root/'index.html').exists():raise SystemExit('Run npm run build first')
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(LocalApp,directory=str(root)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try: run(server.server_port,args)
    finally: server.shutdown();server.server_close()
