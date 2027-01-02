"""Bounded learning-traffic smoke on a disposable loopback-only SPRIQ instance.

Run with backend's Python after npm run build. No target URL is accepted.
Only source modules, manifest files and the built app's public entry JS are
staged. All accounts, databases and server state are synthetic and ephemeral.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import contextlib
import hashlib
import http.client
import json
import math
import os
import platform
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
COHORTS = (1, 5, 15)
MAX_ROUNDS = 3
PER_REQUEST_TIMEOUT = 4
HARD_TIMEOUT = 90
MAX_RESPONSE = 2 * 1024 * 1024
MANIFESTS = ("local_ai_manifest.json", "media_ai_manifest.json", "speech_tts_manifest.json")
OPERATIONS = ("health", "entry_js", "exam_subjects", "courses", "identity",
              "plan_create", "plan_update", "plan_read", "plan_remove", "plan_read_removed")


class EntryScript(HTMLParser):
    def __init__(self):
        super().__init__()
        self.entries = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "script" and values.get("type") == "module":
            path = values.get("src") or ""
            if re.fullmatch(r"/assets/[\w.-]+\.js", path, re.ASCII):
                self.entries.append(path)


def stage(root, tmp):
    backend = tmp / "backend"
    backend.mkdir()
    (tmp / "data").mkdir()
    for path in sorted((root / "backend").glob("*.py")):
        if path.is_file() and not path.is_symlink():
            shutil.copyfile(path, backend / path.name)
    for name in MANIFESTS:
        shutil.copyfile(root / "backend" / name, backend / name)
    # Copy only the production entry JS, not user assets, credentials or runtime models.
    dist = root / "dist"
    parser = EntryScript()
    if not (dist / "index.html").is_file():
        raise ValueError("Missing dist/index.html: run npm run build first")
    parser.feed((dist / "index.html").read_text(encoding="utf-8"))
    if len(parser.entries) != 1:
        raise ValueError("Expected one built module entry; rebuild dist")
    entry = dist / parser.entries[0][1:]
    if (entry.is_symlink() or entry.resolve().parent != (dist / "assets").resolve() or
            not 0 < entry.stat().st_size <= MAX_RESPONSE):
        raise ValueError("Production JS entry is missing, outside assets or exceeds the smoke size budget")
    shutil.copyfile(entry, tmp / "entry.js")
    return parser.entries[0]


def stats(values):
    ordered = sorted(values)
    def quantile(fraction):
        return round(ordered[max(0, math.ceil(len(ordered) * fraction) - 1)], 2) if ordered else None
    return {"n": len(ordered), "p50_ms": quantile(.50), "p95_ms": quantile(.95), "max_ms": quantile(1)}


def summarize(clients, rounds, elapsed, samples):
    names = {name: stats([ms for n, ms, error in samples if n == name]) for name in OPERATIONS}
    errors = Counter(f"{n}:{error}" for n, _, error in samples if error)
    return {
        "clients": clients, "rounds_per_client": rounds, "requests": len(samples),
        "expected": clients * rounds * len(OPERATIONS), "errors": dict(errors),
        "elapsed_seconds": round(elapsed, 3), "completed_rps": round(len(samples) / max(elapsed, .001), 2),
        **stats([ms for _, ms, _ in samples]), "by_operation": names,
    }


def public_headers(port):
    production = os.environ.get("SPRIQ_ENV") == "production"
    if production:
        # Only the private fixture socket is contacted. This represents the proxy's
        # forwarding hop; it does not measure HTTPS, TLS, DNS, a CDN or Caddy.
        return {"Host": "learn.example.invalid", "X-Forwarded-Proto": "https"}, "https://learn.example.invalid", "__Host-spriq_session"
    return {}, f"http://127.0.0.1:{port}", "spriq_session"


def validate_edits(port, identity, start):
    """Ordinary form validation on disposable profiles, outside timed latency."""
    uid, token, _ = identity
    public, origin, cookie = public_headers(port)
    headers = {**public, "Content-Type":"application/json", "Origin":origin,
               "Cookie":f"{cookie}={token}", "X-SPRIQ-Account":str(uid)}
    outcomes = []
    with contextlib.closing(http.client.HTTPConnection("127.0.0.1", port, timeout=PER_REQUEST_TIMEOUT)) as conn:
        start.wait(timeout=10)
        for label, username, expected in (("too_short", "a", 422), ("too_long", "x" * 29, 422), ("form_body_limit", "x" * 4097, 413)):
            conn.request("PUT", "/api/auth/profile", body=json.dumps({"username":username}), headers=headers)
            r = conn.getresponse()
            content = r.read(MAX_RESPONSE + 1)
            outcomes.append((label, r.status == expected and 0 < len(content) <= MAX_RESPONSE and "no-store" in r.getheader("Cache-Control", "")))
        conn.request("GET", "/api/auth/me", headers=headers)
        r = conn.getresponse()
        value = json.loads(r.read(MAX_RESPONSE + 1))
        outcomes.append(("unchanged_profile", r.status == 200 and value["user"]["id"] == uid and value["user"]["username"] == identity[2]))
    return outcomes


def exercise(port, digest, js_url, identity, rounds, start):
    uid, token, _ = identity
    public, origin, cookie = public_headers(port)
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=PER_REQUEST_TIMEOUT)
    samples = []

    def request(name, verb, path, *, payload=None, validate=lambda value: True, private=False):
        begin = time.perf_counter()
        error = None
        value = None
        try:
            headers = dict(public)
            if private:
                headers.update({"Cookie": f"{cookie}={token}", "X-SPRIQ-Account": str(uid)})
            if payload is not None:
                headers.update({"Content-Type": "application/json", "Origin": origin})
            body = json.dumps(payload).encode() if payload is not None else None
            conn.request(verb, path, body=body, headers=headers)
            response = conn.getresponse()
            raw = response.read(MAX_RESPONSE + 1)
            if len(raw) > MAX_RESPONSE:
                error = "size"
            elif response.status != 200:
                error = f"http_{response.status}"
            elif name == "entry_js":
                if hashlib.sha256(raw).digest() != digest:
                    error = "content"
            else:
                value = json.loads(raw)
                if private and "no-store" not in response.getheader("Cache-Control", "").lower():
                    error = "missing_no_store"
                elif not validate(value):
                    error = "content"
        except (OSError, ValueError, http.client.HTTPException, KeyError, TypeError) as exc:
            # Never include response bodies, session tokens or path/query text in reports.
            error = type(exc).__name__
        finally:
            samples.append((name, (time.perf_counter() - begin) * 1000, error))
            if error:
                conn.close()
        return value if not error else None

    try:
        start.wait(timeout=10)
        for lap in range(rounds):
            request("health", "GET", "/api/health", validate=lambda x: isinstance(x, dict) and x.get("localExecEnabled") is False)
            request("entry_js", "GET", js_url)
            request("exam_subjects", "GET", "/api/ege/subjects", validate=lambda x: bool(x["subjects"] and x["ogeSubjects"]))
            request("courses", "GET", "/api/courses", validate=lambda x: any(c["id"] == "smoke_sample" for c in x["courses"]))
            request("identity", "GET", "/api/auth/me", private=True, validate=lambda x: x["authenticated"] and x["user"]["id"] == uid)
            key = "spriq_private_v1:" + json.dumps([f"account:{uid}", "plan", f"smoke-{lap}"], separators=(",", ":"))
            def write(name, rev, value):
                return request(name, "PUT", "/api/user/study", private=True,
                               payload={"userId": uid, "key": key, "expected": rev, "value": value},
                               validate=lambda x: x["userId"] == uid and x["revision"] > rev)
            def read(name, rev, value):
                request(name, "GET", f"/api/user/study?userId={uid}&after={max(0, rev - 1)}", private=True,
                        validate=lambda x: x["userId"] == uid and not x["more"] and
                        x["rows"] == [{"key": key, "value": value, "revision": rev}])
            a = write("plan_create", 0, '{"step":1}') or {}
            b = write("plan_update", a.get("revision", 0), '{"step":2}') or {}
            read("plan_read", b.get("revision", 0), '{"step":2}')
            c = write("plan_remove", b.get("revision", 0), None) or {}
            read("plan_read_removed", c.get("revision", 0), None)
    finally:
        conn.close()
    return samples


def run_scenario(clients, rounds, port, digest, entry, identities):
    gate = threading.Barrier(clients + 1)
    with concurrent.futures.ThreadPoolExecutor(max_workers=clients) as workers:
        futures = [workers.submit(exercise, port, digest, entry, identities[i], rounds, gate) for i in range(clients)]
        begin = time.perf_counter()
        gate.wait(timeout=10)
        samples = [sample for future in futures for sample in future.result(timeout=HARD_TIMEOUT)]
        duration = time.perf_counter() - begin
    return summarize(clients, rounds, duration, samples)


def worker(tmp, entry, rounds):
    # This branch runs only in the isolated child. Do not import the source checkout's backend.
    backend = tmp / "backend"
    sys.path.insert(0, str(backend))
    import scheduler
    scheduler.start_background_scheduler = lambda: None
    import main, auth_db, courses_db, ege_db, course_assets
    import uvicorn
    from starlette.responses import FileResponse
    paths = (auth_db.DB_PATH, ege_db.DB_PATH, courses_db.COURSES_DB_PATH, course_assets.ASSET_DB_PATH,
             course_assets.ASSET_ROOT, main.FEEDBACK_FILE)
    if not all(Path(p).resolve().is_relative_to(tmp) for p in paths):
        raise RuntimeError("Mutable store outside the disposable fixture")
    if Path(main.__file__).resolve().parent != backend:
        raise RuntimeError("Not the disposable backend")
    js = tmp / "entry.js"
    digest = hashlib.sha256(js.read_bytes()).digest()

    async def static_js():
        return FileResponse(js, media_type="application/javascript")
    main.app.add_api_route(entry, static_js, methods=["GET"], include_in_schema=False)
    # Exclude setup/KDF time. This is post-login learner traffic, not a login benchmark.
    users = []
    for n in range(1 + sum(COHORTS)):
        name = f"synthetic_{n}"
        user = auth_db.create_user(name, f"{name}@example.invalid", secrets.token_urlsafe(24))
        users.append((user["id"], auth_db.create_session(user["id"], "synthetic-smoke"), name))
    course = {"id":"smoke_sample", "title":"Sample course", "description":"Synthetic example for an isolated catalog",
              "category":"Programming", "accent":"#123456", "keywords":["practice"],
              "objectives":["Read an example"], "prerequisites":[], "estimatedMinutes":10, "audience":"Learners",
              "modules":[{"id":"module1","title":"Introduction","goal":"Read the introduction",
                          "steps":[{"id":"step1","type":"theory","title":"A small example","body":"Read and review the sample."}]}]}
    uid = users[0][0]
    saved = courses_db.upsert_course(course, author_user_id=uid, expected_revision=0, author="Fixture")
    courses_db.publish_course(course["id"], uid, saved["revision"])

    with contextlib.closing(socket.socket(socket.AF_INET, socket.SOCK_STREAM)) as sock:
        # Keep the socket reserved from bind until the test server shuts down.
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        cfg = uvicorn.Config(main.app, loop="asyncio", http="h11", host="127.0.0.1", port=port,
                             workers=1, access_log=False, log_level="error", proxy_headers=True, forwarded_allow_ips="127.0.0.1",
                             ws="none", timeout_graceful_shutdown=3)
        server = uvicorn.Server(cfg)
        thread = threading.Thread(target=server.run, kwargs={"sockets":[sock]}, daemon=True)
        thread.start()
        try:
            end = time.monotonic() + 8
            while not server.started and thread.is_alive() and time.monotonic() < end:
                time.sleep(.025)
            if not server.started:
                raise RuntimeError("Synthetic loopback server did not start")
            warm = run_scenario(1, 1, port, digest, entry, users[:1])
            if warm["errors"] or warm["requests"] != warm["expected"]:
                raise RuntimeError(f"Fixture warmup failed: {warm['errors']}")
            gate = threading.Barrier(3)
            with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
                forms = [pool.submit(validate_edits, port, user, gate) for user in users[:3]]
                validation = [pair for job in forms for pair in job.result(timeout=12)]
            offset = 1
            cases = []
            for n in COHORTS:
                cases.append(run_scenario(n, rounds, port, digest, entry, users[offset:offset+n]))
                offset += n
        finally:
            server.should_exit = True
            thread.join(6)
    return {"schema":1, "app_mode":os.environ["SPRIQ_ENV"],
            "form_checks":{"total":len(validation),"failed":[name for name, ok in validation if not ok]},
            "transport":"local IPv4, HTTP/1.1 keep-alive, single Uvicorn/asyncio/h11 worker, no TLS",
            "dataset":"22 synthetic accounts, one published course, fresh SQLite, staged built entry JS",
            "entry_js_bytes":js.stat().st_size, "python":platform.python_version(), "os":platform.system(),
            "percentiles":"nearest rank, all completed requests including errors; warm-up excluded",
            "cohorts":cases}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=("production", "development"), default="production",
                        help="Production defaults with a simulated trusted proxy hop (default); or local development")
    parser.add_argument("--rounds", type=int, choices=range(1, MAX_ROUNDS + 1), default=2)
    args = parser.parse_args()
    # Internal worker may only run inside a temp directory set up by this script.
    if os.environ.get("_SPRIQ_SMOKE_CHILD") == "1":
        tmp = Path.cwd().resolve()
        if Path(__file__).resolve() != tmp / "runner.py" or tmp.parent != Path(tempfile.gettempdir()).resolve():
            raise SystemExit("Invalid smoke fixture")
        entry = (tmp / "entry-path.txt").read_text(encoding="utf-8")
        report = worker(tmp, entry, args.rounds)
        print(json.dumps(report, indent=2))
        return int(bool(report["form_checks"]["failed"]) or any(x["errors"] or x["requests"] != x["expected"] for x in report["cohorts"]))
    with tempfile.TemporaryDirectory(prefix="spriq-load-") as directory:
        tmp = Path(directory).resolve()
        entry = stage(ROOT, tmp)
        (tmp / "entry-path.txt").write_text(entry, encoding="utf-8")
        shutil.copyfile(__file__, tmp / "runner.py")
        # No inherited SPRIQ settings, home secrets, proxy configuration or Python import path.
        keep = {"PATH", "SYSTEMROOT", "WINDIR", "TMP", "TEMP", "TMPDIR", "LANG", "LC_ALL"}
        env = {k:v for k,v in os.environ.items() if k.upper() in keep}
        env.update({"_SPRIQ_SMOKE_CHILD":"1", "SPRIQ_ENV": args.mode, "SPRIQ_DATA_DIR": str(tmp / "data"),
                    "SPRIQ_PUBLIC_ORIGIN": "https://learn.example.invalid",
                    "SPRIQ_COURSE_ASSET_ROOT": str(tmp / "data" / "assets")})
        try:
            proc = subprocess.run([sys.executable, "-I", "-B", str(tmp / "runner.py"), "--rounds", str(args.rounds), "--mode", args.mode],
                                  cwd=tmp, env=env, timeout=HARD_TIMEOUT, check=False)
        except subprocess.TimeoutExpired:
            print("Local smoke stopped at its 90-second cap", file=sys.stderr)
            return 2
        return proc.returncode


if __name__ == "__main__":
    sys.exit(main())
