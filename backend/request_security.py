"""Common API transport guard. Limit request streams before parsing and require
trusted browser origins for state-changing requests. No body logging."""
from __future__ import annotations

from urllib.parse import urlsplit
from fastapi import HTTPException, Request
from starlette.responses import JSONResponse

NO_STORE = {"Cache-Control":"no-store", "X-Content-Type-Options":"nosniff"}
LOCAL_DEV_ORIGINS = {
    "http://localhost:5173","http://127.0.0.1:5173",
    "http://localhost:4173","http://127.0.0.1:4173",
}

def origin_tuple(value: str) -> tuple[str,str,int] | None:
    if not value or value != value.strip() or any(ord(c)<33 or ord(c)==127 for c in value):
        return None
    try:
        parts=urlsplit(value)
        if (parts.scheme not in {"http","https"} or not parts.hostname or parts.path or parts.query or
                parts.fragment or parts.username is not None or parts.password is not None):
            return None
        port=parts.port
        if port is not None and port<1:
            return None
        return parts.scheme,parts.hostname.lower(),port or (443 if parts.scheme=="https" else 80)
    except (ValueError,UnicodeError):
        return None

def browser_origin_allowed(request: Request) -> bool:
    fetch_site=request.headers.get("sec-fetch-site","").lower()
    origins=request.headers.getlist("origin")
    if fetch_site=="cross-site" or len(origins)>1:
        return False
    if not origins:
        return fetch_site!="same-site"
    source=origin_tuple(origins[0]); target=origin_tuple(f"{request.url.scheme}://{request.url.netloc}")
    if not source or not target:
        return False
    return source==target or (origins[0].lower() in LOCAL_DEV_ORIGINS and target[0]=="http" and target[1] in {"localhost","127.0.0.1","::1"})

# Transport caps intentionally allow multipart framing and worst-case JSON escaping
# above endpoint payload limits; individual routes retain their stricter caps.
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
        if scope["type"]!="http" or not scope["path"].startswith("/api/"):
            return await self.app(scope,receive,send)
        method=scope["method"].upper()
        path=scope["path"]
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
            return await self.app(scope,bounded_receive,send)
        return await self.app(scope,receive,send)
