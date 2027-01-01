"""Private learning feedback: snapshot-scoped invitations and opt-in course aggregates."""
from __future__ import annotations

import hashlib
import json
import secrets
from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from auth import check_rate_limit, require_current_user
from courses_db import get_courses_conn
from speech_routes import check_origin

MIN_SAMPLE = 5

def actor(request: Request) -> int:
    if request.method not in {"GET", "HEAD"}:
        check_origin(request)
        check_rate_limit(request, "learning-feedback", limit=400, window_seconds=300)
    uid = require_current_user(request)["id"]
    expected = request.query_params.get("account")
    if expected is not None and expected != str(uid):
        raise HTTPException(409, "Аккаунт изменился в другой вкладке. Обновите страницу.")
    return uid

User = Annotated[int, Depends(actor)]
class BoundedFeedbackRoute(APIRoute):
    """Bound even chunked JSON before framework parsing and validation."""
    def get_route_handler(self):
        downstream = super().get_route_handler()
        async def handler(request: Request):
            if request.method in {"POST", "PUT"}:
                cap = 160 * 1024
                body = bytearray()
                async for chunk in request.stream():
                    if len(body) + len(chunk) > cap:
                        raise HTTPException(413, "Слишком большой объём. Сократите текст работы.")
                    body.extend(chunk)
                async def receive():
                    return {"type":"http.request","body":bytes(body),"more_body":False}
                request = Request(request.scope, receive)
            response = await downstream(request)
            response.headers["Cache-Control"] = "private, no-store"
            return response
        return handler

router = APIRouter(prefix="/api/learning-feedback", tags=["learning-feedback"], route_class=BoundedFeedbackRoute)
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=180)]
Answer = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=16_000)]
Criterion = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=400)]
Token = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{43}$")]

class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")
class Work(Strict):
    title: Title
    workKey: Annotated[str, StringConstraints(min_length=1, max_length=260)]
    prompt: str = Field("", max_length=6000)
    answer: Answer
    rubric: list[Criterion] = Field(min_length=1, max_length=16)
class Revised(Strict):
    expectedRevision: int = Field(ge=1)
    answer: Answer
class Invitation(Strict):
    token: Token
class Feedback(Strict):
    revision: int = Field(ge=1)
    notes: list[Annotated[str, StringConstraints(strip_whitespace=True, max_length=800)]] = Field(min_length=1, max_length=16)
    comment: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=3000)]
class Consent(Strict):
    enabled: bool
class Signal(Strict):
    revision: int = Field(ge=1)
    stepId: Annotated[str, StringConstraints(min_length=1, max_length=100)]
    kind: Literal["reached", "miss", "pass", "help", "attempt"]
class GroupName(Strict):
    title: Title
class Assignment(Strict):
    title: Title
    instructions: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)]
    due: date
    courseId: str | None = Field(None, min_length=1, max_length=80)
class Joined(Invitation):
    alias: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=48)]
class Progress(Strict):
    done: bool

def now() -> str:
    return datetime.now(timezone.utc).isoformat()
def expiry() -> str:
    return (datetime.now(timezone.utc) + timedelta(days=14)).isoformat()
def digest(token: str) -> str:
    return hashlib.sha256(token.encode("ascii")).hexdigest()
def missing():
    raise HTTPException(404, "Материал недоступен или приглашение больше не действует.")
def conflict():
    raise HTTPException(409, "Версия изменилась. Обновите страницу.")
def as_json(obj) -> str:
    return json.dumps(obj, ensure_ascii=False)
def limit(n: int, maximum: int):
    if n >= maximum:
        raise HTTPException(409, "Достигнут лимит. Сначала удалите ненужные материалы.")

def init_learning_feedback():
    with get_courses_conn() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS lf_consent (
          course TEXT NOT NULL REFERENCES custom_courses(id) ON DELETE CASCADE, learner INTEGER NOT NULL,
          PRIMARY KEY(course, learner));
        CREATE TABLE IF NOT EXISTS lf_signals (
          course TEXT NOT NULL, learner INTEGER NOT NULL, version INTEGER NOT NULL, step TEXT NOT NULL,
          title TEXT NOT NULL, attempted INTEGER DEFAULT 0, helped INTEGER DEFAULT 0, independent INTEGER DEFAULT 0,
          PRIMARY KEY(course, learner, version, step),
          FOREIGN KEY(course,learner) REFERENCES lf_consent(course,learner) ON DELETE CASCADE);
        CREATE TABLE IF NOT EXISTS lf_reviews (
          id TEXT PRIMARY KEY, owner INTEGER NOT NULL, work_key TEXT NOT NULL, title TEXT NOT NULL,
          prompt TEXT NOT NULL, rubric TEXT NOT NULL, revision INTEGER NOT NULL, created TEXT NOT NULL,
          token_hash TEXT UNIQUE, until TEXT NOT NULL, reviewer INTEGER);
        CREATE INDEX IF NOT EXISTS lf_review_owners ON lf_reviews(owner);
        CREATE TABLE IF NOT EXISTS lf_versions (
          work TEXT NOT NULL REFERENCES lf_reviews(id) ON DELETE CASCADE, version INTEGER NOT NULL,
          answer TEXT NOT NULL, created TEXT NOT NULL, comment TEXT, notes TEXT, checked TEXT,
          PRIMARY KEY(work,version));
        CREATE TABLE IF NOT EXISTS lf_groups (
          id TEXT PRIMARY KEY, owner INTEGER NOT NULL, title TEXT NOT NULL, token_hash TEXT UNIQUE, until TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS lf_members (
          id TEXT UNIQUE NOT NULL, grp TEXT NOT NULL REFERENCES lf_groups(id) ON DELETE CASCADE,
          learner INTEGER NOT NULL, alias TEXT NOT NULL, PRIMARY KEY(grp,learner));
        CREATE TABLE IF NOT EXISTS lf_assignments (
          id TEXT PRIMARY KEY, grp TEXT NOT NULL REFERENCES lf_groups(id) ON DELETE CASCADE, title TEXT NOT NULL,
          instructions TEXT NOT NULL, due TEXT NOT NULL, course_id TEXT);
        CREATE TABLE IF NOT EXISTS lf_marks (
          task TEXT NOT NULL REFERENCES lf_assignments(id) ON DELETE CASCADE,
          member TEXT NOT NULL REFERENCES lf_members(id) ON DELETE CASCADE, PRIMARY KEY(task,member));
        """)

def course_public(db, cid, uid):
    c = db.execute("SELECT * FROM custom_courses WHERE id=? AND published_visibility='public' AND published_snapshot_json IS NOT NULL", (cid,)).fetchone()
    if not c or c["author_user_id"] == uid:
        missing()
    return c

@router.get("/consents")
def list_consents(user: User):
    with get_courses_conn() as db:
        rows=db.execute("""SELECT c.id,c.published_visibility,c.published_snapshot_json FROM custom_courses c
                        JOIN lf_consent s ON s.course=c.id WHERE s.learner=? ORDER BY c.id""",(user,))
        return {"courses":[{"id":r["id"],"title":(json.loads(r["published_snapshot_json"])["title"]
            if r["published_visibility"]=="public" and r["published_snapshot_json"] else "Программа снята с публикации")} for r in rows]}

@router.get("/courses/{cid}/consent")
def read_consent(cid: str, user: User):
    with get_courses_conn() as db:
        return {"enabled":bool(db.execute("SELECT 1 FROM lf_consent WHERE course=? AND learner=?", (cid,user)).fetchone())}

@router.put("/courses/{cid}/consent")
def set_consent(cid: str, req: Consent, user: User):
    with get_courses_conn() as db:
        if req.enabled:
            course_public(db,cid,user)
            db.execute("INSERT OR IGNORE INTO lf_consent VALUES (?,?)", (cid,user))
        else:
            db.execute("DELETE FROM lf_consent WHERE course=? AND learner=?", (cid,user))
    return {"enabled":req.enabled}

@router.post("/courses/{cid}/signals")
def record_signal(cid: str, req: Signal, user: User):
    with get_courses_conn() as db:
        db.execute("BEGIN IMMEDIATE")
        row = course_public(db,cid,user)
        if not db.execute("SELECT 1 FROM lf_consent WHERE course=? AND learner=?", (cid,user)).fetchone():
            raise HTTPException(403, "Обмен учебными событиями выключен.")
        if row["published_revision"] != req.revision:
            conflict()
        snapshot = json.loads(row["published_snapshot_json"])
        step = next((s for m in snapshot["modules"] for s in m["steps"] if s["id"] == req.stepId),None)
        if not step: missing()
        if req.kind in ("pass","miss") and step["type"] not in {"quiz","short_answer","matching","ordering","fill_blank","code","assessment"}:
            raise HTTPException(422, "Для этого шага нет автоматической проверки.")
        key = (cid,user,req.revision,req.stepId)
        db.execute("INSERT OR IGNORE INTO lf_signals(course,learner,version,step,title) VALUES (?,?,?,?,?)", (*key,step["title"]))
        db.execute("""UPDATE lf_signals SET
          independent=MAX(independent,? AND attempted=0 AND helped=0),
          attempted=MAX(attempted,?), helped=MAX(helped,?) WHERE course=? AND learner=? AND version=? AND step=?""",
          (req.kind=="pass",req.kind in {"pass","miss","attempt"},req.kind=="help",*key))
    return {"ok":True}

@router.get("/courses/{cid}/analytics")
def analytics(cid: str, user: User):
    with get_courses_conn() as db:
        course = db.execute("SELECT * FROM custom_courses WHERE id=? AND author_user_id=?", (cid,user)).fetchone()
        if not course: missing()
        rows = db.execute("""SELECT version,step,title,count(*) AS reached,sum(attempted) AS attempted,
                         sum(independent) AS independent,sum(helped) AS helped FROM lf_signals WHERE course=?
                         GROUP BY version,step ORDER BY version DESC,step""",(cid,)).fetchall()
        # Suppress the entire version if too few distinct participants; every displayed count must also pass the threshold.
        versions = {r[0] for r in db.execute("SELECT version FROM lf_signals WHERE course=? GROUP BY version HAVING COUNT(DISTINCT learner)>=?",(cid,MIN_SAMPLE))}
        def cell(n): return int(n) if n >= MIN_SAMPLE else None
        return {"minimum":MIN_SAMPLE,"currentRevision":course["published_revision"],"steps":[
            {"revision":r["version"],"stepId":r["step"],"title":r["title"],**{k:cell(r[k]) for k in ("reached","attempted","independent","helped")}}
            for r in rows if r["version"] in versions and r["reached"] >= MIN_SAMPLE]}

def own(db,rid,uid):
    r=db.execute("SELECT * FROM lf_reviews WHERE id=? AND owner=?", (rid,uid)).fetchone()
    if not r: missing()
    return r
def active(r):
    return r["token_hash"] is not None and r["until"] > now()
def summary(r):
    return {"id":r["id"], "title":r["title"], "revision":r["revision"],"active":active(r),"claimed":r["reviewer"] is not None, "expiresAt":r["until"]}
def reviewed(db,r,owner=False):
    versions = db.execute("SELECT * FROM lf_versions WHERE work=? AND (version=? OR ?) ORDER BY version DESC",(r["id"],r["revision"],owner)).fetchall()
    return {**summary(r),"prompt":r["prompt"],"rubric":json.loads(r["rubric"]),
            "versions":[{"revision":v["version"],"answer":v["answer"],"createdAt":v["created"],"comment":v["comment"],"notes":json.loads(v["notes"] or "[]"),"checkedAt":v["checked"]} for v in versions]}
def ticket():
    token=secrets.token_urlsafe(32)
    return token,digest(token),expiry()
@router.post("/reviews",status_code=201)
def create_work(req: Work, user: User):
    with get_courses_conn() as db:
        db.execute("BEGIN IMMEDIATE")
        limit(db.execute("SELECT count(*) FROM lf_reviews WHERE owner=?",(user,)).fetchone()[0],100)
        rid=secrets.token_hex(16); token,hashed,exp=ticket(); created=now()
        db.execute("INSERT INTO lf_reviews VALUES(?,?,?,?,?,?,1,?,?,?,NULL)",(rid,user,req.workKey,req.title,req.prompt,as_json(req.rubric),created,hashed,exp))
        db.execute("INSERT INTO lf_versions(work,version,answer,created) VALUES(?,1,?,?)",(rid,req.answer,created))
        return {"id":rid,"revision":1,"token":token,"expiresAt":exp}

@router.get("/desk")
def desk(user: User):
    with get_courses_conn() as db:
        mine = db.execute("SELECT * FROM lf_reviews WHERE owner=? ORDER BY created DESC",(user,)).fetchall()
        incoming = db.execute("SELECT * FROM lf_reviews WHERE reviewer=? AND token_hash IS NOT NULL AND until>? ORDER BY created DESC",(user,now())).fetchall()
        groups = db.execute("SELECT g.id,g.title,g.owner FROM lf_groups g WHERE owner=? OR EXISTS (SELECT 1 FROM lf_members m WHERE m.grp=g.id AND m.learner=?) ORDER BY g.title",(user,user)).fetchall()
        return {"mine":[summary(r) for r in mine],"incoming":[summary(r) for r in incoming],"groups":[{"id":r["id"],"title":r["title"],"owner":r["owner"]==user} for r in groups]}

@router.get("/reviews/{rid}")
def read_review(rid: str, user: User):
    with get_courses_conn() as db:
        r=db.execute("SELECT * FROM lf_reviews WHERE id=?", (rid,)).fetchone()
        if not r or (r["owner"]!=user and (r["reviewer"]!=user or not active(r))): missing()
        return reviewed(db,r,owner=r["owner"]==user)

@router.post("/accept-review")
def accept_review(req: Invitation, user: User):
    with get_courses_conn() as db:
        db.execute("BEGIN IMMEDIATE")
        r=db.execute("SELECT * FROM lf_reviews WHERE token_hash=?", (digest(req.token),)).fetchone()
        if not r or not active(r) or r["reviewer"] not in (None,user): missing()
        if r["owner"]==user: raise HTTPException(409,"Это ваша работа. Отправьте ссылку своему преподавателю.")
        db.execute("UPDATE lf_reviews SET reviewer=? WHERE id=?", (user,r["id"]))
        return {"id":r["id"]}

@router.post("/reviews/{rid}/feedback")
def send_feedback(rid: str, req: Feedback, user: User):
    with get_courses_conn() as db:
        db.execute("BEGIN IMMEDIATE")
        r=db.execute("SELECT * FROM lf_reviews WHERE id=? AND reviewer=?",(rid,user)).fetchone()
        if not r or not active(r): missing()
        if r["revision"]!=req.revision: conflict()
        if len(req.notes)!=len(json.loads(r["rubric"])): raise HTTPException(422,"Проверьте список критериев.")
        n=db.execute("UPDATE lf_versions SET notes=?,comment=?,checked=? WHERE work=? AND version=? AND comment IS NULL",(as_json(req.notes),req.comment,now(),rid,req.revision)).rowcount
        if not n: conflict()
        return {"ok":True}
@router.post("/reviews/{rid}/revise")
def revise(rid: str, req: Revised, user: User):
    with get_courses_conn() as db:
        db.execute("BEGIN IMMEDIATE")
        r=own(db,rid,user)
        if r["revision"]!=req.expectedRevision: conflict()
        limit(r["revision"],30)
        previous=db.execute("SELECT answer FROM lf_versions WHERE work=? AND version=?",(rid,r["revision"])).fetchone()[0]
        if req.answer==previous: raise HTTPException(422,"Опишите изменения в решении.")
        version=r["revision"]+1; token,hashed,exp=ticket()
        db.execute("INSERT INTO lf_versions(work,version,answer,created) VALUES(?,?,?,?)",(rid,version,req.answer,now()))
        db.execute("UPDATE lf_reviews SET revision=?,reviewer=NULL,token_hash=?,until=? WHERE id=?",(version,hashed,exp,rid))
        return {"id":rid,"revision":version,"token":token,"expiresAt":exp}
@router.post("/reviews/{rid}/renew")
def renew(rid: str, user: User):
    with get_courses_conn() as db:
        db.execute("BEGIN IMMEDIATE"); r=own(db,rid,user)
        if db.execute("SELECT comment FROM lf_versions WHERE work=? AND version=?",(rid,r["revision"])).fetchone()[0] is not None:
            raise HTTPException(409, "Проверка уже завершена. Для нового приглашения сохраните доработанную версию.")
        token,hashed,exp=ticket()
        db.execute("UPDATE lf_reviews SET reviewer=NULL,token_hash=?,until=? WHERE id=?",(hashed,exp,rid))
        return {"token":token,"expiresAt":exp}
@router.post("/reviews/{rid}/revoke")
def revoke(rid: str, user: User):
    with get_courses_conn() as db:
        own(db,rid,user)
        db.execute("UPDATE lf_reviews SET reviewer=NULL,token_hash=NULL WHERE id=? AND owner=?",(rid,user))
    return {"ok":True}
@router.delete("/reviews/{rid}")
def remove_review(rid: str, user: User):
    with get_courses_conn() as db:
        own(db,rid,user); db.execute("DELETE FROM lf_reviews WHERE id=? AND owner=?",(rid,user))
    return {"ok":True}

def group_for(db,gid,uid,*,teacher=False):
    row=db.execute("SELECT * FROM lf_groups WHERE id=?",(gid,)).fetchone()
    if not row: missing()
    if row["owner"]!=uid:
        if teacher or not db.execute("SELECT 1 FROM lf_members WHERE grp=? AND learner=?",(gid,uid)).fetchone(): missing()
    return row

@router.post("/groups",status_code=201)
def create_group(req:GroupName,user:User):
    with get_courses_conn() as db:
        db.execute("BEGIN IMMEDIATE")
        limit(db.execute("SELECT COUNT(*) FROM lf_groups WHERE owner=?",(user,)).fetchone()[0],20)
        gid=secrets.token_hex(16); token,hashed,exp=ticket()
        db.execute("INSERT INTO lf_groups VALUES (?,?,?,?,?)",(gid,user,req.title,hashed,exp))
        return {"id":gid,"token":token,"expiresAt":exp}

@router.post("/join-group")
def join_group(req:Joined,user:User):
    with get_courses_conn() as db:
        db.execute("BEGIN IMMEDIATE")
        group=db.execute("SELECT * FROM lf_groups WHERE token_hash=? AND until>?",(digest(req.token),now())).fetchone()
        if not group: missing()
        gid=group["id"]
        if group["owner"]==user: raise HTTPException(409,"Это ваша группа.")
        if not db.execute("SELECT 1 FROM lf_members WHERE grp=? AND learner=?",(gid,user)).fetchone():
            limit(db.execute("SELECT COUNT(*) FROM lf_members WHERE grp=?",(gid,)).fetchone()[0],35)
            limit(db.execute("SELECT COUNT(*) FROM lf_members WHERE learner=?",(user,)).fetchone()[0],50)
            db.execute("INSERT INTO lf_members VALUES (?,?,?,?)",(secrets.token_hex(12),gid,user,req.alias))
        return {"id":gid}

@router.get("/groups/{gid}")
def read_group(gid:str,user:User):
    with get_courses_conn() as db:
        g=group_for(db,gid,user)
        owner=g["owner"]==user
        tasks=db.execute("""SELECT a.*, (SELECT count(*) FROM lf_marks WHERE task=a.id) AS completed,
            EXISTS(SELECT 1 FROM lf_marks b JOIN lf_members m ON m.id=b.member WHERE b.task=a.id AND m.learner=?) AS mine
            FROM lf_assignments a WHERE a.grp=? ORDER BY due,title""",(user,gid)).fetchall()
        return {"id":gid,"title":g["title"],"owner":owner,"invitesOpen":bool(g["token_hash"] and g["until"]>now()),
            "members":[{"id":r[0],"alias":r[1]} for r in db.execute("SELECT id,alias FROM lf_members WHERE grp=? ORDER BY alias",(gid,))] if owner else [],
            "tasks":[{"id":r["id"],"title":r["title"],"due":r["due"],"instructions":r["instructions"],"courseId":r["course_id"],"mine":bool(r["mine"]),**({"completed":r["completed"]} if owner else {})} for r in tasks]}

@router.post("/groups/{gid}/assign")
def assign(gid:str,req:Assignment,user:User):
    with get_courses_conn() as db:
        db.execute("BEGIN IMMEDIATE"); group_for(db,gid,user,teacher=True)
        limit(db.execute("SELECT count(*) FROM lf_assignments WHERE grp=?",(gid,)).fetchone()[0],100)
        if req.courseId and not db.execute("SELECT 1 FROM custom_courses WHERE id=? AND published_visibility='public' AND published_snapshot_json IS NOT NULL",(req.courseId,)).fetchone():missing()
        if req.due < datetime.now(timezone.utc).date():raise HTTPException(422,"Выберите сегодняшний или будущий срок.")
        aid=secrets.token_hex(16)
        db.execute("INSERT INTO lf_assignments VALUES(?,?,?,?,?,?)",(aid,gid,req.title,req.instructions,req.due.isoformat(),req.courseId))
        return {"id":aid}
@router.delete("/groups/{gid}/assignments/{aid}")
def delete_assignment(gid:str,aid:str,user:User):
    with get_courses_conn() as db:
        group_for(db,gid,user,teacher=True)
        if not db.execute("DELETE FROM lf_assignments WHERE id=? AND grp=?",(aid,gid)).rowcount:missing()
        return {"ok":True}

@router.put("/groups/{gid}/assignments/{aid}/mark")
def mark_assignment(gid:str,aid:str,req:Progress,user:User):
    with get_courses_conn() as db:
        db.execute("BEGIN IMMEDIATE")
        m=db.execute("SELECT id FROM lf_members WHERE grp=? AND learner=?",(gid,user)).fetchone()
        if not m or not db.execute("SELECT 1 FROM lf_assignments WHERE id=? AND grp=?",(aid,gid)).fetchone():missing()
        if req.done: db.execute("INSERT OR IGNORE INTO lf_marks VALUES(?,?)",(aid,m[0]))
        else: db.execute("DELETE FROM lf_marks WHERE task=? AND member=?",(aid,m[0]))
        return {"ok":True}
@router.post("/groups/{gid}/renew")
def renew_group(gid:str,user:User):
    with get_courses_conn() as db:
        group_for(db,gid,user,teacher=True); token,hashed,exp=ticket()
        db.execute("UPDATE lf_groups SET token_hash=?,until=? WHERE id=?",(hashed,exp,gid))
        return {"token":token,"expiresAt":exp}
@router.post("/groups/{gid}/revoke")
def close_group(gid:str,user:User):
    with get_courses_conn() as db:
        group_for(db,gid,user,teacher=True); db.execute("UPDATE lf_groups SET token_hash=NULL WHERE id=?",(gid,))
    return {"ok":True}
@router.delete("/groups/{gid}/members/{mid}")
def remove_member(gid:str,mid:str,user:User):
    with get_courses_conn() as db:
        group_for(db,gid,user,teacher=True)
        if not db.execute("DELETE FROM lf_members WHERE grp=? AND id=?",(gid,mid)).rowcount:missing()
        # Removed members must not be able to rejoin with their existing invitation.
        db.execute("UPDATE lf_groups SET token_hash=NULL WHERE id=?",(gid,))
    return {"ok":True}
@router.post("/groups/{gid}/leave")
def leave_group(gid:str,user:User):
    with get_courses_conn() as db:
        if not db.execute("DELETE FROM lf_members WHERE grp=? AND learner=?",(gid,user)).rowcount:missing()
    return {"ok":True}
@router.delete("/groups/{gid}")
def delete_group(gid:str,user:User):
    with get_courses_conn() as db:
        group_for(db,gid,user,teacher=True); db.execute("DELETE FROM lf_groups WHERE id=? AND owner=?",(gid,user))
    return {"ok":True}
