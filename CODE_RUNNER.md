# Native code runner (Go, Rust, C++, Java)

## Current SPRIQ installation

Native execution is **disabled by default**. Host Go 1.26.0 and Java/JDK 27 can compile the fixed trusted diagnostic programs; that does not make them a safe sandbox for students' programs. On Windows Honor, the Oracle PATH `java`/`javac` launchers returned `0xC0000409`, but the actual `%JAVA_HOME%\bin\java.exe` and `javac.exe` succeeded. Docker is not installed, WSL has no installed Linux distribution, and `g++`/`rustc` are unavailable on PATH. Consequently the API reports `available:false` for all four native languages on this machine as shipped. The learner can export their standalone files/project, compile in their own IDE, and explicitly self-review (not automatically verified mastery). Python/TypeScript/JavaScript/SQL continue to use their browser sandbox.

`SPRIQ_ALLOW_UNSAFE_LOCAL_EXEC` is obsolete and ignored, even when set to `true`. There is no backend host execution fallback. Do **not** make arbitrary learner code run directly through Java, Go, Python, a compiler, shell or WSL on the API host.

## Optional operator setup (not performed automatically)

For an operator with an appropriately isolated development/server machine, use a **local Linux Docker daemon**. Linux must be rootless Docker with working cgroup CPU, memory, swap and PID limits, and seccomp. Windows may use local Docker Desktop's Linux VM (not Windows containers). A local socket is mandatory: `/run/user/<uid>/docker.sock` by default on Linux, `npipe:////./pipe/docker_engine` on Windows. Remote Docker hosts/contexts and rootful Linux Docker are not accepted. The API process must have access to the selected local daemon socket; do not make that socket publicly accessible.

Official image examples (Debian/Ubuntu variant for GNU tar/coreutils/timeout):

| Language | Operator-selected image tag | Environment variable |
|---|---|---|
| Go | [`golang:1.26-bookworm`](https://hub.docker.com/_/golang) | `SPRIQ_RUNNER_GO_IMAGE` |
| Rust | [`rust:1-bookworm`](https://hub.docker.com/_/rust) | `SPRIQ_RUNNER_RUST_IMAGE` |
| C++ | [`gcc:13-bookworm`](https://hub.docker.com/_/gcc) | `SPRIQ_RUNNER_CPP_IMAGE` |
| Java | [`eclipse-temurin:21-jdk-jammy`](https://hub.docker.com/_/eclipse-temurin) | `SPRIQ_RUNNER_JAVA_IMAGE` |

Review publisher, architecture, tool versions, vulnerabilities and licensing before installing. Tags move: select a reviewed exact image and pin its full **local image ID** `sha256:<64 lowercase hex characters>`, not a tag or registry manifest digest. These example commands are an explicit one-time operation by the administrator, not an instruction to install on Honor now. No request can trigger a pull, select another image, or pass Docker flags.

Linux rootless example, from a shell attached to the appropriate local daemon:

```sh
export DOCKER_HOST="unix:///run/user/$(id -u)/docker.sock"
docker info
# Explicit operator downloads (review the official publisher's selected tags first).
docker pull golang:1.26-bookworm
docker pull rust:1-bookworm
docker pull gcc:13-bookworm
docker pull eclipse-temurin:21-jdk-jammy
export SPRIQ_RUNNER_GO_IMAGE="$(docker image inspect --format '{{.Id}}' golang:1.26-bookworm)"
export SPRIQ_RUNNER_RUST_IMAGE="$(docker image inspect --format '{{.Id}}' rust:1-bookworm)"
export SPRIQ_RUNNER_CPP_IMAGE="$(docker image inspect --format '{{.Id}}' gcc:13-bookworm)"
export SPRIQ_RUNNER_JAVA_IMAGE="$(docker image inspect --format '{{.Id}}' eclipse-temurin:21-jdk-jammy)"
export SPRIQ_RUNNER_DOCKER_SOCKET="/run/user/$(id -u)/docker.sock"
export SPRIQ_ISOLATED_RUNNER=true
python -B scripts/check_isolated_runner.py --require-all
# Only after the smoke succeeds, start the actual backend in this environment.
cd backend
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Windows example **only after the operator has separately installed and configured Linux Docker Desktop** (not done on Honor):

```powershell
$dockerHost = 'npipe:////./pipe/docker_engine'
docker --host $dockerHost info
docker --host $dockerHost pull golang:1.26-bookworm
docker --host $dockerHost pull rust:1-bookworm
docker --host $dockerHost pull gcc:13-bookworm
docker --host $dockerHost pull eclipse-temurin:21-jdk-jammy
$env:SPRIQ_RUNNER_GO_IMAGE = (docker --host $dockerHost image inspect --format '{{.Id}}' golang:1.26-bookworm).Trim()
$env:SPRIQ_RUNNER_RUST_IMAGE = (docker --host $dockerHost image inspect --format '{{.Id}}' rust:1-bookworm).Trim()
$env:SPRIQ_RUNNER_CPP_IMAGE = (docker --host $dockerHost image inspect --format '{{.Id}}' gcc:13-bookworm).Trim()
$env:SPRIQ_RUNNER_JAVA_IMAGE = (docker --host $dockerHost image inspect --format '{{.Id}}' eclipse-temurin:21-jdk-jammy).Trim()
$env:SPRIQ_ISOLATED_RUNNER = 'true'
python -B scripts/check_isolated_runner.py --require-all
# After the smoke succeeds, start the backend from the same environment.
Set-Location backend
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

Set only the language variables you intend to support; all others stay unavailable. Save the actual IDs and reviewed image metadata in operator deployment configuration, never a public request. Images with Docker `VOLUME` declarations, wrong OS, missing IDs or a failed isolation/compiler probe are rejected. The runner always uses `--pull=never`; replacing a tag elsewhere will not replace the pinned local image. Restart after config changes. A trusted synthetic smoke runs a correct 42-output program and a deliberately invalid program for each configured language. It prints SKIP for missing engines; `--require-all` fails if any language cannot genuinely run. On Honor `--require-all` is expected to fail, not run the host compilers.

## API and evaluation semantics

* `GET /api/code/capabilities`: per language `available`, `compile`, `run`, `engine`, `reason`, plus input/output/time limits. Availability means the configured local engine/image/compiler probe passed; a real run still needs to succeed. Capabilities are cached briefly to avoid repeated daemon probes.
* `POST /api/code/run`: JSON `{ "lang":"go", "code":"package main\nfunc main(){println(42)}", "action":"run", "stdin":"" }`. Actions `compile` or `run`; default `run`. Used for independent lessons, not a general shell or package manager. Client validates the real output against its expected result. The request accepts no flags, image, paths, command or expected answer.
* `POST /api/project/compile`: authenticated, JSON `{ "lang":"java", "files":[{"path":"Main.java","code":"..."}], "action":"compile" }`. Optional `entryPath`, `entryClass` (Java) and `stdin`. Old fields `status`, `engine`, `durationMs`, `stdout`, `stderr`, `symbols` remain; added `available`, `ok`, `verified`, `exitCode`, `reason`, `action`, `timedOut`, `truncated`. `status:ok` requires actual compiler/runtime success; `warn` is unverified/unavailable. Browser languages get only path validation (and Python AST syntax), never a fake successful build. Native compile-only verifies compilation, not learner task acceptance. Run sends actual stdout/stderr and exit status; pass grading requires the expected behavior and, where applicable, the checks in the curriculum.
* Legacy `POST /api/code/check` is reference comparison only, always `passed:false`, `verified:false`, `manualReviewAvailable:true`, `matchesReference` for exact trimmed case-sensitive text. A text match does not establish program behavior. Explicit self-review is a separate learner state; it must not be recorded as executable verification.
* Invalid requests return 422 or 413; unsupported content types 415; cross-origin submissions 403; busy executor 503 or rate limit 429. Response is `no-store`. Unavailable is a normal result with `ok:false`, `verified:false`, `exitCode:null`, not a fake pass. Nonzero process exit, timeout, output truncation or daemon errors are never verified successes.

### Supported project shape

Go uses `go build` with `GOTOOLCHAIN=local`, `GOPROXY=off`, `GOENV=off`, `CGO_ENABLED=0`; coherent projects may have a single submitted `go.mod`, otherwise files must share a directory. Only dependencies already accessible in the sandbox can build; no dependency downloads. Rust uses `rustc --edition=2021` with an entry point and ordinary module files, not arbitrary Cargo build/install scripts. C++ compiles and links all submitted `.cpp`/`.cc`/`.cxx`/`.c++` sources using C++17; duplicate `main` or unresolved symbols fail. Java compiles all submitted `.java` sources with `javac -proc:none` and a private classpath, runs a selected class with `main`. For ambiguous multi-source runtime requests pass `entryPath`/Java `entryClass`; independent tutorial stage snapshots should be checked separately, not passed off as one deployable application. The runner is intentionally standard-library focused, not arbitrary third-party framework/dependency support.

### Isolation and limits

Only trusted local images, fixed compiler scripts, fixed argv flags; `--network=none`, `--read-only`, `--cap-drop=ALL`, `no-new-privileges`, UID/GID 65534, isolated IPC, no published ports, no host mounts, no Docker socket in container. The API constructs a tar archive of validated UTF-8 files and stdin in memory; no learner-supplied zip/tar is extracted. Portable relative ASCII filenames only, ≤240 characters, ≤16 components, rejects traversal/absolute paths, device names, duplicates and case/file-directory collisions. Maximum 80 files, 200 kB each, 1 MB aggregate, 64 KiB stdin and 2.2 MB JSON body. Temporary writable storage exists only as bounded tmpfs; 1 GiB memory with no additional swap, 1.5 CPUs, 128 processes, bounded file descriptors/size, no persistent logs. Combined returned UTF-8 stdout/stderr ≤64 KiB. Host wall deadline 35 s plus bounded cleanup; container-side timeout is shorter. Output overflow or timeout triggers removal of only that UUID-named container. One native execution at a time per API process; bounded per-client request rates. First-time capability probes may take longer than usual and are not learner execution.

This is defense in depth, **not an absolute security guarantee or a hardened public multi-tenant code-execution service**. Docker shares a Linux kernel; container/daemon vulnerabilities, resource limits or operational mistakes can undermine isolation. Keep daemon/OS/images patched, deploy on a separate dedicated machine/VM without valuable secrets, authenticate/rate-limit public deployments, review cgroup/namespace settings and use an additional hardened VM/sandbox boundary for adversarial multi-user traffic. Do not mount the application's repository, user data or Docker socket in execution containers. Do not disable resource/security checks merely to make a capability appear available. If a local daemon becomes unreachable, the container-side timeout is a secondary safeguard and the API refuses to verify the result.

## Tests

```sh
python -B -m unittest discover -s tests -p test_code_runner.py -v
# Trusted fixed host-source-only diagnostic, explicitly run by an operator:
python -B scripts/check_native_toolchains.py
# Actual isolated engines (never performs setup or downloads):
python -B scripts/check_isolated_runner.py --require-all
```

The automated unit/API suite uses an isolated FastAPI router, mocks Docker execution for command-boundary checks, and executes only trusted fixed subprocess fixtures for timeout/output control. No actual user database or user code on the host. On Honor the trusted Go/Java diagnostics both compiled, printed 42 and rejected malformed source; the native container path could not be exercised because Docker is absent. The disabled capability and unavailable API results were exercised for all four languages.

Primary references: [Docker run flags](https://docs.docker.com/reference/cli/docker/container/run/), [Docker security](https://docs.docker.com/engine/security/), [rootless Docker](https://docs.docker.com/engine/security/rootless/), [Go toolchain selection](https://go.dev/doc/toolchain), [javac options](https://docs.oracle.com/en/java/javase/21/docs/specs/man/javac.html).
