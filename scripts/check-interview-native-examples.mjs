// Developer-only smoke test of eight trusted, repository-authored reference
// functions against fixed cases. No learner input, service, network or live API.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { IT_NATIVE_SPECIALIZATIONS as tracks } from '../src/data/interviewSpecializationsNative.ts';

const dir=mkdtempSync(join(tmpdir(),'spriq-interview-refs-'));
const env={...process.env,GOPROXY:'off',GOSUMDB:'off',GOTOOLCHAIN:'local',CGO_ENABLED:'0',GO111MODULE:'off',GOWORK:'off',GOENV:'off',GOTELEMETRY:'off'};
const probe=(command,args,pattern)=>{const r=spawnSync(command,args,{cwd:dir,env,encoding:'utf8',timeout:10000});return r.status===0&&pattern.test(r.stdout+r.stderr);};
function run(cmd,args){
  const r=spawnSync(cmd,args,{cwd:dir,env,encoding:'utf8',timeout:120000});
  assert.equal(r.status,0,cmd+' '+args.join(' ')+'\n'+(r.error??'')+r.stderr+r.stdout);
}
function ref(id){
  const text=tracks.flatMap(t=>t.questions).find(q=>q.id===id)?.modelAnswer;
  assert.ok(text&&text.includes('}. '),id);
  return text.slice(0,text.indexOf('}. ')+1);
}
let passed=0;
try {
  if(probe('go',['version'],/go version go/)){
    const source='package main\nimport "reflect"\n'+ref('it_go_first')+'\n'+ref('it_go_dedup')+`
func main(){
 for _,t:=range []struct{xs []int; n int; ok bool}{
 {nil,0,false},{[]int{1,3},0,false},{[]int{1,0,2},0,true},{[]int{-4,2},-4,true},{[]int{2},2,true},
 } { n,ok:=firstEven(t.xs); if n!=t.n || ok!=t.ok {panic("firstEven")} }
 for _,t:=range []struct{xs,want []string}{
 {nil,nil},{[]string{"b","a","b"},[]string{"b","a"}},{[]string{""},[]string{""}},{[]string{"a","a"},[]string{"a"}},{[]string{"b","c","a"},[]string{"b","c","a"}},
 } {before:=append([]string(nil),t.xs...); got:=stableUnique(t.xs); if len(got)!=len(t.want) || (len(got)>0&&!reflect.DeepEqual(got,t.want)) || !reflect.DeepEqual(before,t.xs) {panic("stableUnique")} }
}`;
    writeFileSync(join(dir,'examples.go'),source);run('go',['run','-p=2','examples.go']);console.log('PASS Go: 2 reference functions / 10 cases');passed++;
  }else console.log('SKIP Go: Go compiler not found');
  if(probe('rustc',['--version'],/rustc /)){
    writeFileSync(join(dir,'examples.rs'),ref('it_rust_last_nonempty')+'\n'+ref('it_rust_groups')+`
fn main() {
 for (xs,want) in [(vec![],None),(vec![""],None),(vec!["a"," "],Some(" ")),(vec!["a",""],Some("a")),(vec!["ё","д"],Some("д"))] {
   let data:Vec<_>=xs.into_iter().map(str::to_string).collect(); assert_eq!(last_nonempty(&data),want);
 }
 for (xs,want) in [(vec![],None),(vec![2],None),(vec![9,3,3,9,9],Some(3)),(vec![0,0],Some(0)),(vec![3,4,5],None)] {
   assert_eq!(first_duplicate(&xs),want);
 }
}`);
    const exe=join(dir,process.platform==='win32'?'rcheck.exe':'rcheck');run('rustc',['--edition=2021','examples.rs','-o',exe]);run(exe,[]);console.log('PASS Rust: 2 reference functions / 10 cases');passed++;
  }else console.log('SKIP Rust: rustc not found');
  if(probe('g++',['--version'],/g\+\+/)){
    writeFileSync(join(dir,'examples.cpp'),'#include <vector>\n#include <optional>\n#include <algorithm>\n#include <cassert>\n'+ref('it_cpp_first_neg')+'\n'+ref('it_cpp_runs')+`
int main() {
 assert(!first_negative({}));assert(!first_negative({0,1}));assert(first_negative({0,-1,-8})==-1);assert(first_negative({-3})==-3);assert(first_negative({1,1,-2})==-2);
 assert(longest_run({})==0);assert(longest_run({7})==1);assert(longest_run({1,1,2,2,2})==3);assert(longest_run({0,0,1,0})==2);assert(longest_run({-1,-1,-1})==3);
}`);
    const exe=join(dir,process.platform==='win32'?'ccheck.exe':'ccheck');run('g++',['-std=c++17','-Wall','-Wextra','-pedantic','examples.cpp','-o',exe]);run(exe,[]);console.log('PASS C++: 2 reference functions / 10 cases');passed++;
  }else console.log('SKIP C++: g++ not found');
  if(probe('java',['-m','jdk.compiler/com.sun.tools.javac.Main','-version'],/javac /)){
    writeFileSync(join(dir,'RefCheck.java'),'import java.util.*;\nclass RefCheck {\n'+ref('it_java_lastindex')+'\n'+ref('it_java_frequencies')+`
  static void count(List<String> xs, List<String> keys, Map<String,Integer> expected) { var actual=counts(xs); assert actual.equals(expected); assert new ArrayList<>(actual.keySet()).equals(keys); }
  public static void main(String[] args) {
    assert lastIndex(new int[]{},1)==-1; assert lastIndex(new int[]{7},7)==0; assert lastIndex(new int[]{7,2,7},7)==2;
    assert lastIndex(new int[]{0,2},1)==-1; assert lastIndex(new int[]{-1,-1},-1)==1;
    count(List.of(),List.of(), Map.of()); count(List.of(""),List.of(),Map.of()); count(List.of(" "),List.of(" "),Map.of(" ",1));
    count(List.of("z","a","z",""),List.of("z","a"),Map.of("z",2,"a",1)); count(List.of("t","t","t"), List.of("t"),Map.of("t",3));
  }}`);
    run('java',['-m','jdk.compiler/com.sun.tools.javac.Main','-source','17','-target','17','-encoding','UTF-8','-proc:none','RefCheck.java']);
    run('java',['-ea','-cp',dir,'RefCheck']);console.log('PASS Java: 2 reference methods / 10 cases');passed++;
  }else console.log('SKIP Java: JDK compiler module not found');
  if(!passed) { console.error('No compiler available: no reference code was executed.');process.exitCode=2; }
}finally{rmSync(dir,{recursive:true,force:true});}
