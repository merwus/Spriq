"""Native runner isolation, validation, API behavior; no Docker or real user DB.
Real engine checks are opt-in scripts, never arbitrary host execution.
"""
from __future__ import annotations

import io
import json
from pathlib import Path
import sys
import tarfile
import unittest
from unittest.mock import patch

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"backend"))
import code_runner as r
import code_runner_routes as routes

IMAGE="sha256:"+"a"*64
BASE=["docker","--host","unix:///local-test.sock"]
SOURCES={"go":"package main\nfunc main(){println(42)}", "rust":"fn main(){println!(\"42\");}",
         "cpp":"#include <iostream>\nint main(){std::cout << 42;}", "java":"public class Main {public static void main(String[] args){System.out.println(42);}}"}


class ValidationTests(unittest.TestCase):
    def test_portable_paths(self):
        self.assertEqual(r.safe_project_path("src\\go\\main.go"),"src/go/main.go")
        self.assertEqual(r.safe_project_path("app/.gitignore"),"app/.gitignore")
        for path in ("",None,"/etc/passwd","../escape","x/../y","x/./y","x//y","C:/foo", "\\\\server\\file", "x/file:stream", "x/CON.txt","x/aux","x/test.","x/..","x/evil name","x/\x00","x/$(foo)","x/@arg","a/"+"b"*110,"/".join(["x"]*17)):
            with self.assertRaises(r.RunnerValidationError,msg=repr(path)):r.safe_project_path(path)

    def test_collision_and_file_size(self):
        for paths in [["a","A"],["a","a/b"],["a/b","a"],["Dir/x","dir/y"],["x/y","x/Y"]]:
            with self.assertRaises(r.RunnerValidationError,msg=repr(paths)):
                r.validate_files([{"path":path,"code":"sample"} for path in paths])
        with self.assertRaises(r.RunnerTooLarge):r.validate_files([{"path":"a.go","code":"\u00e9"*(r.MAX_FILE_BYTES//2+1)}])
        with self.assertRaises(r.RunnerTooLarge):r.validate_files([{"path":f"{i}.go","code":"x"*r.MAX_FILE_BYTES} for i in range(6)])
        with self.assertRaises(r.RunnerTooLarge):r.validate_files([{"path":f"{i}.go","code":""} for i in range(r.MAX_FILES+1)])
        for body in ([],{},[{"path":"x","code":42}],[{"path":"x","code":"a","image":IMAGE}],[{"path":"x","code":"\ud800"}]):
            with self.assertRaises(r.RunnerValidationError):r.validate_files(body)

    def test_language_plan_archive_and_no_code_in_command(self):
        for lang,text in SOURCES.items():
            files=r.single_file(lang,text);plan=r.plan_run(lang,files,"run","input\n")
            self.assertIn("/work/stdin.txt",plan.script);self.assertNotIn(text,plan.script)
            self.assertEqual(plan.arguments[0],"run")
            with tarfile.open(fileobj=io.BytesIO(r.make_archive(plan)),mode="r:") as archive:
                self.assertEqual(set(archive.getnames()),{"src/"+files[0].path,"stdin.txt"})
                self.assertEqual(archive.extractfile("src/"+files[0].path).read(),text.encode())
                self.assertEqual(archive.extractfile("stdin.txt").read(),b"input\n")
                self.assertTrue(all(x.isfile() and x.mode==0o600 for x in archive.getmembers()))
        with self.assertRaises(r.RunnerValidationError):r.single_file("python","print(1)")
        with self.assertRaises(r.RunnerValidationError):r.plan_run("go",(r.SourceFile("../escape.go",SOURCES["go"]),))
        with self.assertRaises(r.RunnerTooLarge):r.plan_run("go",r.single_file("go",SOURCES["go"]),stdin="x"*(r.MAX_STDIN_BYTES+1))

    def test_coherent_multi_file_plans_and_entry_validation(self):
        java=r.validate_files([{"path":"src/Hello.java","code":"package demo; public class Hello {}"},{"path":"src/Other.java","code":"package demo; class Other {}"}])
        with self.assertRaises(r.RunnerValidationError):r.plan_run("java",java,"run")
        j=r.plan_run("java",java,"run",entry_path="src/Hello.java")
        self.assertEqual(j.arguments[1],"demo.Hello");self.assertIn("-proc:none",j.script)
        with self.assertRaises(r.RunnerValidationError):r.plan_run("java",java,"run",entry_class="-javaagent:evil")
        with self.assertRaises(r.RunnerValidationError):r.plan_run("java",java,"run",entry_path="not-submitted.java")
        go=r.validate_files([{"path":"app/go.mod","code":"module localdemo\ngo 1.24"},{"path":"app/cmd/main.go","code":SOURCES["go"]},{"path":"app/lib/util.go","code":"package lib"}])
        g=r.plan_run("go",go,"run",entry_path="app/cmd/main.go")
        self.assertEqual(g.arguments,("run","/work/src/app","/work/src/app/cmd"));self.assertIn("GOPROXY=off",g.script);self.assertIn("GOTOOLCHAIN=local",g.script)
        rs=r.validate_files([{"path":"src/lib.rs","code":"pub fn answer()->i32 {42}"}])
        self.assertEqual(r.plan_run("rust",rs,"compile").arguments[1],"lib")
        c=r.validate_files([{"path":"src/main.cpp","code":SOURCES["cpp"]},{"path":"src/helper.cc","code":"int helper() { return 1; }"}])
        self.assertEqual(r.plan_run("cpp",c,"compile").arguments[1:], ("/work/src/src/main.cpp","/work/src/src/helper.cc"))


class BoundaryTests(unittest.TestCase):
    def test_disabled_even_with_legacy_unsafe_flag(self):
        with patch.dict(r.os.environ,{"SPRIQ_ISOLATED_RUNNER":"false","SPRIQ_ALLOW_UNSAFE_LOCAL_EXEC":"true"}),patch.object(r,"_cache",None),patch.object(r,"_docker_base") as docker:
            caps=r.get_capabilities();self.assertTrue(all(not v["available"] for v in caps["languages"].values()))
            result=r.execute_plan(r.plan_run("go",r.single_file("go",SOURCES["go"])))
            self.assertEqual(result["exitCode"],None);self.assertFalse(result["ok"]);self.assertFalse(result["verified"]);docker.assert_not_called()

    def test_fixed_isolation_flags_and_cleanup(self):
        calls=[]
        def process(command,payload,timeout,on_stop=None):
            calls.append((command,payload));return r.ProcessResult(0,b"42\n",b"")
        with patch.object(r,"_bounded_process",side_effect=process):
            result=r._run_container(BASE,IMAGE,["/bin/sh","-c",r.CPP,"spriq-sh","run","/work/src/main.cpp"],b"fixed archive",35)
        self.assertEqual(result.code,0);args=calls[0][0]
        for flag in ("--pull=never","--network=none","--read-only","--cap-drop=ALL","--security-opt=no-new-privileges","--user=65534:65534","--ipc=none","--pids-limit=128","--cpus=1.5","--memory=1024m","--memory-swap=1024m","--log-driver=none","--entrypoint=/usr/bin/timeout"):
            self.assertIn(flag,args)
        for forbidden in ("--privileged","--mount","--volume","-v","--pid=host","--network=host"):
            self.assertNotIn(forbidden,args)
        self.assertEqual(calls[0][1],b"fixed archive");self.assertEqual(calls[1][0][-3:], ["rm","-f",args[args.index("--name")+1]])
        with self.assertRaises(r.RunnerValidationError):r._run_container(BASE,"golang:latest",[],b"",1)

    def test_probe_invalid_and_volume_images_rejected_and_cached(self):
        env={"SPRIQ_ISOLATED_RUNNER":"true","SPRIQ_RUNNER_GO_IMAGE":IMAGE,"SPRIQ_RUNNER_JAVA_IMAGE":"tag:latest","SPRIQ_RUNNER_RUST_IMAGE":IMAGE,"SPRIQ_RUNNER_CPP_IMAGE":IMAGE}
        inspected=[{"Id":IMAGE,"Os":"linux","Config":{"Volumes":None}},{"Id":IMAGE,"Os":"linux","Config":{"Volumes":{"/data":{}}}},{"Id":IMAGE,"Os":"linux","Config":{}}]
        with patch.dict(r.os.environ,env),patch.object(r,"_cache",None),patch.object(r,"_docker_base",return_value=BASE),patch.object(r,"_daemon_reason",return_value=None),patch.object(r,"_json_command",side_effect=inspected) as inspect,patch.object(r,"_run_container",return_value=r.ProcessResult(0,b"",b"")) as probe:
            caps=r.get_capabilities()["languages"]
            self.assertTrue(caps["go"]["available"]);self.assertFalse(caps["rust"]["available"]);self.assertTrue(caps["cpp"]["available"]);self.assertFalse(caps["java"]["available"])
            self.assertNotIn("imageId",caps["go"]);self.assertEqual(probe.call_count,2);self.assertEqual(inspect.call_count,3)
            r.get_capabilities();self.assertEqual(inspect.call_count,3)

    def test_native_results_success_failure_timeout_output_limit(self):
        plan=r.plan_run("go",r.single_file("go",SOURCES["go"]))
        caps={"go":{**r._capability(True,None),"imageId":IMAGE}}
        cases=[(r.ProcessResult(0,b"42\n",b""),True,None),(r.ProcessResult(1,b"",b"syntax error"),False,"compile_or_run_failed"),(r.ProcessResult(124,b"",b""),False,"timeout"),(r.ProcessResult(1,b"z"*r.MAX_OUTPUT_BYTES,b"",truncated=True),False,"output_limit"),(r.ProcessResult(125,b"",b"docker: Error response from daemon"),False,"runner_unavailable"),(r.ProcessResult(0,b"\xff"*r.MAX_OUTPUT_BYTES,b""),False,"output_limit")]
        with patch.object(r,"_probe_caps",return_value=(caps,BASE)):
            for fake,pased,reason in cases:
                with patch.object(r,"_run_container",return_value=fake) as run:
                    result=r.execute_plan(plan);self.assertEqual(result["verified"],pased);self.assertEqual(result["ok"],pased);self.assertEqual(result["reason"],reason)
                    self.assertLessEqual(len(result["stdout"].encode())+len(result["stderr"].encode()),r.MAX_OUTPUT_BYTES)
                    self.assertEqual(run.call_args.args[1],IMAGE)
                    self.assertNotIn(SOURCES["go"],run.call_args.args[2]);self.assertIn(SOURCES["go"].encode(),run.call_args.args[3])

    def test_concurrent_native_runs_rejected(self):
        plan=r.plan_run("go",r.single_file("go",SOURCES["go"]))
        self.assertTrue(r._slots.acquire(blocking=False))
        try:
            with self.assertRaises(r.RunnerBusy):r.execute_plan(plan)
        finally:r._slots.release()

    def test_real_bounded_trusted_subprocess(self):
        ok=r._bounded_process([sys.executable,"-I","-B","-c","print('ok')"],b"",2)
        self.assertEqual(ok.code,0);self.assertIn(b"ok",ok.stdout)
        flood=r._bounded_process([sys.executable,"-I","-B","-c","import sys; sys.stdout.buffer.write(b'x'*400000)"],b"",2)
        self.assertTrue(flood.truncated);self.assertLessEqual(len(flood.stdout)+len(flood.stderr),r.MAX_OUTPUT_BYTES)
        slow=r._bounded_process([sys.executable,"-I","-B","-c","import time; time.sleep(5)"],b"",0.2)
        self.assertTrue(slow.timed_out)


class ApiTests(unittest.TestCase):
    def setUp(self):
        app=FastAPI();app.include_router(routes.router);self.client=TestClient(app)
        routes._rate_events.clear()
        self.disabled=patch.dict(r.os.environ,{"SPRIQ_ISOLATED_RUNNER":"false","SPRIQ_ALLOW_UNSAFE_LOCAL_EXEC":"true"});self.disabled.start()
        self.cache=patch.object(r,"_cache",None);self.cache.start()
    def tearDown(self):
        self.cache.stop();self.disabled.stop();routes._rate_events.clear()
    def test_real_router_capability_and_unavailable(self):
        status=self.client.get("/api/code/capabilities");self.assertEqual(status.status_code,200);self.assertEqual(status.headers["cache-control"],"no-store")
        self.assertEqual(set(status.json()["languages"]),set(SOURCES))
        for lang,code in SOURCES.items():
            response=self.client.post("/api/code/run",json={"lang":lang,"code":code})
            self.assertEqual(response.status_code,200);result=response.json();self.assertFalse(result["available"]);self.assertFalse(result["ok"]);self.assertEqual(result["exitCode"],None);self.assertEqual(response.headers["cache-control"],"no-store")
    def test_guest_request_rejects_flags_invalid_json_and_size(self):
        route="/api/code/run";body={"lang":"go","code":SOURCES["go"]}
        for change in ({"image":IMAGE},{"compilerFlags":["--privileged"]},{"lang":"python"},{"action":"shell"},{"code":""}):
            self.assertEqual(self.client.post(route,json={**body,**change}).status_code,422)
        self.assertEqual(self.client.post(route,json={**body,"stdin":"x"*(r.MAX_STDIN_BYTES+1)}).status_code,413)
        self.assertEqual(self.client.post(route,content=b'{"lang":"go","lang":"cpp","code":"x"}',headers={"Content-Type":"application/json"}).status_code,422)
        self.assertEqual(self.client.post(route,content=b"x",headers={"Content-Type":"text/plain"}).status_code,415)
        self.assertEqual(self.client.post(route,json=body,headers={"Origin":"https://evil.example"}).status_code,403)
    def test_project_auth_validation_ast_and_native_status(self):
        project="/api/project/compile";good={"lang":"go","files":[{"path":"main.go","code":SOURCES["go"]}]}
        with patch.object(routes,"require_current_user",side_effect=HTTPException(401,"Sign in")):
            self.assertEqual(self.client.post(project,json=good).status_code,401)
        with patch.object(routes,"require_current_user",return_value={"id":9}):
            result=self.client.post(project,json=good).json();self.assertEqual(result["status"],"warn");self.assertFalse(result["verified"])
            bad=self.client.post(project,json={"lang":"cpp","files":[{"path":"../../bad","code":"bad"}]});self.assertEqual(bad.status_code,422)
            python=self.client.post(project,json={"lang":"python","files":[{"path":"main.py","code":"raise RuntimeError('not executed')"}]}).json();self.assertEqual(python["status"],"warn");self.assertEqual(python["engine"],"python-ast");self.assertFalse(python["verified"])
            invalid=self.client.post(project,json={"lang":"python","files":[{"path":"main.py","code":"def invalid("}]}).json();self.assertEqual(invalid["status"],"error")
            with patch.object(routes,"execute_plan",return_value={**r.unavailable_result("compile",""),"available":True,"verified":True,"ok":True,"exitCode":0,"engine":r.ENGINE}) as execute:
                simulated=self.client.post(project,json=good).json();self.assertEqual(simulated["status"],"ok");self.assertEqual(execute.call_args.args[0].action,"compile")
    def test_reference_match_never_verifies_execution(self):
        for user,solution,match in (("print(42)","print(42)",True),("# print(42)","print(42)",False),("PRINT(42)","print(42)",False)):
            response=self.client.post("/api/code/check",json={"lang":"python","userCode":user,"solutionCode":solution})
            self.assertEqual(response.status_code,200);result=response.json()
            self.assertEqual(result["matchesReference"],match);self.assertFalse(result["verified"]);self.assertFalse(result["passed"]);self.assertTrue(result["manualReviewAvailable"]);self.assertEqual(result["engine"],"manual-review")

    def test_busy_and_rate_limit(self):
        request={"lang":"go","code":SOURCES["go"]}
        with patch.object(routes,"execute_plan",side_effect=r.RunnerBusy()):
            result=self.client.post("/api/code/run",json=request);self.assertEqual(result.status_code,503);self.assertEqual(result.headers["retry-after"],"3")
        routes._rate_events.clear()
        for _ in range(12): self.assertEqual(self.client.post("/api/code/run",json=request).status_code,200)
        self.assertEqual(self.client.post("/api/code/run",json=request).status_code,429)


if __name__=="__main__":unittest.main()
