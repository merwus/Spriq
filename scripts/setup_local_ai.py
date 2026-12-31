"""Explicit pinned installation for local llama.cpp and the two GGUF profiles.

Run after choosing desired profiles. Inference never invokes this script.
`--reuse-preflight` links or copies already verified local preflight files, so
no large network download is performed on this machine when those files exist.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import stat
import tarfile
import posixpath
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"backend"))
import local_ai as ai

PREFLIGHT=ai.BASE_DIR/"speech_runtime"/"ai-preflight"
MAX_ZIP_FILES=128
MAX_ZIP_EXPANDED=128*1024**2
CHUNK=1024**2
MAX_SECONDS=1200
HF_CDN={"us.aws.cdn.hf.co","eu.aws.cdn.hf.co","cas-bridge.xethub.hf.co","cdn-lfs.huggingface.co","cdn-lfs-us-1.hf.co","cdn-lfs-us-2.hf.co","cdn-lfs-eu-1.hf.co"}
GH_CDN={"release-assets.githubusercontent.com","objects.githubusercontent.com"}
DEVICE_NAMES={"CON","PRN","AUX","NUL"}|{f"COM{i}" for i in range(1,10)}|{f"LPT{i}" for i in range(1,10)}

class SetupError(RuntimeError):pass


def allowed_url(candidate:str,spec:dict)->bool:
    try:
        parsed=urllib.parse.urlsplit(candidate);initial=urllib.parse.urlsplit(spec["url"])
        if parsed.scheme!="https" or parsed.username is not None or parsed.password is not None or parsed.port not in (None,443) or parsed.fragment:return False
        if parsed.hostname==initial.hostname:
            return parsed.path==initial.path
        hosts=GH_CDN if initial.hostname=="github.com" else HF_CDN if initial.hostname=="huggingface.co" else set()
        return parsed.hostname in hosts and bool(parsed.path and parsed.query)
    except ValueError:return False


class PinnedRedirect(urllib.request.HTTPRedirectHandler):
    def __init__(self,spec:dict):self.spec=spec
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        if not allowed_url(newurl,self.spec):raise SetupError("Unexpected artifact redirect")
        return super().redirect_request(req,fp,code,msg,headers,newurl)


def _hash_file(path:Path,spec:dict)->bool:
    try:
        return path.is_file() and not path.is_symlink() and path.stat().st_size==spec["size"] and _digest(path)==spec["sha256"]
    except OSError:return False


def _digest(path:Path)->str:
    with path.open("rb") as stream:return hashlib.file_digest(stream,"sha256").hexdigest()


def download(spec:dict,destination:Path)->None:
    url=spec["url"]
    if not allowed_url(url,spec):raise SetupError("Invalid pinned URL")
    opener=urllib.request.build_opener(PinnedRedirect(spec));last=None
    for attempt in range(3):
        try:
            request_url=url+(f"?download=true&spriq={time.time_ns()}" if urllib.parse.urlsplit(url).hostname=="huggingface.co" else "")
            request=urllib.request.Request(request_url,headers={"User-Agent":"Spriq explicit local AI setup/1.0","Accept-Encoding":"identity"})
            h=hashlib.sha256();received=0;started=time.monotonic()
            with opener.open(request,timeout=30) as response,destination.open("wb") as file:
                if not allowed_url(response.geturl(),spec):raise SetupError("Artifact source not allowlisted")
                content_length=response.headers.get("Content-Length")
                if content_length is not None and (not content_length.isascii() or not content_length.isdigit() or int(content_length)!=spec["size"]):
                    raise SetupError("Remote artifact length does not match the pinned manifest")
                while True:
                    if time.monotonic()-started>MAX_SECONDS:raise TimeoutError("Download deadline exceeded")
                    block=response.read(CHUNK)
                    if not block:break
                    received+=len(block)
                    if received>spec["size"]:raise SetupError("Download exceeded the pinned file size")
                    h.update(block);file.write(block)
            if received!=spec["size"]:raise OSError("Artifact download incomplete")
            if h.hexdigest()!=spec["sha256"]:raise SetupError("Artifact SHA-256 does not match pinned manifest")
            return
        except (urllib.error.URLError,TimeoutError,OSError) as exc:
            last=exc
            if attempt<2:time.sleep(2*(attempt+1))
    raise SetupError(f"Could not download pinned artifact {spec['filename']}") from last


def _safe_flat_name(name:str)->bool:
    return bool(name and re.fullmatch(r"[A-Za-z0-9._-]{1,140}",name) and name not in {".",".."} and not name.endswith(".") and name.split(".",1)[0].upper() not in DEVICE_NAMES)


def _extract_linux_tar(archive_path:Path,stage:Path,spec:dict)->None:
    # Flatten the release's internal SONAME aliases as pinned regular files.
    # Never extract symlinks, directory entries, special files, or arbitrary
    # archive paths. Every selected alias is verified against its target bytes.
    expected={f["archivePath"]:f for f in spec["files"]}
    archive_root=spec.get("archiveRoot")
    if not isinstance(archive_root,str) or not _safe_flat_name(archive_root):raise SetupError("Invalid runtime archive root")
    if len(expected)!=len(spec["files"]) or len({f["name"].casefold() for f in expected.values()})!=len(expected):raise SetupError("Duplicate pinned runtime component")
    if not all(_safe_flat_name(f["name"]) for f in expected.values()):raise SetupError("Invalid pinned runtime filename")
    stage_root=stage.resolve();total=0;selected=[]
    with tarfile.open(archive_path,"r:gz") as archive:
        members=archive.getmembers()
        if not 1<=len(members)<=MAX_ZIP_FILES:raise SetupError("Runtime archive file limit exceeded")
        names={};folded=set()
        for item in members:
            name=item.name.rstrip("/")
            parts=name.split("/")
            if (not parts or parts[0]!=archive_root or len(parts)>2 or not all(_safe_flat_name(part) for part in parts)
                    or name.casefold() in folded or item.size<0):raise SetupError("Unsafe runtime tar member")
            if item.isdir():
                if name!=archive_root:raise SetupError("Unexpected runtime tar directory")
            elif item.isfile():
                if len(parts)!=2:raise SetupError("Unexpected runtime tar file path")
                total+=item.size
                if total>MAX_ZIP_EXPANDED:raise SetupError("Runtime expansion limit exceeded")
            elif item.issym():
                # Official release has same-directory versioned library links.
                if len(parts)!=2 or not _safe_flat_name(item.linkname):raise SetupError("Unsafe runtime library link")
            else:raise SetupError("Runtime tar contains special or hard-link member")
            folded.add(name.casefold());names[name]=item
        def resolve(item):
            seen=set()
            while item.issym():
                if item.name in seen or len(seen)>=12:raise SetupError("Circular runtime library link")
                seen.add(item.name);target=posixpath.normpath(posixpath.join(posixpath.dirname(item.name),item.linkname))
                if target not in names or not target.startswith(archive_root+"/"):raise SetupError("Runtime library link escaped archive")
                item=names[target]
            if not item.isfile():raise SetupError("Runtime library link target is not a regular file")
            return item
        # All entries and all links are checked before writing any file.
        for item in members:
            if item.issym():resolve(item)
        flat_total=0
        for path,entry in expected.items():
            if path not in names:raise SetupError("Pinned runtime component missing")
            item=resolve(names[path]);flat_total+=item.size
            if item.size!=entry["size"] or flat_total>MAX_ZIP_EXPANDED:raise SetupError("Pinned runtime expansion/size mismatch")
            selected.append((item,entry))
        for item,entry in selected:
            dest=stage_root/entry["name"];h=hashlib.sha256();size=0
            if dest.resolve().parent!=stage_root:raise SetupError("Runtime path escaped staging")
            src=archive.extractfile(item)
            if src is None:raise SetupError("Missing runtime file bytes")
            with src,dest.open("xb") as target:
                while True:
                    block=src.read(CHUNK)
                    if not block:break
                    size+=len(block)
                    if size>entry["size"]:raise SetupError("Runtime component too large")
                    h.update(block);target.write(block)
            if size!=entry["size"] or h.hexdigest()!=entry["sha256"]:raise SetupError("Runtime component SHA-256 mismatch")
            dest.chmod(0o700 if entry.get("executable") else 0o600)


def extract_runtime(archive_path:Path,stage:Path,spec:dict)->None:
    # Verify the original release archive, then independently verify every DLL.
    if not _hash_file(archive_path,spec):raise SetupError("Runtime archive SHA-256 mismatch")
    if spec.get("archiveFormat")=="tar.gz":
        _extract_linux_tar(archive_path,stage,spec);return
    if spec.get("archiveFormat","zip")!="zip":raise SetupError("Unexpected runtime archive format")
    expected={f["name"]:f for f in spec["files"]}
    stage_root=stage.resolve();total=0;seen=set();selected=[]
    with zipfile.ZipFile(archive_path) as archive:
        infos=archive.infolist()
        if not 1<=len(infos)<=MAX_ZIP_FILES:raise SetupError("Runtime archive file limit exceeded")
        for info in infos:
            name=info.orig_filename;key=name.casefold();mode=stat.S_IFMT(info.external_attr>>16)
            if not _safe_flat_name(name) or key in seen or info.is_dir() or mode not in (0,stat.S_IFREG) or info.flag_bits&1:
                raise SetupError("Unsafe runtime archive entry")
            seen.add(key);total+=info.file_size
            if info.file_size<0 or total>MAX_ZIP_EXPANDED:raise SetupError("Runtime expansion limit exceeded")
            if name in expected:
                if info.file_size!=expected[name]["size"]:raise SetupError("Unexpected runtime component size")
                selected.append(info)
        if {i.orig_filename for i in selected}!=set(expected):raise SetupError("Pinned runtime components are missing")
        for info in selected:
            name=info.orig_filename;dest=stage_root/name;h=hashlib.sha256();size=0
            if dest.resolve().parent!=stage_root:raise SetupError("Runtime path escaped staging")
            with archive.open(info) as source,dest.open("xb") as target:
                while True:
                    block=source.read(CHUNK)
                    if not block:break
                    size+=len(block)
                    if size>expected[name]["size"]:raise SetupError("Runtime component too large")
                    h.update(block);target.write(block)
            if size!=expected[name]["size"] or h.hexdigest()!=expected[name]["sha256"]:raise SetupError("Runtime component SHA-256 mismatch")


def _ensure_managed(path:Path)->None:
    path.mkdir(parents=True,exist_ok=True)
    if not ai._under_root(path,ai.BASE_DIR):raise SetupError("Managed local AI path escaped the backend directory")


def install_runtime(reuse:bool)->None:
    if ai._runtime_ready():print("Runtime already installed and verified.",flush=True);return
    if ai.RUNTIME_DIR.exists():raise SetupError("Runtime folder exists but is not verified; preserve it separately before reinstalling")
    spec=ai._runtime_spec()
    with tempfile.TemporaryDirectory(prefix=".runtime-install-",dir=ai.AI_ROOT) as tmp:
        temp=Path(tmp);stage=temp/"runtime";stage.mkdir()
        archive=PREFLIGHT/spec["filename"] if reuse else temp/spec["filename"]
        if reuse and (not ai._under_root(archive,PREFLIGHT) or not _hash_file(archive,spec)):
            raise SetupError("Requested preflight archive is absent or not verified")
        if not reuse:download(spec,archive)
        extract_runtime(archive,stage,spec)
        marker_text=json.dumps({"version":spec["version"],"archiveSha256":spec["sha256"]},indent=2)
        try:
            (stage/ai.RUNTIME_MARKER).write_text(marker_text,encoding="utf-8")
            stage.rename(ai.RUNTIME_DIR)
        except PermissionError:
            # Some managed Windows volumes deny freshly extracted directory
            # rename. Expose all pinned files, then the ready marker last.
            ai.RUNTIME_DIR.mkdir(exist_ok=False)
            for f in spec["files"]:
                dest=ai.RUNTIME_DIR/f["name"];shutil.copyfile(stage/f["name"],dest)
                if ai.PLATFORM_ID=="linux-x64":dest.chmod(0o700 if f.get("executable") else 0o600)
            with (ai.RUNTIME_DIR/ai.RUNTIME_MARKER).open("x",encoding="utf-8") as marker:marker.write(marker_text)
    if not ai._runtime_ready():raise SetupError("Installed runtime did not pass final verification")
    print(f"Runtime {spec['version']} installed; {len(spec['files'])} components verified.",flush=True)


def install_model(profile:str,reuse:bool)->None:
    spec=ai.PROFILES[profile];dest=ai.MODEL_DIR/spec["filename"]
    if ai._verified(dest,ai.MODEL_DIR,spec):print(f"{profile}: model already verified",flush=True);return
    if dest.exists():raise SetupError(f"{profile} model exists but is damaged; preserve it separately before reinstalling")
    source=PREFLIGHT/spec["filename"]
    if reuse:
        if not ai._under_root(source,PREFLIGHT) or not _hash_file(source,spec):raise SetupError(f"Requested preflight {profile} model absent or not verified")
        # Same-volume hard link preserves the preflight diagnostics, consumes
        # no duplicate multi-GB space, and atomically publishes complete bytes.
        try:
            os.link(source,dest);method="verified preflight hard link"
        except OSError:
            if dest.exists():raise SetupError("Model destination was created concurrently")
            if shutil.disk_usage(ai.MODEL_DIR).free<spec["size"]+32*1024**2:raise SetupError("Insufficient space to copy verified model")
            with tempfile.TemporaryDirectory(prefix=".model-copy-",dir=ai.MODEL_DIR) as tmp:
                part=Path(tmp)/spec["filename"];shutil.copyfile(source,part)
                if not _hash_file(part,spec):raise SetupError("Copied model SHA-256 mismatch")
                part.rename(dest)
            method="verified preflight copy"
    else:
        if shutil.disk_usage(ai.MODEL_DIR).free<spec["size"]+32*1024**2:raise SetupError("Insufficient space for pinned model")
        with tempfile.TemporaryDirectory(prefix=".model-install-",dir=ai.MODEL_DIR) as tmp:
            part=Path(tmp)/spec["filename"];download(spec,part);part.rename(dest)
        method="pinned HTTPS artifact"
    if not ai._verified(dest,ai.MODEL_DIR,spec):raise SetupError("Installed model failed final verification")
    print(f"{profile}: {spec['displayName']} ready ({method}, {spec['size']} bytes)",flush=True)


def main()->int:
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profiles",nargs="+",choices=list(ai.PROFILES),default=["quality"])
    parser.add_argument("--reuse-preflight",action="store_true",help="Use only exact verified artifacts already staged locally")
    args=parser.parse_args()
    if not ai._valid_platform():print("Pinned runtime supports Windows x64 and Linux x64 glibc",file=sys.stderr);return 1
    try:
        _ensure_managed(ai.AI_ROOT);_ensure_managed(ai.MODEL_DIR);_ensure_managed(ai.STATE_DIR)
        install_runtime(args.reuse_preflight)
        for profile in dict.fromkeys(args.profiles):install_model(profile,args.reuse_preflight)
        print("Local AI installed. Inference never downloads models.",flush=True);return 0
    except (OSError,ValueError,zipfile.BadZipFile,tarfile.TarError,SetupError) as exc:
        print(f"Local AI setup failed: {exc}",file=sys.stderr);return 1


if __name__=="__main__":raise SystemExit(main())
