"""Private, immutable product demonstrations. A share capability opens exactly one version."""
from __future__ import annotations

import base64
import hashlib
import json
import re
import secrets
import struct
import zlib
from datetime import datetime, timedelta, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator

from auth import check_rate_limit, require_current_user
from auth_db import get_conn
from speech_routes import check_origin, rate_limit

router = APIRouter(prefix="/api/portfolio")
MAX_BYTES = 440_000
MAX_IMAGES_BYTES = 300_000
MAX_SNAPSHOTS = 45
MAX_COMMENTS = 25
HASH = Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]
TOKEN = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{43}$")]
SHORT = Annotated[str, Field(max_length=180)]
CELL = Annotated[str, Field(max_length=600)]
ROW = Annotated[list[CELL], Field(max_length=12)]


def init_portfolio_db():
    with get_conn() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS portfolio_versions (
          id TEXT PRIMARY KEY, owner INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          project TEXT NOT NULL, version INTEGER NOT NULL, title TEXT NOT NULL, made TEXT NOT NULL,
          payload TEXT NOT NULL, digest TEXT NOT NULL, capability TEXT UNIQUE, expiry TEXT,
          UNIQUE(owner, project, version)
        );
        CREATE TABLE IF NOT EXISTS portfolio_counters (
          owner INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, project TEXT NOT NULL,
          version INTEGER NOT NULL, PRIMARY KEY(owner,project)
        );
        CREATE INDEX IF NOT EXISTS portfolio_owner ON portfolio_versions(owner,made);
        CREATE TABLE IF NOT EXISTS portfolio_feedback (
          id INTEGER PRIMARY KEY AUTOINCREMENT, version_id TEXT NOT NULL REFERENCES portfolio_versions(id) ON DELETE CASCADE,
          text TEXT NOT NULL, made TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS portfolio_comments ON portfolio_feedback(version_id,id);
        """)


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Evidence(Strict):
    label: SHORT
    kind: Literal["run", "compile", "executed", "type-checked"]
    outcome: Literal["passed", "finished", "warning"]
    at: Annotated[str, Field(max_length=40)]
    digest: HASH

    @model_validator(mode="after")
    def check_fields(self):
        try:
            if datetime.fromisoformat(self.at.replace("Z", "+00:00")).tzinfo is None:
                raise ValueError()
        except ValueError:
            raise ValueError("Требуется дата проверки с часовым поясом.")
        if self.kind == "run" and self.outcome == "passed":
            raise ValueError("Запуск не является тестом.")
        if self.kind in ("executed", "type-checked") and self.outcome != "passed":
            raise ValueError("Неверное свидетельство проверки.")
        return self


def clean_png(content):
    """Keep only canvas pixels, stripping text/EXIF/extra chunks and trailing bytes."""
    try:
        raw = base64.b64decode(content, validate=True)
        if not (45 < len(raw) <= MAX_IMAGES_BYTES) or raw[:8] != b"\x89PNG\r\n\x1a\n":
            raise ValueError()
        out = bytearray(raw[:8])
        pos = 8
        header = data = end = False
        compressed = bytearray()
        row_bytes = height = 0
        while pos + 12 <= len(raw):
            length = int.from_bytes(raw[pos:pos+4], "big")
            typ = raw[pos+4:pos+8]
            stop = pos + 12 + length
            if stop > len(raw) or zlib.crc32(raw[pos+4:stop-4]) != int.from_bytes(raw[stop-4:stop], "big"):
                raise ValueError()
            chunk = raw[pos+8:stop-4]
            if typ == b"IHDR":
                if header or pos != 8 or length != 13:
                    raise ValueError()
                w,h,depth,color,comp,filt,interlace = struct.unpack(">IIBBBBB",chunk)
                if not (1 <= w <= 1024 and 1 <= h <= 1400 and depth == 8 and color in (2,6)
                        and comp == filt == interlace == 0):
                    raise ValueError()
                row_bytes, height = 1 + w * (4 if color == 6 else 3), h
                header = True
            elif typ == b"IDAT":
                if not header: raise ValueError()
                compressed.extend(chunk)
                data = True
            elif typ == b"IEND":
                if not data or length or stop != len(raw): raise ValueError()
                end = True
            elif typ[0] & 32:  # ancillary: no metadata in the shared picture
                pos = stop
                continue
            else:
                raise ValueError()
            out.extend(raw[pos:stop])
            pos = stop
        if not end: raise ValueError()
        # Validate image data against its bounded dimensions; do not expand beyond
        # one byte past the expected raster. Canvas emits 8-bit RGB/RGBA scanlines.
        decoder = zlib.decompressobj()
        raster = decoder.decompress(compressed, row_bytes * height + 1)
        if (len(raster) != row_bytes * height or not decoder.eof or decoder.unused_data
                or decoder.unconsumed_tail or any(value > 4 for value in raster[::row_bytes])):
            raise ValueError()
        return base64.b64encode(out).decode("ascii")
    except (ValueError, TypeError, struct.error, zlib.error):
        raise ValueError("Нужен небольшой статический PNG-снимок интерфейса.")


class Preview(Strict):
    kind: Literal["image", "table", "text", "json"]
    content: Annotated[str, Field(max_length=400_000)] = ""
    columns: Annotated[list[SHORT], Field(max_length=12)] = []
    rows: Annotated[list[ROW], Field(max_length=50)] = []
    clipped: bool = False

    @model_validator(mode="after")
    def shape(self):
        if self.kind == "table":
            if not self.columns or self.content or any(len(row) != len(self.columns) for row in self.rows):
                raise ValueError("Неполная таблица.")
        else:
            if self.rows or self.columns or not self.content.strip(): raise ValueError("Пустой результат.")
            if self.kind == "image":
                self.content = clean_png(self.content)
            elif len(self.content) > 16000:
                raise ValueError("Слишком длинный вывод.")
            elif self.kind == "json":
                try: json.loads(self.content)
                except (ValueError, RecursionError): raise ValueError("Некорректный JSON.")
        return self


class Snapshot(Strict):
    project: Annotated[str, Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9:_-]{0,199}$")]
    title: Annotated[str, Field(min_length=1,max_length=128)]
    note: Annotated[str, Field(max_length=600)] = ""
    sourceDigest: HASH
    preview: Preview
    evidence: Annotated[list[Evidence], Field(max_length=40)] = []


class Capability(Strict):
    token: TOKEN


class Comment(Capability):
    text: Annotated[str, Field(min_length=1,max_length=1200)]


def now(): return datetime.now(timezone.utc).isoformat()


def reply(data, status=200):
    return JSONResponse(data, status_code=status, headers={
        "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff", "Referrer-Policy":"no-referrer",
        "X-Robots-Tag":"noindex, nofollow, noarchive"})


def owner(request, oid):
    check_origin(request)
    user = require_current_user(request)
    if user["id"] != oid:
        raise HTTPException(403, "Аккаунт изменился. Откройте портфолио заново.")


async def bounded(request, model, limit):
    ct = request.headers.get("content-type","").split(";")[0].strip().lower()
    if ct != "application/json": raise HTTPException(415, "Требуется JSON.")
    raw = bytearray()
    async for piece in request.stream():
        if len(raw) + len(piece) > limit: raise HTTPException(413, "Снимок слишком большой.")
        raw.extend(piece)
    try: return model.model_validate_json(bytes(raw))
    except (ValueError, ValidationError, RecursionError): raise HTTPException(422, "Проверьте содержимое снимка или отзыва.")


def owned(db, oid, sid):
    row = db.execute("SELECT * FROM portfolio_versions WHERE id=? AND owner=?", (sid,oid)).fetchone()
    if not row: raise HTTPException(404, "Снимок не найден.")
    return row


def shared(db, token):
    row = db.execute("SELECT * FROM portfolio_versions WHERE capability=? AND expiry>?",
                     (hashlib.sha256(token.encode()).hexdigest(),now())).fetchone()
    if not row: raise HTTPException(404, "Ссылка недействительна, отозвана или истекла.")
    return row


def meta(r):
    return {"id":r["id"], "version":r["version"], "title":r["title"], "made":r["made"], "digest":r["digest"]}


@router.get("/owners/{oid}")
def listing(oid:int, request:Request):
    owner(request,oid)
    with get_conn() as db:
        rows=db.execute("""SELECT p.id,p.version,p.project,p.title,p.made,p.digest,p.expiry,
            (SELECT COUNT(*) FROM portfolio_feedback f WHERE f.version_id=p.id) AS comments
            FROM portfolio_versions p WHERE p.owner=? ORDER BY made DESC""",(oid,)).fetchall()
        return reply([dict(meta(r), project=r["project"], expiry=r["expiry"], comments=r["comments"]) for r in rows])


@router.post("/owners/{oid}")
async def create(oid:int, request:Request):
    owner(request,oid)
    check_rate_limit(request,"portfolio-save",35,3600)
    snap = await bounded(request,Snapshot,MAX_BYTES)
    if not snap.title.strip(): raise HTTPException(422,"Введите название.")
    snap.title=snap.title.strip()
    payload=json.dumps(snap.model_dump(),ensure_ascii=False,sort_keys=True,separators=(",",":"))
    if len(payload.encode())>MAX_BYTES: raise HTTPException(413,"Снимок слишком большой.")
    with get_conn() as db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute("SELECT COUNT(*) FROM portfolio_versions WHERE owner=?",(oid,)).fetchone()[0]>=MAX_SNAPSHOTS:
            raise HTTPException(409,"Портфолио заполнено. Скачайте и удалите ненужную версию.")
        db.execute("""INSERT INTO portfolio_counters VALUES(?,?,1)
            ON CONFLICT(owner,project) DO UPDATE SET version=version+1""",(oid,snap.project))
        ver=db.execute("SELECT version FROM portfolio_counters WHERE owner=? AND project=?",(oid,snap.project)).fetchone()[0]
        sid=secrets.token_hex(16)
        db.execute("INSERT INTO portfolio_versions VALUES(?,?,?,?,?,?,?,?,NULL,NULL)",
                   (sid,oid,snap.project,ver,snap.title,now(),payload,hashlib.sha256(payload.encode()).hexdigest()))
        r=owned(db,oid,sid)
        return reply(dict(meta(r),project=r["project"],expiry=None,comments=0),201)


@router.get("/owners/{oid}/{sid}")
def detail(oid:int,sid:str,request:Request):
    owner(request,oid)
    with get_conn() as db:
        row=owned(db,oid,sid)
        comments=[dict(r) for r in db.execute("SELECT text,made FROM portfolio_feedback WHERE version_id=? ORDER BY id",(sid,))]
        return reply(dict(meta(row),payload=json.loads(row["payload"]), feedback=comments,expiry=row["expiry"]))


@router.post("/owners/{oid}/{sid}/share")
def share(oid:int,sid:str,request:Request):
    owner(request,oid)
    check_rate_limit(request,"portfolio-link",50,3600)
    with get_conn() as db:
        db.execute("BEGIN IMMEDIATE")
        owned(db,oid,sid)
        token=secrets.token_urlsafe(32)
        expiry=(datetime.now(timezone.utc)+timedelta(days=30)).isoformat()
        db.execute("UPDATE portfolio_versions SET capability=?,expiry=? WHERE id=? AND owner=?",
                   (hashlib.sha256(token.encode()).hexdigest(), expiry,sid,oid))
        return reply({"token":token,"expiry":expiry})


@router.delete("/owners/{oid}/{sid}/share")
def revoke(oid:int,sid:str,request:Request):
    owner(request,oid)
    with get_conn() as db:
        owned(db,oid,sid)
        db.execute("UPDATE portfolio_versions SET capability=NULL,expiry=NULL WHERE id=? AND owner=?",(sid,oid))
        return reply({"ok":True})


@router.delete("/owners/{oid}/{sid}")
def forget(oid:int,sid:str,request:Request):
    owner(request,oid)
    with get_conn() as db:
        owned(db,oid,sid)
        db.execute("DELETE FROM portfolio_versions WHERE id=? AND owner=?",(sid,oid))
        return reply({"ok":True})


@router.post("/open")
async def open_link(request:Request):
    check_origin(request)
    rate_limit(request,"portfolio-open",120)
    cap=await bounded(request,Capability,300)
    with get_conn() as db:
        row=shared(db,cap.token)
        payload=json.loads(row["payload"])
        del payload["project"]  # no private identifiers or navigation into the author's account
        return reply({**{k:row[k] for k in ("version","made","digest")}, "payload":payload})


@router.post("/feedback")
async def feedback(request:Request):
    check_origin(request)
    comment=await bounded(request,Comment,6400)
    message=comment.text.strip()
    if not message: raise HTTPException(422,"Пустой отзыв.")
    check_rate_limit(request,"portfolio-feedback",15,3600)
    with get_conn() as db:
        db.execute("BEGIN IMMEDIATE")
        row=shared(db,comment.token)
        if db.execute("SELECT COUNT(*) FROM portfolio_feedback WHERE version_id=?",(row["id"],)).fetchone()[0]>=MAX_COMMENTS:
            raise HTTPException(409,"Отзывы для этой версии заполнены.")
        db.execute("INSERT INTO portfolio_feedback(version_id,text,made) VALUES(?,?,?)",(row["id"],message,now()))
        return reply({"ok":True},201)
