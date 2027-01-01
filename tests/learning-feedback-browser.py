"""Production entry test with real FastAPI/SQLite and two disposable browser sessions.
Build first; then python tests/learning-feedback-browser.py --browser /path/to/chromium.
"""
import argparse, os, socket, sys, tempfile, threading, time
from pathlib import Path
from contextlib import ExitStack
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'backend'))
import auth_db, courses_db, course_assets, ege_db, scheduler, uvicorn
from fastapi.staticfiles import StaticFiles
from playwright.sync_api import sync_playwright,expect
from test_learning_feedback import fixture
def run(browser_path):
    checks=[]
    def ok(name,value=True):
        assert value,name
        checks.append(name)
    with ExitStack() as stack:
        tmp=Path(stack.enter_context(tempfile.TemporaryDirectory()))
        for mod,field,dest in [(auth_db,'DB_PATH','users.db'),(courses_db,'COURSES_DB_PATH','courses.db'),(course_assets,'ASSET_DB_PATH','assets.db'),(course_assets,'ASSET_ROOT','media'),(ege_db,'DB_PATH','ege.db')]:
            stack.enter_context(patch.object(mod,field,tmp/dest))
        stack.enter_context(patch.object(scheduler,'start_background_scheduler',lambda:None))
        import main,learning_feedback as lf
        main.app.mount('/', StaticFiles(directory=ROOT/'dist',html=True),name='test-ui')
        users=[auth_db.create_user('learner'+str(i),f'l{i}@example.invalid','only-test-password') for i in range(7)]
        tokens=[auth_db.create_session(u['id']) for u in users]
        courses_db.upsert_course(fixture(),users[0]['id'],0,author='Автор')
        courses_db.publish_course('feedback_fixture',users[0]['id'],1,'public')
        for u in users[2:6]:
            lf.set_consent('feedback_fixture',lf.Consent(enabled=True),u['id'])
            lf.record_signal('feedback_fixture',lf.Signal(revision=2,stepId='q',kind='pass'),u['id'])
        sock=socket.socket();sock.bind(('127.0.0.1',0));sock.listen();port=sock.getsockname()[1]
        server=uvicorn.Server(uvicorn.Config(main.app,log_level='error',access_log=False))
        thread=threading.Thread(target=server.run,kwargs={'sockets':[sock]},daemon=True);thread.start()
        stack.callback(lambda:thread.join(6));stack.callback(setattr,server,'should_exit',True)
        for _ in range(100):
            if server.started:break
            time.sleep(.05)
        origin=f'http://127.0.0.1:{port}'
        pw=stack.enter_context(sync_playwright())
        browser=pw.chromium.launch(executable_path=browser_path,args=['--disable-dev-shm-usage','--no-sandbox'])
        stack.callback(browser.close)
        def page(index,width):
            c=browser.new_context(viewport={'width':width,'height':900},service_workers='block',reduced_motion='reduce')
            if index is not None:c.add_cookies([{'name':'spriq_session','value':tokens[index],'url':origin}])
            p=c.new_page();p.set_default_timeout(10000);return p
        s=page(1,360);author=page(0,1280);teacher=page(6,390)
        s.goto(origin+'/#/custom_courses?course=feedback_fixture');s.get_by_text('Действия с программой',exact=True).click()
        consent=s.get_by_role('checkbox',name='Учитывать мои шаги',exact=False);expect(consent).not_to_be_checked()
        consent.click();expect(consent).to_be_checked();s.get_by_text('Действия с программой',exact=True).click()
        s.get_by_role('button',name='4',exact=True).click();s.get_by_role('button',name='Проверить',exact=True).click()
        s.get_by_role('button',name='2. Решение',exact=False).click()
        s.get_by_label('Ваше решение',exact=True).fill('Решение участника: итог 4, так как 2 + 2 = 4.')
        s.get_by_text('Запросить проверку у преподавателя',exact=True).click()
        s.get_by_label('Текст для проверки').fill('Версия для преподавателя: итог 4.')
        s.get_by_role('button',name='Создать приватную ссылку').click()
        ticket=s.get_by_label('Ссылка для приглашения');expect(ticket).to_be_visible();link=ticket.input_value()
        ok('learner controls exact text and link stays inside URL fragment',link.startswith(origin+'/#/custom_courses?review='))
        ok('360px learner form has no overflow',s.evaluate('document.documentElement.scrollWidth <= innerWidth+1'))
        t=teacher;t.goto(link);t.get_by_role('button',name='Принять и открыть эту версию').click()
        expect(t.get_by_text('Версия для преподавателя: итог 4.',exact=True)).to_be_visible()
        ok('recipient sees only explicit snapshot, never private draft',t.get_by_text('Решение участника:',exact=False).count()==0)
        t.get_by_label('Общий отзыв').fill('Покажите ход вычисления.')
        t.get_by_role('button',name='Отправить отзыв по этой версии').click()
        expect(t.get_by_text('Покажите ход вычисления.',exact=True)).to_be_visible()
        ok('private teacher comment persisted')
        s.get_by_role('link',name='Мои работы').click();s.get_by_role('button',name='Решение · v1').click()
        expect(s.get_by_text('Покажите ход вычисления.',exact=True)).to_be_visible()
        s.get_by_text('Доработать и передать новую версию').click()
        s.get_by_label('Новое решение').fill('Исправленная версия с вычислением 2+2.')
        s.get_by_role('button',name='Сохранить новую версию').click()
        expect(s.get_by_text('Моя работа · версия 2',exact=True)).to_be_visible()
        s.get_by_text('Сравнить с прошлыми версиями',exact=False).click()
        expect(s.get_by_text('Версия для преподавателя: итог 4.',exact=True)).to_be_visible()
        ok('student compares immutable versions and previous feedback')
        t.get_by_role('button',name='Обновить работу').click()
        expect(t.get_by_role('alert')).to_contain_text('недоступен')
        ok('resubmission invalidates old teacher access even by id')
        author.goto(origin+'/#/custom_courses');author.get_by_test_id('studio-open').click();author.get_by_test_id('studio-edit').first.click()
        author.get_by_text('Где застревают ученики').click()
        part=author.locator('.lf-analysis article').filter(has_text='Проверяемый шаг');expect(part).to_be_visible()
        ok('5 distinct consenting learners revealed, no rows for tiny samples',part.locator('dd').all_text_contents()==['5','5','5','Скрыто'])
        part.get_by_role('button',name='Открыть шаг в редакторе').click()
        expect(author.get_by_test_id('step-title')).to_have_value('Проверяемый шаг')
        ok('author opens exact problem step in existing editor')
        t.get_by_role('button',name='← Работы и группы').click();t.get_by_text('Я преподаю: создать закрытую группу').click()
        t.get_by_label('Название группы').fill('Математика');t.get_by_role('button',name='Создать группу',exact=True).click()
        group_link=t.get_by_label('Ссылка для приглашения');expect(group_link).to_be_visible()
        s.goto(group_link.input_value());s.get_by_label('Имя в группе',exact=False).fill('Ученик А');s.get_by_role('button',name='Вступить в группу').click()
        expect(s.get_by_role('heading',name='Математика')).to_be_visible()
        t.get_by_text('Назначить задание',exact=True).click();t.get_by_label('Тема или номер варианта').fill('Практика, вариант 2');t.get_by_label('Что сделать').fill('Проверьте формулу и объясните ответ.');t.get_by_label('К какому дню').fill('2099-01-15')
        t.get_by_label('Опубликованная программа',exact=False).select_option('feedback_fixture');t.get_by_role('button',name='Назначить группе').click()
        expect(t.get_by_text('Практика, вариант 2',exact=True)).to_be_visible()
        s.get_by_role('button',name='← Работы и группы').click();s.get_by_role('button',name='Математика · учусь').click()
        s.get_by_role('button',name='Отметить выполненным').click();expect(s.get_by_role('button',name='Отменить мою отметку')).to_be_visible()
        ok('group member opens private assignment with due date and real course link','course=feedback_fixture' in s.get_by_role('link',name='Открыть программу').get_attribute('href'))
        ok('member cannot enumerate other learners',s.get_by_text('Исключить',exact=True).count()==0)
        print(f'{len(checks)}/{len(checks)} real-browser checks: '+', '.join(checks),flush=True)
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--browser',default=os.getenv('SPRIQ_BROWSER'));run(parser.parse_args().browser)
