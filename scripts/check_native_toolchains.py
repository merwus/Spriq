"""Trusted local toolchain smoke only. No user source, network, or API host runner.

This explicit diagnostic compiles two fixed tiny programs in a temporary project
subdirectory. It does NOT enable any server execution capability.
"""
from __future__ import annotations

import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time

ROOT=Path(__file__).resolve().parents[1]


def command(args, cwd, env, timeout=120):
    start=time.monotonic()
    result=subprocess.run([str(x) for x in args],cwd=cwd,env=env,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout,check=False)
    return result,round(time.monotonic()-start,2)


def java_tools():
    home=os.environ.get("JAVA_HOME")
    if home:
        suffix=".exe" if os.name=="nt" else ""
        java=Path(home)/"bin"/("java"+suffix);javac=Path(home)/"bin"/("javac"+suffix)
        if java.is_file() and javac.is_file():return str(java),str(javac)
    return shutil.which("java"),shutil.which("javac")


def main():
    # tempfile owns only this newly created directory; verify it is physically
    # below the repository before writing files/allowing automatic cleanup.
    with tempfile.TemporaryDirectory(prefix=".native-toolchain-smoke-",dir=ROOT) as temp:
        root=Path(temp).resolve()
        assert root.parent==ROOT and root.name.startswith(".native-toolchain-smoke-")
        env=dict(os.environ);env.update({"GOPROXY":"off","GOSUMDB":"off","GOTOOLCHAIN":"local","CGO_ENABLED":"0","GO111MODULE":"off","GOWORK":"off","GOENV":"off","GOTELEMETRY":"off","GOPATH":str(root/"gopath"),"GOCACHE":str(root/"gocache")});env.pop("GOFLAGS",None)
        for name in ("CLASSPATH","JAVA_TOOL_OPTIONS","JDK_JAVA_OPTIONS","_JAVA_OPTIONS"):env.pop(name,None)
        go=shutil.which("go");java,javac=java_tools();count=0
        if go:
            version,_=command([go,"version"],root,env,10); assert version.returncode==0,version.stderr
            print(version.stdout.decode(errors="replace").strip(),flush=True)
            valid=root/"main.go"; valid.write_text('package main\nimport "fmt"\nfunc main(){fmt.Println(42)}\n',encoding="utf-8")
            binary=root/("trusted-go.exe" if os.name=="nt" else "trusted-go")
            built,elapsed=command([go,"build","-p","2","-o",binary,valid],root,env)
            assert built.returncode==0,(built.stderr,elapsed)
            output,_=command([binary],root,env,10);assert output.returncode==0 and output.stdout.strip()==b"42",output
            invalid=root/"invalid.go";invalid.write_text("package main\nfunc main() { ??? }\n",encoding="utf-8")
            failed,_=command([go,"build","-o",root/"invalid-go",invalid],root,env,20);assert failed.returncode!=0
            print(f"Go trusted compile + output 42 + invalid source rejected ({elapsed}s cold build)",flush=True);count+=1
        else: print("Go absent: skipped",flush=True)
        if java and javac:
            version,_=command([javac,"-version"],root,env,10);assert version.returncode==0,(java,javac,version.stderr)
            print((version.stdout+version.stderr).decode(errors="replace").strip(),flush=True)
            src=root/"TrustedMain.java";src.write_text('public class TrustedMain { public static void main(String[] args) { System.out.println(42); } }\n',encoding="utf-8")
            classes=root/"classes";classes.mkdir()
            built,elapsed=command([javac,"-proc:none","-encoding","UTF-8","-d",classes,src],root,env,20);assert built.returncode==0,built.stderr
            result,_=command([java,"-cp",classes,"TrustedMain"],root,env,10);assert result.returncode==0 and result.stdout.strip()==b"42",result
            bad=root/"Invalid.java";bad.write_text('public class Invalid { public static void main(String[] args) { ??? } }',encoding="utf-8")
            failed,_=command([javac,"-proc:none","-d",classes,bad],root,env,20);assert failed.returncode!=0
            print(f"Java trusted compile + output 42 + invalid source rejected ({elapsed}s build)",flush=True);count+=1
        else: print("Java/JDK absent: skipped",flush=True)
        for tool in ("g++","rustc","docker"): print(f"{tool}: {'executable present' if shutil.which(tool) else 'not installed/on PATH'}",flush=True)
        if count==0: raise SystemExit("No trusted local Go or Java toolchain checks could run")
        print(f"PASS: {count} trusted local toolchains. Host user-code execution remains disabled.")


if __name__=="__main__": main()
