"""Common API transport guard. Limit request streams before parsing and require
trusted browser origins for state-changing requests. No body logging."""
from __future__ import annotations

from threading import BoundedSemaphore
import deployment_security
from deployment_security import origin_tuple
from fastapi import HTTPException, Request
from starlette.responses import JSONResponse

NO_STORE = {"Cache-Control":"no-store", "X-Content-Type-Options":"nosniff"}
LOCAL_DEV_ORIGINS = {
    "http://localhost:5173","http://127.0.0.1:5173",
    "http://localhost:4173","http://127.0.0.1:4173",
}

def _request_target(request: Request):
    # The ASGI server may apply trusted proxy settings to scheme/client.
    # Host is the authority presented by the proxy. Never parse X-Forwarded-*
    # ourselves or compare Origin to an arbitrary caller-supplied Host in prod.
    hosts = request.headers.getlist("host")
    if len(hosts) != 1:
        return None
    return origin_tuple(f"{request.scope.get('scheme', '')}://{hosts[0]}")


def browser_origin_allowed(request: Request) -> bool:
    fetch_sites=request.headers.getlist("sec-fetch-site")
    if len(fetch_sites)>1:
        return False
    fetch_site=fetch_sites[0].lower() if fetch_sites else ""
    origins=request.headers.getlist("origin")
    if fetch_site=="cross-site" or len(origins)>1:
        return False
    target=_request_target(request)
    configured=deployment_security.CONFIG
    if configured.production and target!=configured.public_origin:
        return False
    if not origins:
        if configured.production and request.method.upper() not in {"GET","HEAD","OPTIONS"}:
            # Do not let an absent Origin weaken write protection. Modern
            # same-origin clients have Origin or this browser-controlled signal.
            return fetch_site=="same-origin"
        return fetch_site!="same-site"
    source=origin_tuple(origins[0])
    if not source or not target:
        return False
    return source==target or (not configured.production and origins[0].lower() in LOCAL_DEV_ORIGINS and target[0]=="http" and target[1] in {"localhost","127.0.0.1","::1"})

# Transport caps intentionally allow multipart framing and worst-case JSON escaping
# above endpoint payload limits; individual routes retain their stricter caps.
# Multipart parsers may spool to memory/disk before the handler gets to validate
# an upload. Limit concurrent bodies across these features, not just per endpoint.
BULK_UPLOAD_PATHS = frozenset({"/api/defense/upload", "/api/notes/from-media", "/api/course-assets"})
_bulk_upload_slots = BoundedSemaphore(2)

DEFAULT_CAP = 1_100_000
BIG_UPLOAD_CAP = 28*1024*1024
CAPS = {
    "/api/auth/register": 8192, "/api/auth/login":8192, "/api/auth/profile": 4096,
    "/api/user/progress": 4_000_000, "/api/user/study": 5_008_192,
    "/api/defense/upload": 11*1024*1024,
    "/api/notes/from-media": BIG_UPLOAD_CAP, "/api/course-assets": BIG_UPLOAD_CAP,
    "/api/code/run": 2_200_000, "/api/project/compile": 2_200_000,
    "/api/code/check": 2_200_000, "/api/code/hint": 2_200_000,
    "/api/speech/transcribe":1_000_000, "/api/speech/synthesize":8192,
    "/api/conversation/turn":24_576, "/api/learning/tutor":24_576,
    "/api/interview/analyze": 350_000,
}
class APIRequestGuard:
    def __init__(self, app):
        self.app=app
    async def __call__(self,scope,receive,send):
        if scope["type"]!="http":
            return await self.app(scope,receive,send)
        method=scope["method"].upper()
        path=scope["path"]
        config=deployment_security.CONFIG
        # The private container probes one constant liveness response without
        # forwarding TLS. No query/subpath/method can reach an API via this exception.
        is_probe=path=="/healthz" and method in {"GET","HEAD"} and not scope.get("query_string")
        if config.production and not is_probe and _request_target(Request(scope))!=config.public_origin:
            return await JSONResponse({"detail":{"code":"invalid_target","message":"Use the configured HTTPS site."}},status_code=400,headers=NO_STORE)(scope,receive,send)
        if not path.startswith("/api/"):
            return await self.app(scope,receive,send)
        if method not in {"GET","HEAD","OPTIONS"}:
            request=Request(scope)
            if not browser_origin_allowed(request):
                return await JSONResponse({"detail":{"code":"cross_origin","message":"Запрос из другого сайта запрещён."}},status_code=403,headers=NO_STORE)(scope,receive,send)
            cap=CAPS.get(path,DEFAULT_CAP)
            lengths=request.headers.getlist("content-length")
            if len(lengths)>1 or (lengths and (not lengths[0].isascii() or not lengths[0].isdigit())):
                return await JSONResponse({"detail":"Некорректная длина запроса."},status_code=400,headers=NO_STORE)(scope,receive,send)
            if lengths and (len(lengths[0])>10 or int(lengths[0])>cap):
                return await JSONResponse({"detail":"Превышен допустимый размер запроса."},status_code=413,headers=NO_STORE)(scope,receive,send)
            seen=0
            async def bounded_receive():
                nonlocal seen
                event=await receive()
                if event["type"]=="http.request":
                    seen+=len(event.get("body", b""))
                    if seen>cap:
                        raise HTTPException(413,detail="Превышен допустимый размер запроса.",headers=NO_STORE)
                return event
            if method=="POST" and path in BULK_UPLOAD_PATHS:
                if not _bulk_upload_slots.acquire(blocking=False):
                    return await JSONResponse(
                        {"detail":{"code":"upload_busy","message":"Сервис загрузки занят. Повторите через несколько секунд."}},
                        status_code=503,headers={**NO_STORE,"Retry-After":"3"},
                    )(scope,receive,send)
                try:
                    return await self.app(scope,bounded_receive,send)
                finally:
                    _bulk_upload_slots.release()
            return await self.app(scope,bounded_receive,send)
        return await self.app(scope,receive,send)
