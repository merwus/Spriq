"""Actual SPRIQ shell: seven course links, exact return, editor draft, history and scope isolation.
Run against a built checkout (npm run build) or pass --url http://127.0.0.1:5173.
No real accounts, answers, or external services are used.
"""
import argparse
import threading
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

LANGUAGES = {'python': 'Python', 'sql': 'SQL', 'typescript': 'TypeScript', 'go': 'Go',
             'rust': 'Rust', 'cpp': 'C++', 'java': 'Java'}

class QuietServer(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

@contextmanager
def app_url(url):
    if url:
        yield url.rstrip('/')
        return
    root = Path(__file__).resolve().parents[1] / 'dist'
    if not (root/'index.html').exists():
        raise SystemExit('Run npm run build or pass --url first')
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(QuietServer, directory=str(root))) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f'http://127.0.0.1:{server.server_port}'
        finally:
            server.shutdown()

def check(browser, url, width):
    ctx = browser.new_context(viewport={'width': width, 'height': 850}, service_workers='block',
                              reduced_motion='reduce')
    ctx.route('**/api/**', lambda route: route.fulfill(status=503, content_type='application/json', body='{}'))
    p = ctx.new_page()
    errors = []
    p.on('pageerror', lambda error: errors.append(str(error)))
    p.goto(url + '/#/learning')
    p.locator('[data-track=code]').click()
    p.get_by_role('button', name='Языки программирования', exact=False).click()
    launcher = p.get_by_test_id('code-open-interview')
    setup = p.get_by_test_id('interview-setup')
    back = p.get_by_test_id('interview-return-to-course')
    spec = p.get_by_test_id('interview-specialization')

    def visit(lang):
        assert launcher.count() == 1
        expect(launcher).to_have_accessible_name('Тренажёр собеседований: ' + LANGUAGES[lang])
        assert launcher.evaluate('(el) => {const r=el.getBoundingClientRect();return r.width >= 24 && r.height >= 24 && r.left >= 0 && r.right <= innerWidth+1;}')
        # Keyboard activation and visible focus are part of the actual user path.
        launcher.focus()
        launcher.press('Enter')
        expect(setup).to_have_attribute('data-specialization', 'it_' + lang)
        expect(spec).to_have_value('it_' + lang)
        expect(back).to_have_accessible_name('В курс ' + LANGUAGES[lang])
        assert p.evaluate("location.hash === '#/study_assistant'")

    def return_by_button():
        back.focus()
        back.press('Enter')
        expect(launcher).to_be_focused()
        assert p.evaluate("location.hash === '#/learning'")

    for lang in LANGUAGES:
        p.get_by_test_id('code-language-' + lang).click()
        # The link is available even to a first-time learner without a pet project.
        expect(p.get_by_test_id('code-goal-picker')).to_be_visible()
        visit(lang)
        if lang == 'python':
            # The incoming course is a one-shot intent, not a forced selection.
            spec.select_option('it_sql')
            p.reload()
            expect(spec).to_have_value('it_sql')
        return_by_button()
        expect(p.get_by_test_id('code-goal-picker')).to_be_visible()
        p.get_by_test_id('code-goal-picker').get_by_role('button', name='Все языки', exact=True).click()

    p.get_by_test_id('code-language-python').click()
    p.get_by_test_id('code-goal-default:python').click()
    visit('python')
    return_by_button()
    product = p.get_by_test_id('code-tab-product')
    product.click()
    visit('python')
    return_by_button()
    expect(product).to_have_attribute('aria-pressed', 'true')
    p.get_by_test_id('code-tab-learn').click()
    p.locator('[data-testid^=code-topic-]').first.click()
    p.get_by_test_id('code-open-practice').first.click()
    if p.get_by_test_id('route-standalone-toggle').count():
        p.get_by_test_id('route-standalone-toggle').click()
    editor = p.get_by_label('Редактор кода', exact=True)
    expect(editor).to_be_visible()
    editor.fill("print('черновик до собеседования')")
    visit('python')
    # Native Back/Forward should follow real route entries, not a parallel app stack.
    p.go_back()
    expect(editor).to_contain_text('черновик до собеседования')
    expect(launcher).to_be_focused()
    p.go_forward()
    expect(setup).to_have_attribute('data-specialization', 'it_python')
    expect(back).to_be_visible()
    back.click()
    expect(editor).to_contain_text('черновик до собеседования')

    # A generic route selected *after* a course link must never inherit its return action.
    visit('python')
    nav = p.locator('button[aria-label="Помощник в учёбе"]:visible')
    if not nav.count():
        nav = p.get_by_role('button', name='Помощник', exact=True)
    nav.first.click()
    p.get_by_role('button', name='Тренажёр собеседований', exact=False).click()
    expect(setup).to_be_visible()
    expect(back).to_have_count(0)
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')

    # Session history from another learner must not select a specialization or expose an origin.
    spec.select_option('it_java')
    p.evaluate("""() => history.replaceState({spriqCourseInterview:{scope:'account:other',pending:true,
        position:{langId:'cpp',langSubTab:'learn',selectedTopicId:null,topicTab:'theory',
        practiceKind:'project',viewingPetProject:false,choosingPetProject:false}}},'')""")
    p.reload()
    expect(spec).to_have_value('it_java')
    expect(back).to_have_count(0)
    # Exercise the actual preparation roadmaps, not mocked navigation callbacks.
    role = p.get_by_test_id('interview-role')
    def open_recommendation(track_id, course_id):
        # Curriculum order can legitimately change. Locate the exact real resource
        # in this role's path, not in a hard-coded numbered stage from an older curriculum.
        for stage in p.locator('[data-roadmap-stage^="' + track_id + ':"]').all():
            toggle=stage.locator('.interview-roadmap-expand')
            if toggle.get_attribute('aria-expanded') != 'true':
                toggle.click()
            resource=stage.locator('[data-testid=roadmap-open-course][data-course-id="' + course_id + '"]')
            if resource.count():
                resource.click()
                return
        raise AssertionError(f'No course {course_id} in {track_id} preparation path')

    spec.select_option('it_python')
    open_recommendation('it_python', 'py_lists')
    expect(p.locator('.code-lesson')).to_contain_text('Списки и основные методы')
    p.go_back()
    expect(spec).to_have_value('it_python')
    spec.select_option('it_backend')
    open_recommendation('it_backend', 'algorithms')
    expect(p.get_by_role('heading', name='Алгоритмы и структуры данных', exact=True).first).to_be_visible()
    p.go_back()
    expect(spec).to_have_value('it_backend')
    role.select_option('data_analytics')
    open_recommendation('data_analytics', 'data')
    expect(p.get_by_role('heading', name='От таблицы к решению', exact=True)).to_be_visible()
    p.go_back()
    expect(role).to_have_value('data_analytics')
    enrollment = p.evaluate("localStorage.getItem('spriq_custom_enrolled_v1')")
    open_recommendation('data_analytics', 'cc_sql_dwh')
    expect(p.locator('.cp-lesson-title')).to_be_visible()
    expect(p.get_by_text('SQL-аналитика на реальной SQLite', exact=True).first).to_be_attached()
    assert p.evaluate("localStorage.getItem('spriq_custom_enrolled_v1')") == enrollment
    p.go_back()
    expect(role).to_have_value('data_analytics')

    # A real public-program lookup can change between recommendation and navigation.
    # Supply isolated endpoint fixtures; private items in a malformed public response
    # must be filtered out, and withdrawals must fall back without exposing content.
    public_course = dict(id='fixture_sql_joins', title='SQL и соединения: качество данных', author='fixture',
                         authorUserId=42, description='Соединения, SQL, качество данных.',
                         category='Программирование', keywords=['SQL', 'качество данных'], level='Средний',
                         accent='#11676a', isUserCreated=True, isServerBacked=True, revision=2,
                         publishedRevision=2, status='published', visibility='public',
                         updatedAt='2027-01-01', learnersCount=0,
                         modules=[dict(id='mod1',title='Проверяем соединение',steps=[
                             dict(id='s1',title='Кардинальность JOIN',type='theory',body='Сравните число строк до и после JOIN.')])])
    private_course = {**public_course, 'id': 'fixture_private', 'title':'Скрытый курс SQL',
                      'status':'draft', 'visibility':'private'}
    catalog = [public_course, private_course]
    p.route('**/api/courses?scope=public', lambda r: r.fulfill(json={'courses':catalog}))
    private_link = p.locator('[data-course-id=fixture_private]')
    public_link = p.locator('[data-course-id=fixture_sql_joins]')
    more = p.locator('details.interview-roadmap-published:not([open]) > summary')
    if more.count():
        more.click()
    p.get_by_role('button', name='Найти программы', exact=True).click()
    expect(public_link).to_be_visible()
    expect(private_link).to_have_count(0)
    public_link.click()
    expect(p.get_by_role('heading', name='Кардинальность JOIN')).to_be_visible()
    assert p.evaluate("localStorage.getItem('spriq_custom_enrolled_v1')") == enrollment
    p.go_back()
    expect(role).to_have_value('data_analytics')
    more = p.locator('details.interview-roadmap-published:not([open]) > summary')
    if more.count():
        more.click()
    p.get_by_role('button', name='Найти программы', exact=True).click()
    expect(public_link).to_be_visible()
    catalog.clear()
    public_link.click()
    expect(p.get_by_placeholder('Поиск по названию',exact=False)).to_be_visible()
    expect(p.get_by_text('Эта программа недоступна.',exact=False)).to_be_visible()
    expect(p.get_by_role('heading', name='Кардинальность JOIN')).to_have_count(0)
    assert not errors, errors
    ctx.close()
    print(f'PASS {width}px: 7 language deep links, keyboard, goal/product/editor return, unchanged draft, reload, isolated history and roadmap lessons/workshops, public programs, private filtering and withdrawal fallback.', flush=True)

if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('--browser')
    args.add_argument('--url')
    options = args.parse_args()
    with app_url(options.url) as url, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=options.browser,
                                     args=['--no-sandbox', '--disable-dev-shm-usage'])
        try:
            for width in [320, 1280]:
                check(browser, url, width)
        finally:
            browser.close()
