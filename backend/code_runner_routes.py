"""Bounded native code/project endpoints. Keep legacy project response keys, but
never represent AST/structure or an unavailable runner as successful execution.
"""
from __future__ import annotations

import ast
import json
import re
import threading
import time
from collections import OrderedDict, deque
from typing import Any
from urllib.parse import urlsplit

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool

from auth import require_current_user
from code_runner import (
    MAX_BODY_BYTES, MAX_FILE_BYTES, MAX_STDIN_BYTES, NATIVE_LANGUAGES, PROJECT_LANGUAGES,
    RunnerBusy, RunnerTooLarge, RunnerValidationError, execute_plan,
    get_capabilities, plan_run, safe_project_path, single_file, unavailable_result,
    validate_action, validate_files,
)

router=APIRouter(tags=["code-runner"])
NO_STORE={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}
_LOCAL_ORIGINS={"http://localhost:5173","http://127.0.0.1:5173","http://localhost:4173","http://127.0.0.1:4173"}
_rate_lock=threading.Lock()
_rate_events: OrderedDict[tuple[str,str],deque[float]]=OrderedDict()


def _error(status: int, code: str, message: str, **headers: str) -> HTTPException:
    return HTTPException(status,detail={"code":code,"message":message},headers={**NO_STORE,**headers})


def _check_origin(request: Request) -> None:
    if request.headers.get("sec-fetch-site","").lower()=="cross-site":
        raise _error(403,"cross_origin","Cross-site code submissions are not permitted")
    origin=request.headers.get("origin")
    if not origin or origin.lower() in _LOCAL_ORIGINS: return
    try: parts=urlsplit(origin)
    except ValueError: raise _error(403,"cross_origin","Invalid origin")
    if not (parts.scheme in {"http","https"} and parts.netloc.lower()==request.url.netloc.lower() and not parts.path and not parts.query and not parts.fragment and parts.username is None and parts.password is None):
        raise _error(403,"cross_origin","Cross-site code submissions are not permitted")


def _rate_limit(request: Request,bucket:str,maximum:int=12) -> None:
    key=(bucket,request.client.host if request.client else "unknown");now=time.monotonic()
    with _rate_lock:
        queue=_rate_events.get(key)
        if queue is None:
            if len(_rate_events)>=1024: _rate_events.popitem(last=False)
            queue=deque();_rate_events[key]=queue
        else: _rate_events.move_to_end(key)
        while queue and now-queue[0]>=60: queue.popleft()
        if len(queue)>=maximum: raise _error(429,"rate_limit","Too many code requests",**{"Retry-After":"30"})
        queue.append(now)


def _unique_pairs(pairs):
    result={}
    for key,value in pairs:
        if key in result: raise ValueError("Duplicate JSON key")
        result[key]=value
    return result


def _reject_constant(value):
    raise ValueError("Nonfinite JSON number")


async def _json_body(request: Request,allowed:set[str],required:set[str]) -> dict[str,Any]:
    if request.headers.get("content-type","").split(";",1)[0].strip().lower()!="application/json":
        raise _error(415,"media_type","Expected application/json")
    if request.headers.get("content-encoding","identity").lower()!="identity":
        raise _error(415,"content_encoding","Compressed requests are not supported")
    length=request.headers.get("content-length")
    if length is not None:
        if not length.isascii() or not length.isdigit(): raise _error(400,"invalid_length","Invalid Content-Length")
        if len(length)>10 or int(length)>MAX_BODY_BYTES: raise _error(413,"body_too_large","Code request exceeds size limit")
    raw=bytearray()
    async for chunk in request.stream():
        if len(raw)+len(chunk)>MAX_BODY_BYTES: raise _error(413,"body_too_large","Code request exceeds size limit")
        raw.extend(chunk)
    try:
        body=json.loads(raw.decode("utf-8"),object_pairs_hook=_unique_pairs,parse_constant=_reject_constant)
    except (ValueError,UnicodeError,RecursionError): raise _error(422,"invalid_json","Invalid UTF-8 JSON request")
    if not isinstance(body,dict) or not required.issubset(body) or not set(body).issubset(allowed):
        raise _error(422,"invalid_fields","Unexpected or missing code request fields")
    return body


def _validation_error(exc: Exception) -> HTTPException:
    return _error(413 if isinstance(exc,RunnerTooLarge) else 422,"size_limit" if isinstance(exc,RunnerTooLarge) else "invalid_code_request",str(exc))


def _symbols(files) -> list[str]:
    result=[]
    for f in files:
        for match in re.finditer(r"\b(?:def|class|func|fn|struct|interface|type|record)\s+([A-Za-z_][A-Za-z0-9_]{0,80})",f.code):
            value=match.group(1)
            if value not in result: result.append(value)
            if len(result)>=24:return result
    return result


def _browser_project(lang:str, files, action:str) -> dict[str,Any]:
    result=unavailable_result(action,"browser_runner_required","Use the browser sandbox for actual execution. Server host execution is disabled.")
    if lang=="python":
        started=time.monotonic();correct=[];errors=[]
        for f in files:
            if not f.path.lower().endswith(".py"): continue
            try:
                ast.parse(f.code,filename=f.path)
                correct.append(f"[AST only] {f.path}")
            except (SyntaxError,ValueError,RecursionError) as exc:
                # Avoid embedding arbitrary source lines or host paths.
                errors.append(f"[SyntaxError] {f.path}:{getattr(exc,'lineno',0) or 0}: {getattr(exc,'msg','Invalid Python syntax')}")
        result.update(engine="python-ast",reason="syntax_error" if errors else "syntax_only",durationMs=round((time.monotonic()-started)*1000),stdout="\n".join(correct),stderr="\n".join(errors)[:8192] if errors else result["stderr"])
        return {**result,"status":"error" if errors else "warn","symbols":_symbols(files)}
    result.update(engine="structure-only",stdout=f"Validated {len(files)} portable file paths and source sizes; no compiler or interpreter was run.")
    return {**result,"status":"warn","symbols":_symbols(files)}


@router.get("/api/code/capabilities")
async def code_capabilities(request: Request):
    _rate_limit(request,"native_status",45)
    return JSONResponse(await run_in_threadpool(get_capabilities),headers=NO_STORE)


@router.post("/api/code/run")
async def code_run(request: Request):
    _check_origin(request);_rate_limit(request,"native_run")
    body=await _json_body(request,{"lang","code","stdin","action"},{"lang","code"})
    try:
        files=single_file(body["lang"],body["code"])
        plan=plan_run(body["lang"],files,body.get("action","run"),body.get("stdin",""))
        result=await run_in_threadpool(execute_plan,plan)
    except RunnerValidationError as exc: raise _validation_error(exc) from exc
    except RunnerBusy as exc: raise _error(503,"runner_busy","Isolated runner is busy",**{"Retry-After":"3"}) from exc
    return JSONResponse(result,headers=NO_STORE)


@router.post("/api/project/compile")
async def project_compile(request: Request):
    _check_origin(request);await run_in_threadpool(require_current_user,request);_rate_limit(request,"project_compile",15)
    body=await _json_body(request,{"lang","files","action","entryPath","entryClass","stdin"},{"lang","files"})
    try:
        lang=body["lang"]
        if type(lang) is not str or lang not in PROJECT_LANGUAGES: raise RunnerValidationError("Unsupported project language")
        files=validate_files(body["files"]);action=validate_action(body.get("action","compile"));stdin=body.get("stdin","")
        if type(stdin) is not str: raise RunnerValidationError("stdin must be a string")
        try: stdin_size=len(stdin.encode("utf-8"))
        except UnicodeEncodeError: raise RunnerValidationError("stdin must be valid Unicode")
        if stdin_size>MAX_STDIN_BYTES: raise RunnerTooLarge("stdin exceeds byte limit")
        entry_path=body.get("entryPath")
        if entry_path is not None:
            entry_path=safe_project_path(entry_path)
            if entry_path not in {f.path for f in files}: raise RunnerValidationError("Entry file must be submitted")
        if lang not in NATIVE_LANGUAGES:
            if body.get("entryClass") is not None: raise RunnerValidationError("Java entry class is only supported for the Java runner")
            result=await run_in_threadpool(_browser_project,lang,files,action)
        else:
            plan=plan_run(lang,files,action,stdin,entry_path,body.get("entryClass"))
            result=await run_in_threadpool(execute_plan,plan)
            result={**result,"status":"ok" if result["verified"] else "error" if result["available"] else "warn","symbols":_symbols(files)}
    except RunnerValidationError as exc: raise _validation_error(exc) from exc
    except RunnerBusy as exc: raise _error(503,"runner_busy","Isolated runner is busy",**{"Retry-After":"3"}) from exc
    return JSONResponse(result,headers=NO_STORE)


@router.post("/api/code/check")
async def legacy_code_check(request: Request):
    """Legacy reference comparison is informational, never verified mastery."""
    _check_origin(request);_rate_limit(request,"reference_review",30)
    body=await _json_body(request,{"lang","userCode","solutionCode","expectedSummary"},{"lang","userCode","solutionCode"})
    try:
        lang=body["lang"]
        if type(lang) is not str or lang not in PROJECT_LANGUAGES: raise RunnerValidationError("Unsupported language")
        for field,limit in (("userCode",MAX_FILE_BYTES),("solutionCode",MAX_FILE_BYTES),("expectedSummary",8192)):
            value=body.get(field,"")
            if type(value) is not str: raise RunnerValidationError(f"{field} must be a string")
            try: size=len(value.encode("utf-8"))
            except UnicodeEncodeError: raise RunnerValidationError(f"{field} must be valid Unicode")
            if size>limit: raise RunnerTooLarge(f"{field} exceeds byte limit")
        match=bool(body["userCode"].strip()) and body["userCode"].strip()==body["solutionCode"].strip()
    except RunnerValidationError as exc: raise _validation_error(exc) from exc
    return JSONResponse({"passed":False,"verified":False,"manualReviewAvailable":True,"matchesReference":match,"engine":"manual-review",
                         "feedback":"\u0421\u0440\u0430\u0432\u043d\u0435\u043d\u0438\u0435 \u0442\u0435\u043a\u0441\u0442\u0430 \u043d\u0435 \u0437\u0430\u043c\u0435\u043d\u044f\u0435\u0442 \u0437\u0430\u043f\u0443\u0441\u043a \u0438 \u0442\u0435\u0441\u0442\u044b. \u041a\u043e\u0434 \u043d\u0435 \u0432\u044b\u043f\u043e\u043b\u043d\u044f\u043b\u0441\u044f; \u0441\u0430\u043c\u043e\u043f\u0440\u043e\u0432\u0435\u0440\u043a\u0430 \u043d\u0435 \u043e\u0437\u043d\u0430\u0447\u0430\u0435\u0442 \u0430\u0432\u0442\u043e\u043c\u0430\u0442\u0438\u0447\u0435\u0441\u043a\u043e\u0433\u043e \u0437\u0430\u0447\u0451\u0442\u0430."},headers=NO_STORE)
