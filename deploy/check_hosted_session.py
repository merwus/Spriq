"""Real local HTTPS -> Caddy -> isolated production API/account -> restart smoke.
No Docker, real user records, public DNS, root trust changes or model downloads.
Use --caddy /path/to/caddy --python /path/to/backend/venv/python.
"""
import argparse
import contextlib
import http.client
from http.cookies import SimpleCookie
import json
import os
from pathlib import Path
import secrets
import socket
import ssl
import subprocess
import tempfile
import time

ROOT=Path(__file__).resolve().parents[1]

def port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0)); return sock.getsockname()[1]

def stop(proc):
    if proc.poll() is None:
        proc.terminate()
        try: proc.wait(timeout=8)
        except subprocess.TimeoutExpired: proc.kill();proc.wait(timeout=3)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--caddy",type=Path,required=True)
    parser.add_argument("--python",type=Path,required=True)
    args=parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="spriq-hosted-session-") as directory, contextlib.ExitStack() as exits:
        tmp=Path(directory); data=tmp/"learners"; data.mkdir()
        front=port();api=port()
        while api==front:api=port()
        origin=f"https://127.0.0.1:{front}"
        (tmp/"Caddyfile").write_text(f"""
{{
 admin off
 skip_install_trust
 auto_https disable_redirects
}}
{origin} {{
 bind 127.0.0.1
 tls internal
 import routes.caddy
}}
""",encoding="utf-8")
        (tmp/"routes.caddy").write_bytes((ROOT/"deploy/routes.caddy").read_bytes())
        baseline={k:v for k,v in os.environ.items() if not k.startswith("SPRIQ_")}
        env=dict(baseline,SPRIQ_ENV="production",SPRIQ_PUBLIC_ORIGIN=origin,SPRIQ_COOKIE_SECURE="true",
                 SPRIQ_DATA_DIR=str(data),SPRIQ_ISOLATED_RUNNER="false",PYTHONDONTWRITEBYTECODE="1")
        # No model initialization: only auth and minimal private liveness.
        def up():
            log=exits.enter_context((tmp/"api.log").open("ab"))
            proc=subprocess.Popen([str(args.python.resolve()),"-m","uvicorn","main:app","--host","127.0.0.1","--port",str(api),
                "--workers","1","--proxy-headers","--forwarded-allow-ips=127.0.0.1","--no-access-log"],
                cwd=ROOT/"backend",env=env,stdout=log,stderr=log)
            exits.callback(stop,proc)
            for _ in range(150):
                if proc.poll() is not None: raise RuntimeError("Isolated API startup failed; check production environment.")
                try:
                    c=http.client.HTTPConnection("127.0.0.1",api,timeout=.5)
                    c.request("GET","/healthz");status=c.getresponse().status;c.close()
                    if status==200: return proc
                except OSError:pass
                time.sleep(.1)
            raise RuntimeError("Isolated production API not live")
        proc=up()
        cenv=dict(baseline,APPDATA=directory,XDG_DATA_HOME=directory,XDG_CONFIG_HOME=directory,
                  SPRIQ_WEB_ROOT=str((ROOT/"dist").resolve()).replace("\\","/"),SPRIQ_UPSTREAM=f"127.0.0.1:{api}")
        clog=exits.enter_context((tmp/"caddy.log").open("wb"))
        proxy=subprocess.Popen([str(args.caddy.resolve()),"run","--config",str(tmp/"Caddyfile"),"--adapter","caddyfile"],cwd=tmp,env=cenv,stdout=clog,stderr=clog)
        exits.callback(stop,proxy)
        for _ in range(100):
            roots=list(tmp.glob("**/pki/authorities/local/root.crt"))
            if proxy.poll() is not None:raise RuntimeError("Isolated Caddy startup failed")
            if roots and list(tmp.glob("**/certificates/**/127.0.0.1.crt")): break
            time.sleep(.1)
        if not roots: raise RuntimeError("No disposable test CA")
        ctx=ssl.create_default_context(cafile=str(roots[0]))
        def call(method,path,headers=None,data=None):
            c=http.client.HTTPSConnection("127.0.0.1",front,timeout=8,context=ctx)
            try:
                c.request(method,path,body=json.dumps(data).encode() if data is not None else None,headers=headers or {})
                r=c.getresponse(); return r.status,dict((k.lower(),v) for k,v in r.getheaders()),r.read()
            finally:c.close()
        status,h,b=call("GET","/",{"Accept":"text/html"})
        assert status==200 and b==(ROOT/"dist/index.html").read_bytes()
        name="smoke"+secrets.token_hex(4)
        status,h,b=call("POST","/api/auth/register",{"Origin":origin,"Content-Type":"application/json"},
            {"username":name,"email":name+"@example.invalid","password":secrets.token_urlsafe(24)})
        assert status in (200,201),status
        answer=json.loads(b);assert "token" not in answer and "sessionToken" not in answer
        cookie=SimpleCookie();cookie.load(h.get("set-cookie",""));value=cookie["__Host-spriq_session"]
        assert value["secure"] and value["httponly"] and value["path"]=="/" and not value["domain"]
        assert "no-store" in h["cache-control"]
        sid=value.key+"="+value.value
        stop(proc);up()
        status,h,b=call("GET","/api/auth/me",{"Cookie":sid})
        assert status==200 and json.loads(b)["user"]["username"]==name
        assert (data/"spriq_users.db").is_file()
        print("Verified actual production HTTPS registration, cookie-only login, private data mount and authenticated session after API restart.")

if __name__=="__main__":main()
