"""Private per-document learning sync, with transactional compare-and-swap and deletion markers."""
import json
import math
import re
from urllib.parse import unquote
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
from auth import require_current_user
from auth_db import get_conn
from speech_routes import check_origin

router = APIRouter(prefix="/api/user/study")
MAX_DOC = 2_500_000
MAX_USER = 40_000_000
MAX_KEYS = 16000
KINDS = {"attempt", "plan", "skill", "practice-event", "review", "speaking-practice", "digital-progress", "notes", "flashcards", "language"}
MAPS = ("spriq_code_srs_v2:", "spriq_saved_project_files_v2:", "spriq_custom_pet_projects_v2:", "spriq_selected_pet_project_v2:", "spriq_project_route_v1:", "spriq_lang_addons_v2:")
DRAFTS = ("spriq_code_draft_v2:", "spriq_code_mode_v2:")

def user_id(req, expected):
    check_origin(req)
    uid = require_current_user(req)["id"]
    if uid != expected:
        raise HTTPException(409, "Аккаунт изменился.")
    return uid

def kind_of(key, uid):
    scope = f"account:{uid}"
    try:
        for prefix in ("spriq_private_v1:", "spriq_exam_v3:", "spriq_language_writing_draft_v1:"):
            if not key.startswith(prefix):
                continue
            parts = json.loads(key[len(prefix):])
            if not isinstance(parts, list) or len(parts) != 3 or not all(isinstance(x,str) and 0<len(x)<=240 and all(ord(c)>=32 for c in x) for x in parts) or parts[0]!=scope:
                break
            if json.dumps(parts, ensure_ascii=False, separators=(",",":"))!=key[len(prefix):]:
                break
            if prefix=="spriq_private_v1:" and parts[1] in KINDS: return parts[1]
            if prefix=="spriq_exam_v3:" and parts[1] in ("oge","ege") and re.fullmatch(r"(?:mock|practice):[a-z0-9_]+|topics",parts[2]): return "exam"
            if prefix=="spriq_language_writing_draft_v1:": return "text"
        for prefix in MAPS:
            if key.startswith(prefix) and unquote(key[len(prefix):])==scope: return "map"
        for prefix in DRAFTS:
            if key.startswith(prefix) and key[len(prefix):].startswith(scope.replace(":","%3A")+":") and len(key)<640:
                return "mode" if prefix==DRAFTS[1] else "map"
    except (ValueError,TypeError):
        pass
    raise HTTPException(422, "Неизвестный документ или другая область хранения.")

def _reject_constant(_):
    raise ValueError('non-finite JSON constant')

def _finite_json_float(raw):
    value=float(raw)
    if not math.isfinite(value):raise ValueError('non-finite JSON number')
    return value

def packed(row):
    return {"key":row["key"],"revision":row["revision"],"value":row["value"]}

@router.get("")
def pull(request: Request, response: Response, userId:int, after:int=0):
    uid=user_id(request,userId)
    if after<0: raise HTTPException(422,"Некорректная ревизия.")
    response.headers["Cache-Control"]="private, no-store"
    with get_conn() as db:
        records=[]; size=0
        # Stream from SQLite, do not allocate a whole page of maximum-sized documents.
        for row in db.execute("SELECT key,value,revision FROM study_documents WHERE user_id=? AND revision>? ORDER BY revision LIMIT 65",(uid,after)):
            if len(records)>=64 or size>=1_000_000: return {"userId":uid,"rows":records,"more":True}
            records.append(packed(row)); size+=len(row["value"] or "")
    return {"userId":uid,"rows":records,"more":False}

class Write(BaseModel):
    userId:int=Field(gt=0)
    key:str=Field(min_length=8,max_length=800)
    expected:int=Field(ge=0)
    value:str|None=Field(max_length=MAX_DOC)

@router.put("")
async def put(request: Request):
    # Reject oversized streams before JSON decoding or validation.
    check_origin(request)
    require_current_user(request)
    body=bytearray()
    async for chunk in request.stream():
        if len(body)+len(chunk)>MAX_DOC*2+8192: raise HTTPException(413,"Документ слишком велик.")
        body.extend(chunk)
    try: data=Write.model_validate_json(body)
    except ValueError: raise HTTPException(422,"Некорректный формат записи.") from None
    uid=user_id(request,data.userId); kind=kind_of(data.key,uid); value=data.value
    try: data.key.encode("utf-8")
    except UnicodeError: raise HTTPException(422,"Некорректный ключ.") from None
    if value is not None:
        try: n=len(value.encode("utf-8"))
        except UnicodeError: raise HTTPException(422,"Некорректная строка.") from None
        if n>MAX_DOC: raise HTTPException(413,"Документ слишком велик.")
        if kind=="text" and len(value)>20000: raise HTTPException(413,"Черновик слишком велик.")
        if kind=="mode" and value not in ("build","debug","refactor","blank"): raise HTTPException(422,"Неизвестный режим.")
        if kind not in ("mode","text"):
            try:
                parsed=json.loads(value,parse_constant=_reject_constant,parse_float=_finite_json_float)
                if not isinstance(parsed,(dict,list)):raise ValueError()
                if kind=="notes":
                    if not isinstance(parsed,list) or not all(isinstance(n,dict) and all(isinstance(n.get(k),str) for k in ("id","title","subject","content","updatedAt")) and isinstance(n.get("tags"),list) and all(isinstance(t,str) for t in n["tags"]) for n in parsed):raise ValueError()
                if kind=="flashcards":
                    if not isinstance(parsed,list) or not all(isinstance(n,dict) and all(isinstance(n.get(k),str) for k in ("id","front","back","subject")) and type(n.get("dueAt")) in (int,float) for n in parsed):raise ValueError()
            except (ValueError,RecursionError): raise HTTPException(422,"Ожидался JSON-документ.") from None
    else: n=0
    from starlette.concurrency import run_in_threadpool
    return await run_in_threadpool(write_document,uid,data.key,data.expected,value,n,kind)

def write_document(uid,key,expected,value,size,kind):
    with get_conn() as db:
        db.execute("BEGIN IMMEDIATE")
        row=db.execute("SELECT key,value,revision,bytes FROM study_documents WHERE user_id=? AND key=?",(uid,key)).fetchone()
        current=row["revision"] if row else 0
        if row and row["value"]==value: return {"userId":uid,"revision":current}
        if current!=expected or (row and kind in ("attempt","practice-event") and value is not None):
            raise HTTPException(409,{"code":"document_conflict","row":packed(row) if row else None})
        latest,count,used=db.execute("SELECT COALESCE(MAX(revision),0), COUNT(*), COALESCE(SUM(bytes),0) FROM study_documents WHERE user_id=?",(uid,)).fetchone()
        if (not row and count>=MAX_KEYS) or used-(row["bytes"] if row else 0)+size>MAX_USER:
            raise HTTPException(413,"Хранилище материалов заполнено. Экспортируйте копию.")
        rev=latest+1
        db.execute("""INSERT INTO study_documents(user_id,key,value,bytes,revision) VALUES(?,?,?,?,?)
              ON CONFLICT(user_id,key) DO UPDATE SET value=excluded.value, bytes=excluded.bytes, revision=excluded.revision""",(uid,key,value,size,rev))
        return {"userId":uid,"revision":rev}

@router.delete("")
def clear(request:Request,userId:int,expected:int):
    uid=user_id(request,userId)
    with get_conn() as db:
        db.execute("BEGIN IMMEDIATE")
        latest=db.execute("SELECT COALESCE(MAX(revision),0) FROM study_documents WHERE user_id=?",(uid,)).fetchone()[0]
        if latest!=expected: raise HTTPException(409,"Новые изменения. Обновите копию перед удалением.")
        rows=db.execute("SELECT key FROM study_documents WHERE user_id=? AND value IS NOT NULL",(uid,)).fetchall()
        db.executemany("UPDATE study_documents SET value=NULL,bytes=0,revision=? WHERE user_id=? AND key=?",((latest+i,uid,row[0]) for i,row in enumerate(rows,1)))
        return {"userId":uid,"deleted":len(rows),"revision":latest+len(rows)}
