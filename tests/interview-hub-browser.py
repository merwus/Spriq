# Disposable app-level smoke, run beside the Vite dev server. See docs/quality/interview-workflow.md.
import os,re
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('SPRIQ_BROWSER'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    p=browser.new_page(viewport={'width':390,'height':844}); errors=[];p.on('pageerror',lambda e: errors.append(str(e)));p.route('**/api/**',lambda r:r.fulfill(status=200,content_type='application/json',body='{}'))
    p.goto(os.environ.get('SPRIQ_URL','http://127.0.0.1:5173').rstrip('/')+'/#/study_assistant');p.get_by_role('button',name=re.compile('Тренажёр собеседований')).first.click(timeout=55000);t=p.get_by_test_id
    assert t('interview-setup').get_attribute('data-specialization')=='it_backend';print('main -> assistant -> roadmap')
    def roadmap_first():
        assert t('interview-roadmap').is_visible() and t('interview-start').is_visible()
        assert t('interview-roadmap').evaluate("(m)=>Boolean(m.compareDocumentPosition(document.querySelector('[data-testid=interview-setup]')) & Node.DOCUMENT_POSITION_FOLLOWING)")
        assert not p.locator('.tools-interview-question').count() and not t('interview-guide').count()
    roadmap_first()
    t('roadmap-go-to-round').click()
    assert p.locator('#interview-practice-title').evaluate('(e)=>document.activeElement===e')
    assert not p.locator('.tools-interview-question').count()
    # Choosing every listed role and language only presents its manual preparation route.
    for role in t('interview-role').locator('option').evaluate_all('(xs)=>xs.map(x=>x.value)'):
        t('interview-role').select_option(role);roadmap_first()
        assert p.locator('[data-roadmap-stage]').count()>=4
    t('interview-role').select_option('it_backend')
    for specialization in t('interview-specialization').locator('option').evaluate_all('(xs)=>xs.map(x=>x.value)'):
        t('interview-specialization').select_option(specialization);roadmap_first()
        assert p.locator('.interview-roadmap-stage-body').count()==1
    t('interview-specialization').select_option('it_python')
    kind=t('interview-task-kind')
    assert kind.locator('option[value=code]').count()==1
    kind.select_option('code');p.locator('.ih-coverage summary').click()
    assert re.search(r'Задания: код',p.locator('.ih-coverage').inner_text())
    assert not p.locator('.tools-interview-question').count()
    kind.select_option('all');p.locator('.ih-coverage summary').click()
    t('interview-specialization').select_option('it_go')
    assert kind.locator('option[value=code]').inner_text()=='Лайвкодинг · ручная проверка'
    kind.select_option('code');p.locator('.ih-coverage summary').click()
    assert 'код · ручная проверка' in p.locator('.ih-coverage').inner_text()
    p.locator('.ih-coverage summary').click()
    t('interview-specialization').select_option('it_python');assert kind.input_value()=='all'
    stage=p.locator('[data-roadmap-stage]').nth(1);stage.get_by_role('button',expanded=False).press('Enter')
    assert stage.locator('.interview-roadmap-stage-body').is_visible()
    stage.get_by_role('checkbox').check()
    assert stage.get_attribute('class').find('is-done')>=0
    assert t('interview-roadmap').locator('progress').get_attribute('value')=='1'
    p.reload();assert p.locator('[data-roadmap-stage]').nth(1).get_attribute('class').find('is-done')>=0
    roadmap_first()
    # User motion override leads to finite one-shot effects or no motion.
    p.evaluate("document.documentElement.dataset.motion='full'")
    p.locator('[data-roadmap-stage]').nth(2).get_by_role('button',expanded=False).click()
    assert p.locator('.interview-roadmap-stage-body').evaluate("(e)=>getComputedStyle(e).animationName.includes('interviewStageIn')")
    p.wait_for_timeout(500);assert t('interview-roadmap').evaluate("(e)=>e.getAnimations({subtree:true}).filter(a=>a.playState==='running').length===0")
    p.evaluate("document.documentElement.dataset.motion='reduced'")
    p.locator('[data-roadmap-stage]').nth(0).get_by_role('button',expanded=False).click()
    assert p.locator('.interview-roadmap-stage-body').evaluate("(e)=>getComputedStyle(e).animationName==='none'")
    for theme in ['light','dark']:
        p.evaluate("(theme)=>document.documentElement.dataset.theme=theme",theme)
        for width in [320,390,1280]:
            p.set_viewport_size({'width':width,'height':830})
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
            assert t('interview-roadmap').locator('.interview-roadmap-stage-body').is_visible()
    p.set_viewport_size({'width':390,'height':844})
    print('all selectors show preparation first, keyboard & progress, finite/reduced motion, light/dark responsive')
    t('interview-specialization').select_option('it_python'); assert 'Python' in t('interview-preview').inner_text();p.locator('.ih-config summary').click();t('interview-level').select_option('Junior');t('interview-length').select_option('3'); assert '3 вопроса' in t('interview-preview').inner_text();p.reload();assert t('interview-specialization').input_value()=='it_python';print('specialty + strict preferences persist')
    t('interview-preparation-example').locator('summary').first.click();assert 'генератор' in p.locator('.ih-guide-steps').inner_text();t('interview-preparation-example').locator('summary').first.click();t('interview-start').click();first=p.locator('.tools-interview-question h2').inner_text();p.locator('.tools-answer').first.click();p.get_by_role('button',name='Проверить',exact=True).click();assert p.locator('.tools-feedback').is_visible();p.get_by_role('button',name='Следующий вопрос').click();second=p.locator('.tools-interview-question h2').inner_text();assert first!=second;p.get_by_role('button',name='Выйти',exact=True).click();assert t('interview-resume-panel').is_visible();p.reload();t('interview-resume').click();assert p.locator('.tools-interview-question h2').inner_text()==second;print('practice, explanation, next, exit, reload, resume correct index')
    p.get_by_role('button',name='Обзор вопросов').click();p.get_by_role('button',name=re.compile('Завершить и открыть')).click();assert p.locator('#iv-report-heading').is_visible();p.get_by_role('button',name='К выбору тренировки').click();t('interview-history').locator('summary').click();assert 'из 1 проверенных' in t('interview-history').inner_text();assert not t('interview-resume-panel').count();print('partial attempt recorded; no zero-filled skipped scores')
    p.get_by_role('radio',name=re.compile('Репетиция')).check();t('interview-timer').select_option('10');t('interview-start').click();assert p.get_by_role('timer').is_visible();p.get_by_role('button',name='Выйти',exact=True).click();t('interview-start').click();assert t('interview-replace').is_visible();p.get_by_role('button',name='Оставить черновик').click();assert t('interview-resume-panel').is_visible();print('mock deadline; non-destructive replacement guard')
    # Explicit, server-checked rule fallback; an unavailable unrelated backend must not
    # silently publish an unreviewed route or open a round while Qwen is pending.
    p.route('**/api/interview/analyze',lambda r:r.fulfill(json={'engine':'local-rules','aiReason':'Fixture: модель недоступна.'}))
    p.get_by_role('button',name='Своя вакансия',exact=True).click();t('interview-title').fill('Python аналитик');t('interview-description').fill('Python, PostgreSQL и SQL для регулярной аналитики');p.get_by_role('button',name='По направлению').click();p.get_by_role('button',name='Своя вакансия').click();assert t('interview-title').input_value()=='Python аналитик';assert 'PostgreSQL' in t('interview-description').input_value();t('interview-analyze').click();t('interview-rule-fallback').wait_for();assert not t('interview-analysis').count() and not t('interview-setup').count();t('interview-rule-fallback').click();t('interview-analysis').wait_for();roadmap_first();assert 'custom_' in t('interview-setup').get_attribute('data-specialization');t('interview-start').click();p.get_by_role('button',name='Заменить и начать').click();p.get_by_role('button',name='Выйти',exact=True).click();p.reload();t('interview-resume').click();assert p.locator('.tools-interview-question').is_visible();p.get_by_role('button',name='Выйти',exact=True).click();print('vacancy analysis, configure, replace and restore custom session after reload')
    for w in [320,390,1280]:
        p.set_viewport_size({'width':w,'height':830}); assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1'); assert t('interview-start').bounding_box()['width']>0
    assert not errors,errors;print('no horizontal overflow at 320/390/1280; no page exceptions')
    browser.close()
