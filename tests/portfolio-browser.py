"""Production Product → snapshot → Profile → revocable recipient link. Isolated real SQLite."""
import argparse
import socket
import sys
import tempfile
import threading
import time
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI, Request
from fastapi.staticfiles import StaticFiles
from playwright.sync_api import sync_playwright,expect
import uvicorn

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"backend"))
from auth import get_optional_user
import auth_db
import portfolio_routes


def run(browser):
    with tempfile.TemporaryDirectory() as temp,patch.object(auth_db,"DB_PATH",Path(temp)/"users.db"):
        auth_db.init_auth_db();portfolio_routes.init_portfolio_db()
        u=auth_db.create_user("Demoowner","qa@example.invalid","test-passphrase","#335566")
        tok=auth_db.create_session(u["id"],"browser QA")
        app=FastAPI();app.include_router(portfolio_routes.router)
        @app.get("/api/auth/me")
        def me(request:Request):
            cur=get_optional_user(request)
            return {"authenticated":bool(cur),"user":cur}
        @app.get("/api/user/progress")
        def progress():
            return {"userId":u["id"],"progress":None}
        @app.get("/api/health")
        def health():
            return {"status":"ok"}
        app.mount("/",StaticFiles(directory=str(ROOT/"dist"),html=True))
        sock=socket.socket();sock.bind(("127.0.0.1",0));port=sock.getsockname()[1]
        base=f"http://127.0.0.1:{port}"
        server=uvicorn.Server(uvicorn.Config(app,log_level="error"));th=threading.Thread(target=server.run,kwargs={"sockets":[sock]},daemon=True);th.start()
        while not server.started:time.sleep(.02)
        try:
            with sync_playwright() as pw:
                br=pw.chromium.launch(executable_path=browser,args=["--no-sandbox","--disable-dev-shm-usage"])
                ctx=br.new_context(viewport={"width":1140,"height":800})
                ctx.add_cookies([{"name":"spriq_session","value":tok,"url":base}])
                page=ctx.new_page();page.set_default_timeout(12000)
                errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
                page.on("dialog",lambda d:d.accept())
                page.goto(base+"/#/learning")
                page.locator(".learning-track[data-track=code]").click()
                page.locator(".code-hub-feature").click()
                page.get_by_test_id("code-language-typescript").click()
                page.get_by_test_id("code-goal-default:typescript").click()
                page.get_by_test_id("code-tab-product").click()
                page.get_by_test_id("project-editor-toggle").click()
                page.get_by_test_id("project-editor-html").fill("<main style='background:#41A294;padding:18px'><h1>План на пятницу</h1><p>Две встречи</p></main><!-- PRIVATE_SOURCE_NOT_FOR_SHARE -->")
                cap=page.get_by_test_id("portfolio-capture");cap.locator("summary").first.click()
                expect(cap.get_by_text("Сначала сохраните изменения HTML/CSS.")).to_be_visible()
                expect(cap.get_by_role("button",name="Подготовить снимок")).to_be_disabled()
                page.get_by_test_id("project-save-web").click()
                cap.get_by_role("button",name="Подготовить снимок").click()
                expect(cap.get_by_alt_text("Статический вид проекта",exact=False)).to_be_visible(timeout=20000)
                img=cap.locator("img").get_attribute("src")
                assert img.startswith("data:image/png;base64,") and len(img)>1000
                # Check that the actual, non-white authored background is in the image.
                color=cap.locator("img").evaluate("""img=>{const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const x=c.getContext('2d');x.drawImage(img,0,0);const a=x.getImageData(0,0,c.width,c.height).data;
                   for(let i=0;i<a.length;i+=4){if(a[i]===65&&a[i+1]===162&&a[i+2]===148)return true;}return false;}""")
                assert color,"image should contain author color"
                cap.get_by_label("Название версии").fill("Планировщик")
                cap.get_by_label("Что изменилось",exact=False).fill("Добавил план на пятницу.")
                with page.expect_response(lambda r:r.request.method=="POST" and "/api/portfolio/owners/" in r.url) as saved:
                    cap.get_by_role("button",name="Сохранить в портфолио").click()
                assert saved.value.status==201 and "PRIVATE_SOURCE_NOT_FOR_SHARE" not in saved.value.request.post_data
                expect(cap.get_by_text("Сохранена версия 1.",exact=False)).to_be_visible()
                cap.get_by_role("link",name="Открыть портфолио в профиле").click()
                panel=page.get_by_test_id("portfolio-profile");panel.locator("summary").first.click()
                panel.get_by_role("button",name="Планировщик · v1",exact=False).click()
                expect(panel.get_by_text("Доступ закрыт",exact=False)).to_be_visible()
                panel.get_by_role("button",name="Создать ссылку").click()
                url=panel.get_by_label("Ссылка на эту версию").input_value()
                assert "?view=portfolio#" in url and tok not in url
                guest=br.new_context(viewport={"width":320,"height":770})
                public=guest.new_page();paths=[];public.on("request",lambda r:paths.append(r.url))
                public.goto(url)
                expect(public.get_by_role("heading",name="Планировщик")).to_be_visible()
                expect(public.locator("img")).to_have_attribute("src",img)
                assert not any("/api/auth/" in p or "/api/user/" in p for p in paths)
                assert public.evaluate("document.documentElement.scrollWidth <= innerWidth")
                public.get_by_label("Отзыв автору").fill("Добавьте субботу")
                public.get_by_role("button",name="Оставить отзыв").click()
                expect(public.get_by_text("Отзыв сохранён",exact=False)).to_be_visible()
                panel.get_by_role("button",name="Обновить портфолио").click()
                panel.locator("summary").filter(has_text="Отзывы (1)").click()
                expect(panel.get_by_text("Добавьте субботу",exact=True)).to_be_visible()
                panel.get_by_role("button",name="Отозвать ссылку").click()
                expect(panel.get_by_text("Ссылка отозвана",exact=False)).to_be_visible()
                public.reload()
                expect(public.get_by_text("Ссылка недействительна",exact=False)).to_be_visible()
                # Use the actual feedback → edit → new immutable version route.
                panel.get_by_role("button",name="Открыть проект для доработки").click()
                expect(page.get_by_test_id("project-visual-workspace")).to_be_visible()
                expect(page.get_by_test_id("project-static-html")).to_be_visible()
                page.get_by_test_id("project-editor-toggle").click()
                page.get_by_test_id("project-editor-html").fill("<main><h1>Пятница и суббота</h1></main>")
                page.get_by_test_id("project-save-web").click()
                cap.locator("summary").first.click()
                cap.get_by_role("button",name="Подготовить снимок").click()
                cap.get_by_label("Название версии").fill("Планировщик")
                cap.get_by_label("Что изменилось",exact=False).fill("Добавил субботу по отзыву.")
                cap.get_by_role("button",name="Сохранить в портфолио").click()
                expect(cap.get_by_text("Сохранена версия 2.",exact=False)).to_be_visible()
                cap.get_by_role("link",name="Открыть портфолио в профиле").click()
                panel.locator("summary").first.click()
                panel.get_by_role("button",name="Планировщик · v2",exact=False).click()
                panel.locator("summary").filter(has_text="Отзывы (0)").click()
                panel.get_by_role("button",name="Сравнить с предыдущей версией").click()
                expect(panel.get_by_text("Предыдущая сохранённая версия · v1")).to_be_visible()
                expect(panel.get_by_text("Добавил план на пятницу.",exact=True)).to_be_visible()
                expect(panel.get_by_text("Добавил субботу по отзыву.",exact=True)).to_be_visible()
                assert not errors,errors
                guest.close();ctx.close();br.close()
                print("PASS: live production Product, unsaved protection, pixel capture/color, no raw source, account save, profile listing, private preview, share, unauthenticated 320px viewer, real feedback, revocation, reopen exact project, immutable v2 and comparison")
        finally:
            server.should_exit=True;th.join(timeout=3);sock.close()

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("--browser",required=True);run(p.parse_args().browser)
