"""Local AI unit/API boundary fixtures. No actual models, user chats or DB.
Real multilingual engine tests are explicit scripts/check_voice_conversation.py.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
import queue
import stat
import subprocess
import sys
import tempfile
import threading
import time
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import zipfile
import tarfile
import io
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"backend"));sys.path.insert(0,str(ROOT/"scripts"))
import local_ai as ai
import setup_local_ai as setup

MESSAGES=[{"role":"system","content":"Ask a short English question."},{"role":"user","content":"I would like tea."}]


class ValidationTests(unittest.TestCase):
    def test_strict_chat_payload_and_bounds(self):
        self.assertEqual(ai._validated_messages(MESSAGES,96,.45),MESSAGES)
        for messages in (None,[],[{"role":"assistant","content":"x"}],
                         [{"role":"user","content":"x","tool":"anything"}],
                         [{"role":"tool","content":"x"}], [{"role":"user","content":"a\x00b"}],
                         [{"role":"user","content":"\ud800"}],[{"role":"user","content":" "}],
                         [{"role":"user","content":"a"*4001}], MESSAGES*13,
                         [{"role":"user","content":"x"*4000}]*3):
            with self.assertRaises(ValueError,msg=repr(messages)[:100]):ai._validated_messages(messages,96,.45)
        for tokens,temp in ((0,.45),(257,.45),(True,.45),(96,float("nan")),(96,True),(96,2)):
            with self.assertRaises(ValueError):ai._validated_messages(MESSAGES,tokens,temp)
        for profile in ("http://evil","../model",None):
            with self.assertRaises(ValueError):ai._profile_name(profile)

    def test_pinned_manifest_and_secure_launch_args(self):
        self.assertEqual(ai.MANIFEST["runtimes"]["windows-x64"]["version"],"b13858")
        self.assertEqual(ai.MANIFEST["runtimes"]["windows-x64"]["sha256"],"891e270d22decbf369eb16e387ee8ffe67def6f18b015a82b454048ecafde0ab")
        self.assertEqual(set(ai.PROFILES),{"quality","fast"})
        self.assertEqual(ai.PROFILES["quality"]["size"],3032091584)
        self.assertEqual(ai.PROFILES["fast"]["size"],1834426016)
        args=ai._server_args("quality",45321,"random-alias",Path("local-key-file"))
        self.assertEqual(args[args.index("--host")+1],"127.0.0.1")
        self.assertEqual(args[args.index("--port")+1],"45321")
        self.assertEqual(args[args.index("-np")+1],"1")
        self.assertEqual(args[args.index("-c")+1],"4096")
        for flag in ("--offline","--no-webui","--no-webui-mcp-proxy","--no-slots","--no-cache-prompt","--no-context-shift","--no-chat-input-special","--log-disable","--api-key-file"):
            self.assertIn(flag,args)
        for flag in ("--hf-repo","--model-url","--api-key","--media-path","--tools"):
            self.assertNotIn(flag,args)
        with patch.dict(ai.os.environ,{"HF_TOKEN":"private","OPENAI_API_KEY":"private","HTTP_PROXY":"evil","LLAMA_ARG_HOST":"0.0.0.0"}):
            env=ai._child_env();self.assertNotIn("HF_TOKEN",env);self.assertNotIn("OPENAI_API_KEY",env);self.assertNotIn("HTTP_PROXY",env);self.assertNotIn("LLAMA_ARG_HOST",env)

    def test_status_exact_shape_and_no_path_or_tokens(self):
        inventory = patch.object(ai, "_inventory", ai._Inventory(ttl=0))
        inventory.start(); self.addCleanup(inventory.stop)
        with patch.object(ai,"_runtime_ready",return_value=False),patch.object(ai,"_valid_platform",return_value=True),patch.object(ai,"_server",None):
            status=ai.local_ai_status();self.assertFalse(status["available"]);self.assertEqual(status["engine"],"llama.cpp")
            self.assertEqual(status["defaultProfile"],"quality");self.assertIsNone(status["activeProfile"])
            for profile in status["profiles"].values():self.assertFalse(profile["ready"]);self.assertFalse(profile["loaded"]);self.assertFalse(profile["available"])
            self.assertNotIn(str(ai.BASE_DIR),json.dumps(status));self.assertNotIn("token",json.dumps(status).lower().replace("contexttokens","").replace("maxoutputtokens",""))
        with patch.object(ai,"_runtime_ready",return_value=True),patch.object(ai,"_valid_platform",return_value=True),patch.object(ai,"_verified",return_value=True),patch.object(ai,"_memory",return_value=(14*1024**3,8*1024**3)):
            active=SimpleNamespace(profile="quality",ready=True,process=SimpleNamespace(poll=lambda:None),token="secret-should-not-leak",port=12345)
            with patch.object(ai,"_server",active):
                status=ai.local_ai_status();self.assertTrue(status["profiles"]["quality"]["ready"]);self.assertFalse(status["profiles"]["fast"]["ready"]);self.assertNotIn("secret-should-not-leak",json.dumps(status));self.assertNotIn("12345",json.dumps(status))

    def test_runtime_tamper_and_unexpected_file_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            base=Path(tmp);root=base/"runtime";root.mkdir();exe=root/"llama-server.exe";exe.write_bytes(b"valid")
            entry={"name":exe.name,"size":5,"sha256":hashlib.sha256(b"valid").hexdigest()}
            runtime={"version":"fixture","sha256":"a"*64,"files":[entry],"executable":exe.name};exe.chmod(0o700)
            (root/ai.RUNTIME_MARKER).write_text(json.dumps({"version":"fixture","archiveSha256":"a"*64}),encoding="utf-8")
            with patch.object(ai,"BASE_DIR",base),patch.object(ai,"RUNTIME_DIR",root),patch.object(ai,"MANIFEST",{"runtimes":{ai.PLATFORM_ID:runtime}}),patch.object(ai,"_valid_platform",return_value=True):
                self.assertTrue(ai._runtime_ready())
                (root/"extra.dll").write_bytes(b"x");self.assertFalse(ai._runtime_ready());(root/"extra.dll").unlink()
                exe.write_bytes(b"other");self.assertFalse(ai._runtime_ready())


class StreamingLifecycleTests(unittest.TestCase):
    def tearDown(self):ai._cancel_timer()
    def test_busy_rejected_without_start(self):
        self.assertTrue(ai._operation.acquire(blocking=False))
        try:
            with patch.object(ai,"_ensure_server") as ensure:
                with self.assertRaises(ai.LocalAIBusy):list(ai.stream_chat(MESSAGES))
                with self.assertRaises(ai.LocalAIBusy):ai.warmup("fast")
                ensure.assert_not_called()
        finally:ai._operation.release()

    @staticmethod
    def producer(server,messages,max_tokens,temp,q,stop,json_mode=False):
        q.put(("content","Hello "));q.put(("content","there."));q.put(("done",None))

    def test_reuse_success_and_cleanup_on_cancel(self):
        fake=object()
        with patch.object(ai,"_ensure_server",return_value=fake) as ensure,patch.object(ai,"_read_sse",side_effect=self.producer),patch.object(ai,"_schedule_idle") as idle,patch.object(ai,"_stop_server") as stop:
            self.assertEqual(list(ai.stream_chat(MESSAGES,profile="quality")),["Hello ","there."])
            ensure.assert_called_once();idle.assert_called_once();stop.assert_not_called();self.assertFalse(ai._operation.locked())
        with patch.object(ai,"_ensure_server",return_value=fake),patch.object(ai,"_read_sse",side_effect=self.producer),patch.object(ai,"_schedule_idle") as idle,patch.object(ai,"_stop_server") as stop:
            cancelled=threading.Event();it=ai.stream_chat(MESSAGES,cancel_event=cancelled);self.assertEqual(next(it),"Hello ");cancelled.set();self.assertEqual(list(it),[])
            stop.assert_called_once();idle.assert_not_called();self.assertFalse(ai._operation.locked())
        with patch.object(ai,"_ensure_server",return_value=fake),patch.object(ai,"_read_sse",side_effect=self.producer),patch.object(ai,"_stop_server") as stop:
            it=ai.stream_chat(MESSAGES);next(it);it.close();stop.assert_called_once();self.assertFalse(ai._operation.locked())

    def test_failed_or_empty_stream_does_not_fake_success(self):
        def failed(server,messages,max_tokens,temp,q,stop,json_mode=False):q.put(("error",ai.LocalAIError("fixture failure")))
        with patch.object(ai,"_ensure_server",return_value=object()),patch.object(ai,"_read_sse",side_effect=failed),patch.object(ai,"_stop_server") as stop:
            with self.assertRaises(ai.LocalAIError):list(ai.stream_chat(MESSAGES))
            stop.assert_called_once();self.assertFalse(ai._operation.locked())
        def empty(server,messages,max_tokens,temp,q,stop,json_mode=False):q.put(("done",None))
        with patch.object(ai,"_ensure_server",return_value=object()),patch.object(ai,"_read_sse",side_effect=empty),patch.object(ai,"_schedule_idle"):
            with self.assertRaises(ai.LocalAIError):list(ai.stream_chat(MESSAGES))

    def test_warmup_result_and_no_fallback(self):
        state={"profiles":{"quality":{"ready":False},"fast":{"ready":True}}}
        with patch.object(ai,"_ensure_server",return_value=object()) as ensure,patch.object(ai,"_schedule_idle"),patch.object(ai,"local_ai_status",return_value=state):
            result=ai.warmup("fast");self.assertTrue(result["ok"]);self.assertEqual(result["profile"],"fast");ensure.assert_called_once_with("fast")
        with patch.object(ai,"_ensure_server",side_effect=ai.LocalAIUnavailable("missing")) as ensure,patch.object(ai,"_schedule_idle"):
            with self.assertRaises(ai.LocalAIUnavailable):ai.warmup("quality")
            ensure.assert_called_once_with("quality");self.assertFalse(ai._operation.locked())

    def test_idle_unload_and_host_lock(self):
        event=threading.Event();server=SimpleNamespace(ready=True,last_use=0)
        with patch.object(ai,"_server",server),patch.object(ai,"IDLE_SECONDS",.12),patch.object(ai,"_stop_server",side_effect=event.set):
            ai._schedule_idle();self.assertTrue(event.wait(1));ai._cancel_timer()
        with tempfile.TemporaryDirectory() as tmp:
            base=Path(tmp);root=base/"local_ai";state=root/"state";root.mkdir()
            with patch.object(ai,"BASE_DIR",base),patch.object(ai,"AI_ROOT",root),patch.object(ai,"STATE_DIR",state):
                first=ai._InstanceLock().acquire()
                try:
                    with self.assertRaises(ai.LocalAIBusy):ai._InstanceLock().acquire()
                finally:first.close()
                second=ai._InstanceLock().acquire();second.close()

    def test_model_start_requires_alias_and_http_auth(self):
        fake=SimpleNamespace(alias="fixture-alias",process=SimpleNamespace(poll=lambda:None))
        responses=[(200,b"{}"),(200,b'{"data":[{"id":"fixture-alias"}]}'),(401,b"{}")]
        with patch.object(ai,"_small_http",side_effect=responses) as http:
            ai._wait_ready(fake,time.monotonic()+1,None);self.assertEqual(http.call_count,3)
            self.assertEqual(http.call_args.kwargs["authorized"],False)
        responses[-1]=(400,b"{}")
        with patch.object(ai,"_small_http",side_effect=responses):
            with self.assertRaises(ai.LocalAIUnavailable):ai._wait_ready(fake,time.monotonic()+1,None)


class SSEFixtureTests(unittest.TestCase):
    def fixture(self,events:list[bytes],json_mode=False):
        observed=[]
        class Handler(BaseHTTPRequestHandler):
            def log_message(self,*args):pass
            def do_POST(self):
                data=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
                observed.append((self.path,self.headers.get('Authorization'),data))
                self.send_response(200);self.send_header('Content-Type','text/event-stream; charset=utf-8');self.send_header('Connection','close');self.end_headers()
                try:
                    for event in events:self.wfile.write(event);self.wfile.flush()
                except OSError:pass
        http=ThreadingHTTPServer(('127.0.0.1',0),Handler)
        thread=threading.Thread(target=http.serve_forever,daemon=True);thread.start()
        fake=SimpleNamespace(port=http.server_address[1],token='test-secret',alias='test-local')
        try:
            q=queue.Queue(maxsize=32);ai._read_sse(fake,MESSAGES,96,.45,q,threading.Event(),json_mode);results=[]
            while not q.empty():results.append(q.get_nowait())
            return results,observed
        finally:http.shutdown();http.server_close();thread.join(1)

    def test_actual_loopback_sse_content_only(self):
        def event(delta):return b'data: '+json.dumps({'choices':[{'delta':delta}]}).encode()+b'\n\n'
        results,observed=self.fixture([event({'role':'assistant','reasoning_content':'hidden'}),event({'content':'Bonjour ','reasoning_content':'hidden'}),event({'tool_calls':[{'name':'not_executed'}]}),event({'content':'\u00e0 vous!'}),b'data: [DONE]\n\n'])
        self.assertEqual(results, [('content','Bonjour '),('content','\u00e0 vous!'),('done',None)])
        path,key,body=observed[0];self.assertEqual(path,'/v1/chat/completions');self.assertEqual(key,'Bearer test-secret');self.assertFalse(body['cache_prompt']);self.assertFalse(body['chat_template_kwargs']['enable_thinking']);self.assertNotIn('tools',body);self.assertNotIn('response_format',body)

    def test_json_mode_uses_fixed_object_constraint_only(self):
        event=b'data: '+json.dumps({'choices':[{'delta':{'content':'{\"ok\":true}'}}]}).encode()+b'\n\n'
        _,observed=self.fixture([event,b'data: [DONE]\n\n'],json_mode=True)
        self.assertEqual(observed[0][2]['response_format'],{'type':'json_object'})
        self.assertNotIn('tools',observed[0][2])
        for value in (1,0,'true',None,{'type':'json_object'}):
            with self.assertRaises(ValueError):list(ai.stream_chat(MESSAGES,json_mode=value))

    def test_malformed_and_oversize_stream_fails(self):
        for payload in ([b'data: invalid-json\n\n'],[b'data: '+b'x'*(ai.MAX_SSE_LINE+1)+b'\n'],[b'event: ping\n\n']):
            results,_=self.fixture(payload);self.assertEqual(results[-1][0],'error');self.assertIsInstance(results[-1][1],ai.LocalAIError)


class InstallerTests(unittest.TestCase):
    def test_fixed_source_redirects_only(self):
        profile=ai.PROFILES['quality'];runtime=ai.MANIFEST['runtimes']['windows-x64']
        self.assertTrue(setup.allowed_url(profile['url'],profile));self.assertTrue(setup.allowed_url('https://us.aws.cdn.hf.co/xet/path?signature=signed',profile));self.assertTrue(setup.allowed_url('https://release-assets.githubusercontent.com/path?token=signed',runtime))
        for url in ('http://huggingface.co/path','https://huggingface.co/other/path','https://evil.example/x?sig=1','https://user@us.aws.cdn.hf.co/path?sig=1','https://us.aws.cdn.hf.co:123/path?sig=1'):
            self.assertFalse(setup.allowed_url(url,profile),url)
    def test_exact_runtime_zip_and_unsafe_entries(self):
        def spec_for(zip_path):return {'size':zip_path.stat().st_size,'sha256':hashlib.sha256(zip_path.read_bytes()).hexdigest(),'files':[{'name':'llama-server.exe','size':4,'sha256':hashlib.sha256(b'test').hexdigest()}]}
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);archive=root/'good.zip';stage=root/'stage';stage.mkdir()
            with zipfile.ZipFile(archive,'w') as z:z.writestr('llama-server.exe',b'test')
            setup.extract_runtime(archive,stage,spec_for(archive));self.assertEqual((stage/'llama-server.exe').read_bytes(),b'test')
            for i,bad in enumerate(('../escape','/absolute','CON.txt','llama-server.EXE','dir/file')):
                archive=root/f'bad{i}.zip';stage=root/f'stage{i}';stage.mkdir()
                with zipfile.ZipFile(archive,'w') as z:z.writestr('llama-server.exe',b'test');z.writestr(bad,b'x')
                with self.assertRaises(setup.SetupError,msg=bad):setup.extract_runtime(archive,stage,spec_for(archive))
                self.assertEqual(list(stage.iterdir()),[])
            archive=root/'symlink.zip';stage=root/'link-stage';stage.mkdir()
            link=zipfile.ZipInfo('link.dll');link.create_system=3;link.external_attr=(stat.S_IFLNK|0o777)<<16
            with zipfile.ZipFile(archive,'w') as z:z.writestr('llama-server.exe',b'test');z.writestr(link,b'elsewhere')
            with self.assertRaises(setup.SetupError):setup.extract_runtime(archive,stage,spec_for(archive))

    def test_linux_tar_flattens_pinned_internal_aliases_and_rejects_escape(self):
        def make_tar(path,link):
            with tarfile.open(path,"w:gz") as z:
                root=tarfile.TarInfo("runtime-root");root.type=tarfile.DIRTYPE;z.addfile(root)
                for name,data in (("llama-server",b"exe"),("libfoo.so.1",b"library")):
                    item=tarfile.TarInfo("runtime-root/"+name);item.size=len(data);z.addfile(item,io.BytesIO(data))
                alias=tarfile.TarInfo("runtime-root/libfoo.so");alias.type=tarfile.SYMTYPE;alias.linkname=link;z.addfile(alias)
        def spec_for(path):
            return {"archiveFormat":"tar.gz","archiveRoot":"runtime-root","size":path.stat().st_size,"sha256":hashlib.sha256(path.read_bytes()).hexdigest(),
                    "files":[{"name":name,"archivePath":"runtime-root/"+name,"size":len(data),"sha256":hashlib.sha256(data).hexdigest(),"executable":executable}
                             for name,data,executable in (("llama-server",b"exe",True),("libfoo.so.1",b"library",False),("libfoo.so",b"library",False))]}
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);archive=root/"good.tar.gz";stage=root/"good";stage.mkdir();make_tar(archive,"libfoo.so.1")
            setup.extract_runtime(archive,stage,spec_for(archive));self.assertEqual((stage/"libfoo.so").read_bytes(),b"library");self.assertFalse((stage/"libfoo.so").is_symlink())
            if ai.os.name!="nt":self.assertTrue(ai.os.access(stage/"llama-server",ai.os.X_OK))
            for i,link in enumerate(("../escape","/absolute","libfoo.so","missing.so")):
                archive=root/f"bad{i}.tar.gz";stage=root/f"bad{i}";stage.mkdir();make_tar(archive,link)
                with self.assertRaises(setup.SetupError,msg=link):setup.extract_runtime(archive,stage,spec_for(archive))
                self.assertEqual(list(stage.iterdir()),[])

if __name__=='__main__':unittest.main()
