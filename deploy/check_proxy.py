"""Local integration test of the actual Caddy routes with a real built dist directory.
Requires a Caddy 2.11+ executable, Python 3.11+ and npm run build. A temporary
private CA, high loopback ports and a synthetic upstream keep real users untouched.
"""
import argparse
import contextlib
import hashlib
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import re
import socket
import ssl
import subprocess
import tempfile
import threading
import time

ROOT = Path(__file__).resolve().parents[1]
class Probe(BaseHTTPRequestHandler):
    def do_GET(self):
        body = json.dumps({"scheme": self.headers.get("X-Forwarded-Proto"), "host": self.headers.get("Host"),
                           "peer": self.headers.get("X-Forwarded-For"), "path": self.path}).encode()
        self.send_response(200 if self.path == "/api/probe" else 404)
        self.send_header("Content-Type","application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers(); self.wfile.write(body)
    def log_message(self, *_): pass

def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0)); return sock.getsockname()[1]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--caddy", required=True, type=Path)
    parser.add_argument("--dist", default=ROOT/"dist", type=Path)
    args = parser.parse_args()
    assert (args.dist/"index.html").is_file(), "Build the frontend first"
    with tempfile.TemporaryDirectory(prefix="spriq-proxy-test-") as work, ThreadingHTTPServer(("127.0.0.1",0),Probe) as server:
        tmp=Path(work)
        thread=threading.Thread(target=server.serve_forever,daemon=True); thread.start()
        port=free_port()
        # Copy production routing unchanged. Replace only site location/port and
        # certificate issuance: this test must never bind publicly or install trust.
        (tmp/"routes.caddy").write_bytes((ROOT/"deploy/routes.caddy").read_bytes())
        (tmp/"Caddyfile").write_text("""
{
 admin off
 skip_install_trust
 auto_https disable_redirects
}
https://localhost:%d {
 bind 127.0.0.1
 tls internal
 import routes.caddy
}
""" % port, encoding="utf-8")
        env=dict(os.environ, XDG_DATA_HOME=work, XDG_CONFIG_HOME=work, APPDATA=work,
                 SPRIQ_WEB_ROOT=str(args.dist.resolve()).replace("\\","/"),
                 SPRIQ_UPSTREAM=f"127.0.0.1:{server.server_port}")
        with (tmp/"caddy.log").open("wb") as logs:
            proc=subprocess.Popen([str(args.caddy.resolve()),"run","--config",str(tmp/"Caddyfile"),"--adapter","caddyfile"],
                                  stdout=logs,stderr=logs,env=env,cwd=work)
            try:
                for _ in range(120):
                    roots=list(tmp.glob("**/pki/authorities/local/root.crt"))
                    if roots:
                        with contextlib.suppress(OSError):
                            with socket.create_connection(("127.0.0.1",port),.1): break
                    if proc.poll() is not None: raise RuntimeError("Caddy exited before serving")
                    time.sleep(.1)
                else: raise RuntimeError("Caddy did not produce its ephemeral test CA")
                ctx=ssl.create_default_context(cafile=str(roots[0]))
                def get(path, accept="*/*"):
                    conn=http.client.HTTPSConnection("localhost",port,context=ctx,timeout=5)
                    conn.request("GET",path,headers={"Accept":accept})
                    response=conn.getresponse(); result=(response.status,dict((k.lower(),v) for k,v in response.getheaders()),response.read())
                    conn.close(); return result
                status,headers,html=get("/", "text/html")
                assert status==200 and html==(args.dist/"index.html").read_bytes()
                assert headers.get("cache-control")=="no-cache" and "max-age=" in headers["strict-transport-security"]
                assert "frame-ancestors" in headers["content-security-policy"] and headers["x-content-type-options"]=="nosniff"
                assert get("/learning/lesson", "text/html")[2]==html
                file=re.search(rb'(?:src|href)="(/assets/[^"]+\.js)"',html).group(1).decode()
                status,h,body=get(file)
                assert status==200 and "immutable" in h["cache-control"] and body==(args.dist/file[1:]).read_bytes()
                for path in ("/assets/no-such-chunk.js","/runtime/missing.wasm","/data/no-file.json","/.git/config"):
                    assert get(path,"text/html")[0]==404, path
                assert get("/assets/no-such-chunk.js")[1].get("cache-control")=="no-store"
                for name in ("sw.js","registerSW.js","manifest.webmanifest","sql-wasm.wasm"):
                    status,h,body=get("/"+name)
                    assert status==200 and h["cache-control"]=="no-cache" and body==(args.dist/name).read_bytes(),name
                manifest=json.loads((ROOT/"src/services/pyodideAssets.json").read_text())
                for asset in manifest["assets"]:
                    status,h,body=get(manifest["localPath"]+asset["name"])
                    assert status==200 and hashlib.sha256(body).hexdigest()==asset["sha256"]
                    assert "immutable" in h["cache-control"]
                status,h,body=get("/api/probe")
                assert h["cache-control"]=="no-store"
                result=json.loads(body)
                assert status==200 and result=={"host":f"localhost:{port}","peer":"127.0.0.1","scheme":"https","path":"/api/probe"},result
                status,h,body=get("/api/missing","text/html")
                assert status==404 and json.loads(body)["path"]=="/api/missing"
                print("Verified actual TLS, SPA navigation, proxy forwarding, private API caching, missing assets, PWA update paths and five pinned Python mirror files.")
            finally:
                proc.terminate()
                try: proc.wait(timeout=8)
                except subprocess.TimeoutExpired: proc.kill(); proc.wait(timeout=5)
                server.shutdown()

if __name__=="__main__": main()
