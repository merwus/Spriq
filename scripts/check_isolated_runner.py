"""Opt-in end-to-end isolated native runner smoke with only trusted fixed source.
Requires explicit admin setup in CODE_RUNNER.md. No install or pull is performed.
Use --require-all to fail if any of the four native languages is unavailable.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend"))
import code_runner as runner

GOOD={
    "go":'package main\nimport "fmt"\nfunc main(){fmt.Println(42)}',
    "rust":'fn main(){println!("42");}',
    "cpp":'#include <iostream>\nint main(){std::cout << 42 << "\\n";}',
    "java":'public class Main {public static void main(String[] args){System.out.println(42);}}',
}
BAD={"go":"package main\nfunc main(){???}","rust":"fn main(){ ??? }","cpp":"int main(){ ??? }","java":"public class Main { public static void main(String[] args) { ??? } }"}


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--require-all",action="store_true");args=parser.parse_args()
    caps=runner.get_capabilities()["languages"]
    report={};failed=[]
    for lang in runner.NATIVE_LANGUAGES:
        if not caps[lang]["available"]:
            report[lang]={"skipped":True,"reason":caps[lang]["reason"]}
            if args.require_all:failed.append(lang)
            continue
        try:
            valid=runner.execute_plan(runner.plan_run(lang,runner.single_file(lang,GOOD[lang]),"run"))
            bad=runner.execute_plan(runner.plan_run(lang,runner.single_file(lang,BAD[lang]),"compile"))
            assert valid["verified"] and valid["exitCode"]==0 and valid["stdout"].strip()=="42",valid
            assert bad["available"] and not bad["verified"] and bad["exitCode"] not in (0,None),bad
            report[lang]={"passed":True,"stdout":valid["stdout"].strip(),"durationMs":valid["durationMs"],"invalidSourceRejected":True}
        except Exception as exc:
            report[lang]={"passed":False,"error":str(exc)[:400]};failed.append(lang)
    print(json.dumps(report,indent=2,ensure_ascii=True))
    checked=sum(row.get("passed") is True for row in report.values())
    print(f"Actual isolated toolchains verified: {checked}/4. Skipped capabilities are not successes.")
    if failed:return 1
    return 0


if __name__=="__main__":raise SystemExit(main())
