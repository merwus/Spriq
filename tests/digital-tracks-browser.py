"""Production entry, actual portable outputs and scoped restore. No network service required."""
import argparse, threading, tempfile
from functools import partial
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
class App(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_GET(self):
        if self.path.startswith('/api/'):
            self.send_error(503);return
        super().do_GET()
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--browser');args=parser.parse_args()
    root=Path(__file__).resolve().parents[1]
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(App,directory=str(root/'dist')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=args.browser,args=['--no-sandbox','--disable-dev-shm-usage'])
            for width in [320,1280]:
                ctx=browser.new_context(viewport={'width':width,'height':800},service_workers='block',accept_downloads=True)
                p=ctx.new_page();p.set_default_timeout(10000);errors=[];p.on('pageerror',lambda e: errors.append(str(e)))
                p.goto(f'http://127.0.0.1:{server.server_port}/#/learning')
                p.locator('[data-track=digital]').click();p.locator('.digital-card').filter(has_text='От таблицы к решению').click()
                go=p.get_by_role('button',name='Проверить и продолжить')
                go.click();expect(p.get_by_role('status').last).to_contain_text('Сравните ID')
                p.get_by_label('Строка 7 · L06').uncheck();p.get_by_label('Строка 10 · L09').uncheck();go.click()
                p.get_by_label('Формула D2').fill('=C2/B2*100');go.click()
                p.get_by_label('Период').select_option('2');p.get_by_label('Посещения за вторую неделю').fill('59');go.click()
                p.get_by_label('Показатель',exact=True).select_option('rate');p.get_by_label('Заголовок диаграммы').fill('Явка за неделю 2');go.click()
                p.reload();expect(p.get_by_role('heading',name='Написать вывод')).to_be_visible()
                p.get_by_label('Что видно на графике?').fill('У мастерской явка на 20 п. п. выше.');p.get_by_label('Чего данные не показывают?').fill('Пропуски не показывают причины.');p.get_by_label('Что предлагаете проверить?').fill('Сравним занятия в одно время.');go.click()
                p.get_by_label('Почему вы исключили',exact=False).fill('Повторная запись не является отдельным занятием.')
                p.get_by_role('button',name='Проверить комплектность').click();expect(p.get_by_role('heading',name='Комплект готов к показу')).to_be_visible()
                for btn,needle in [('Скачать презентацию','У мастерской явка'),('Скачать таблицу CSV','L05;30;24;80,00')]:
                    with p.expect_download() as h:p.get_by_role('button',name=btn).click()
                    assert needle in h.value.path().read_text(encoding='utf-8-sig')
                assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
                p.get_by_role('button',name='Мастерские',exact=True).click();p.locator('.digital-card').filter(has_text='Фактчек').click()
                for i,v in enumerate(['yes','no','unknown']):p.locator('.digital-controls select').nth(i).select_option(v)
                go.click();p.get_by_label('Где проверить число').select_option('A');p.get_by_label('Где проверить, когда').select_option('B');go.click()
                p.get_by_label('Относительный рост').fill('25');go.click();p.get_by_label('Исправленная заметка').fill('Визиты выросли с 40 до 50 по журналу А; причина не установлена.');go.click()
                p.get_by_label('Какие дополнительные наблюдения').fill('Сравнить одинаковое количество занятий с рассылкой и без неё.');p.get_by_role('button',name='Проверить комплектность').click()
                with p.expect_download() as h:p.get_by_role('button',name='Скачать досье').click()
                assert 'причина не установлена' in h.value.path().read_text()
                p.get_by_role('button',name='Все разделы обучения').click();p.locator('[data-track=oge]').click()
                detail=p.locator('[data-testid=exam-language-pilot]');detail.locator('summary').click();detail.get_by_label('Язык практикума').select_option('fr')
                for i,ans in enumerate(['mercredi','mairie','3']):detail.locator('input').nth(i).fill(ans)
                detail.get_by_role('button').click();expect(detail.get_by_role('status')).to_contain_text('3 из 3')
                expect(detail.locator('a')).to_have_attribute('href','https://doc.fipi.ru/oge/demoversii-specifikacii-kodifikatory/2027/fya_9_2027.zip')
                detail.locator('summary').click();p.locator('.exam-subject-card').filter(has_text='Литература').click()
                p.locator('.exam-list-controls select').select_option('25');p.get_by_role('button',name='Начать полный вариант').click()
                for i in range(1,6):
                    expect(p.locator('.exam-task')).to_contain_text(f'Задание {i} из 5')
                    p.locator('.exam-task textarea').fill('Моё сопоставление образов с опорой на две детали текста.')
                    if i<5:p.get_by_role('button',name='Следующее').click()
                expect(p.locator('.exam-task')).to_contain_text('5.5.');assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1')
                assert not errors,errors;ctx.close()
                print(f'PASS {width}px: both end-to-end workshops, restore, 3 downloads, language check and 5 literature positions.')
            browser.close()
    finally:server.shutdown();server.server_close()
if __name__=='__main__':main()
