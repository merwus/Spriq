# Native project routes — working offline learning MVPs

Twenty stable project selections (five each in Go, Rust, C++ and Java) now have seven cumulative runnable stages. All 140 stages carry explicit TODO scaffolds, a complete reference revision, two independent stdin fixtures and their full expected stdout. The starter does not contain solved previous milestones: the learning workspace continues the learner's own prior snapshot. Each native language has 32 curriculum topics; across twenty variants there are 390 direct topic links and 250 explicit optional technical implementations. No mandatory external dependencies, networking, package download, external payment, database service or fake production-grade service is required. HTTP, gRPC, Kafka, ORM, SQLx, OpenGL and real external notifications are clearly optional extensions.

## Reproducible tests

From the repository root, Node runs the fast structure tests without compiling native programs:

```text
node --test tests/native-project-routes.test.mjs
```

The explicit developer smoke compiles only the trusted authored references, never a learner/user snapshot or API-submitted code:

```text
python -B scripts/check_native_project_routes.py
python -B scripts/check_native_project_routes.py --languages go java
python -B scripts/check_native_project_routes.py --require-all
```

`--require-all` fails if a compiler is unavailable. The default prints which languages were skipped (a skip is not a pass). It uses an isolated temporary directory for each stage, offline Go settings, Java 17 source compatibility, C++17 and Rust 2021. It executes each successfully compiled reference with both inputs; it also checks the final TODO starter for every project compiles but does not pass its example. No production user-code host runner is enabled. Browser JavaScript/Python/SQL paths and the separately configured native container API are unaffected.

## Verified results (31 December 2026)

| Language | Actual compiler/platform | Reference compiles | Exact stdin/stdout tests | Final TODO negative checks |
|---|---|---:|---:|---:|
| Go | Go 1.26.0, Windows Honor | 35/35 | 70/70 | 5/5 |
| Java | JDK 27, `javac --release 17`, Windows Honor | 35/35 | 70/70 | 5/5 |
| C++ | GCC 14.2.0, isolated Linux cloud workspace | 35/35 | 70/70 | 5/5 |
| Rust | Rust 1.85.1, isolated Linux cloud workspace | 35/35 | 70/70 | 5/5 |
| **Total** | Trusted authored source only | **140/140** | **280/280** | **20/20** |

The Windows machine has no usable Docker, GCC or Rust production toolchain. GCC was provided on the connected cloud computer. Rust was tested with temporary official `rustc`/`rust-std` 1.85.1 distributions in a disposable cloud scratch directory (both published SHA-256 digests verified; no installer executed or system PATH changed). Only the authored Rust/C++ source and fixture contracts were transferred to that temporary environment. Compiler archives and fixture work directories were removed after tests. This verification does not imply the optional isolated native execution API is available on the learner's machine; see [CODE_RUNNER.md](CODE_RUNNER.md) for deployment and isolated capability checks.