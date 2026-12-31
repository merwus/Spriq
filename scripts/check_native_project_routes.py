"""Compile/run only the trusted authored native project reference fixtures.

Does not use user snapshots, production DB, networking or the API host runner.
Use --require-all to fail if a native toolchain is absent. Each of 140 authored
milestones is compiled separately and both inputs compared against exact stdout.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time

ROOT=Path(__file__).resolve().parents[1]
NODE_SCRIPT="""import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){try{return n(s,c);}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND'&&s.startsWith('.'))return n(s+'.ts',c);throw e;}}});
const {NATIVE_PROJECT_ROUTES}=await import('./src/data/projectRoutes/native.ts');
process.stdout.write(JSON.stringify(NATIVE_PROJECT_ROUTES));"""


def compiler(lang):
    if lang=='go':return (shutil.which('go'),)
    if lang=='rust':return (shutil.which('rustc'),)
    if lang=='cpp':return (shutil.which('g++') or shutil.which('clang++'),)
    home=os.environ.get('JAVA_HOME')
    if home:
        java=Path(home)/'bin'/('java.exe' if os.name=='nt' else 'java');javac=Path(home)/'bin'/('javac.exe' if os.name=='nt' else 'javac')
        if java.is_file() and javac.is_file():return (str(javac),str(java))
    return (shutil.which('javac'),shutil.which('java'))


def exec_cmd(args,cwd,env,stdin=b'',timeout=60):
    proc=subprocess.run([str(x) for x in args],cwd=cwd,env=env,input=stdin,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout,check=False)
    return proc.returncode,proc.stdout.decode('utf-8',errors='replace').strip().replace('\r\n','\n'),proc.stderr.decode('utf-8',errors='replace')


def check_lang(lang,plans,root,starter_check):
    tools=compiler(lang)
    if not all(tools):return {'lang':lang,'skipped':True,'reason':'compiler not installed/on PATH','milestones':0,'cases':0}
    work=root/lang;work.mkdir()
    env=os.environ.copy();env.update({'GOPROXY':'off','GOSUMDB':'off','GOTOOLCHAIN':'local','CGO_ENABLED':'0','GO111MODULE':'off','GOWORK':'off','GOENV':'off','GOTELEMETRY':'off','GOCACHE':str(work/'go-cache'),'GOPATH':str(work/'gopath')});env.pop('GOFLAGS',None)
    for key in ('CLASSPATH','JAVA_TOOL_OPTIONS','JDK_JAVA_OPTIONS','_JAVA_OPTIONS'):env.pop(key,None)
    count=0;cases=0;starter_count=0;failures=[];start=time.monotonic()
    for plan in plans:
        for stage in plan['milestones']:
            index=plan['milestones'].index(stage)+1
            stage_dir=work/plan['projectId']/str(index);stage_dir.mkdir(parents=True)
            path=stage_dir/stage['path'];binary=stage_dir/('app.exe' if os.name=='nt' else 'app')
            if lang=='go':build=[tools[0],'build','-p','2','-o',binary,path];run=[binary]
            elif lang=='rust':build=[tools[0],'--edition=2021',path,'-o',binary];run=[binary]
            elif lang=='cpp':build=[tools[0],'-std=c++17','-O0',path,'-o',binary];run=[binary]
            else:build=[tools[0],'-encoding','UTF-8','--release','17','-proc:none','-d',stage_dir,path];run=[tools[1],'-cp',stage_dir,'Main']
            path.write_text(stage['reference'],encoding='utf-8')
            code,stdout,stderr=exec_cmd(build,stage_dir,env,timeout=120)
            label=stage['id']
            if code!=0:
                failures.append({'stage':label,'compile':stderr[:1200] or stdout[:1200]});continue
            count+=1
            for fixture in stage['inputCases']:
                code,out,err=exec_cmd(run,stage_dir,env,fixture['input'].encode('utf-8'),15)
                expected=fixture['expectedOutput'].strip().replace('\r\n','\n')
                if code!=0 or out!=expected:failures.append({'stage':label,'case':fixture['name'],'expected':expected,'actual':out,'stderr':err[:500],'exit':code})
                else:cases+=1
            # A final starter is allowed to be incomplete but must not pass the
            # real independent fixtures. All earlier target functions are TODO.
            if starter_check and index==len(plan['milestones']):
                path.write_text(stage['starter'],encoding='utf-8')
                code,_,err=exec_cmd(build,stage_dir,env,timeout=120)
                if code!=0:failures.append({'stage':label,'starter_compile':err[:1200]});continue
                fixture=stage['inputCases'][0];code,out,_=exec_cmd(run,stage_dir,env,fixture['input'].encode('utf-8'),15)
                if code==0 and out==fixture['expectedOutput'].strip():failures.append({'stage':label,'starter':'Unexpected verified output'})
                else:starter_count+=1
        print(lang,plan['projectId'],'checked',flush=True)
    return {'lang':lang,'milestones':count,'cases':cases,'starterCount':starter_count,'seconds':round(time.monotonic()-start,2),'failures':failures}


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--require-all',action='store_true');parser.add_argument('--no-starter-check',action='store_true');parser.add_argument('--languages',nargs='+',choices=['go','rust','cpp','java'],default=['go','rust','cpp','java']);args=parser.parse_args()
    result=subprocess.run(['node','--input-type=module'],input=NODE_SCRIPT.encode(),cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True,timeout=30)
    plans=json.loads(result.stdout.decode('utf-8'))
    assert len(plans)==20 and len({p['projectId'] for p in plans})==20
    assert all(len(p['milestones'])==7 for p in plans)
    # Use only a newly allocated temporary directory owned by this invocation.
    with tempfile.TemporaryDirectory(prefix='.native-project-fixtures-',dir=ROOT) as temp:
        root=Path(temp).resolve();assert root.parent==ROOT and root.name.startswith('.native-project-fixtures-')
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            results=list(pool.map(lambda lang:check_lang(lang,[p for p in plans if p['langId']==lang],root,not args.no_starter_check),args.languages))
    print(json.dumps(results,indent=2,ensure_ascii=True),flush=True)
    if any(v.get('failures') for v in results) or (args.require_all and any(v.get('skipped') for v in results)):return 1
    return 0


if __name__=='__main__':raise SystemExit(main())