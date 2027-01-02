"""Explicit developer check of SPRIQ-authored diagnostics; never executes learner code.
Run on a trusted checkout. It runs only the authored snippets from the pinned
question IDs below with invented inputs. Go/Java toolchains are optional and
are never downloaded; no packages, network requests or user files are used.
This is NOT the browser's native code execution path.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT=Path(__file__).resolve().parents[1]
env={**os.environ,"PYTHONUTF8":"1","PYTHONIOENCODING":"utf-8","GOTOOLCHAIN":"local","GOPROXY":"off","GOSUMDB":"off","GO111MODULE":"off"}

def command(args, *, cwd=ROOT, timeout=30, extra_env=None):
    return subprocess.run(args,cwd=cwd,env={**env,**(extra_env or {})},capture_output=True,encoding="utf-8",errors="strict",timeout=timeout,check=True).stdout.strip()

bank=json.loads(command(["node","--input-type=module","-e","import('./src/data/programmingDiagnostics.ts').then(m=>console.log(JSON.stringify(m.PROG_DIAGNOSTICS)))"]))
def q(lang,index,expected_id):
    row=bank[lang][index]
    assert row["id"]==expected_id,(lang,index,row["id"])
    return row.get("code","")
def expect(label,actual,expected):
    if actual!=expected:raise AssertionError(f"{label}: {actual!r} != {expected!r}")
    print("PASS",label)
    return 1

count=0
for i,name,output in [(0,"py_vars","24 ₽"),(1,"py_arithmetic_fundamentals_v2","3 2"),(2,"py_cond","medium"),(3,"py_for","12"),
                      (4,"py_strings","739"),(5,"py_lists","[2, 5, 8]"),(6,"py_dict","4 1"),(7,"py_funcs","[4, 7]"),
                      (9,"py_except","bad\ndone")]:
    count+=expect(name,command([sys.executable,"-I","-X","utf8","-B","-c",q("python",i,name)]),output)
code=q("python",8,"py_unit_tests_v2")+"\ntry:\n    average([])\nexcept ZeroDivisionError:\n    print('revealed')"
count+=expect("py_unit_tests_v2",command([sys.executable,"-I","-X","utf8","-B","-c",code]),"revealed")
count+=expect("py_gen",command([sys.executable,"-I","-X","utf8","-B","-c",q("python",10,"py_gen")+"\nprint(next(g))"]),"4\n16")
count+=expect("py_files",command([sys.executable,"-I","-X","utf8","-B","-c","from io import StringIO\ntry:\n    with StringIO('fixture') as f:\n        raise ValueError\nexcept ValueError:\n    print(f.closed)"]),"True")
with tempfile.TemporaryDirectory(prefix="spriq-diagnostic-example-") as directory:
    work=Path(directory)
    if shutil.which("go"):
        go_rows=[]
        for i,name,output in [(0,"go_vars","4"),(1,"go_strings_unicode_v2","4"),(2,"go_func","8"),(3,"go_for","6"),(4,"go_slice","9"),
                              (5,"go_map","0 false"),(6,"go_range","2 4"),(7,"go_pointer","5"),(9,"go_defer","1"),(10,"go_chan","0 false"),(11,"go_context","cancelled")]:
            code=q("go",i,name);declaration=""
            if name in {"go_func","go_pointer"}:declaration,code=code.split("// в main:")
            if name=="go_defer":declaration,code=code,"f()"
            if name=="go_context":code+='\nfmt.Println("cancelled")'
            go_rows.append((name,declaration,"{\n"+code+"\n}",output))
        declarations="\n".join(row[1] for row in go_rows)
        source='package main\nimport ("fmt"; "context")\n'+declarations+'\nfunc main(){\n'+"\n".join(row[2] for row in go_rows)+"\n}"
        target=work/"main.go";target.write_text(source,encoding="utf-8")
        output=command(["go","run",str(target)],cwd=work,timeout=150).splitlines()
        assert len(output)==len(go_rows),output
        for row,line in zip(go_rows,output):count+=expect(row[0],line,row[3])
    else:print("SKIP native Go compiler absent")
    if shutil.which("javac") and shutil.which("java"):
        java_rows=[]
        for i,name,output in [(0,"java_vars","2"),(1,"java_if","blue"),(2,"java_loops","12"),(3,"java_arrays_bounds_v2","9"),(4,"java_list","UnsupportedOperationException"),
                              (5,"java_map","0"),(6,"java_set","2"),(7,"java_record","5"),(8,"java_stream","2"),(9,"java_optional","guest"),
                              (10,"java_except","bad\ndone"),(11,"java_equals","false\ntrue")]:
            code=q("java",i,name);declaration=""
            if name=="java_arrays_bounds_v2":code+="\nSystem.out.println(a[a.length-1]);"
            if name=="java_list":code="try{\n"+code+"\n}catch(UnsupportedOperationException ex){System.out.println(ex.getClass().getSimpleName());}"
            if name=="java_record":declaration,code=code.split("// внутри main:")
            java_rows.append((name,declaration,"{\n"+code+"\n}",output))
        source="public class DiagnosticFixture {\n"+"\n".join(row[1] for row in java_rows)+"\npublic static void main(String[] args){\n"+"\n".join(row[2] for row in java_rows)+"\n}}"
        target=work/"DiagnosticFixture.java";target.write_text(source,encoding="utf-8")
        command(["javac","-encoding","UTF-8","-proc:none",str(target)],cwd=work)
        output=command(["java","-cp",str(work),"DiagnosticFixture"],cwd=work).splitlines()
        at=0
        for row in java_rows:
            length=len(row[3].splitlines());count+=expect(row[0],"\n".join(output[at:at+length]),row[3]);at+=length
        assert at==len(output),output
    else:print("SKIP native Java compiler absent")
print(f"{count} actual developer-side Python/Go/Java checks passed; C++ and Rust not executed by this script.")
