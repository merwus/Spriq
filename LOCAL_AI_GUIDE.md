# Local AI dialogue engine (offline llama.cpp)

SPRIQ can run a short, natural-language conversation on the machine running the backend, without a remote model API or usage charge. The browser sends the bounded dialogue request to the application's same-origin API; the backend talks exclusively to its own local authenticated llama.cpp child over IPv4 loopback. This is separate from the deterministic course material, Vosk microphone recognition, and Piper voice playback.

## Profiles and installation

| Profile | Fixed model | Weight size | Runtime |
|---|---|---:|---|
| `quality` (default when installed and hardware suitable) | [Qwen3.5 4B Q4_K_M](https://huggingface.co/ggml-org/Qwen3.5-4B-GGUF/blob/8d43d974efc48399cb58957ad49c8b26bf5a109c/Qwen3.5-4B-Q4_K_M.gguf) | 3,032,091,584 B | CPU, Windows/Linux x64 |
| `fast` (explicit selection) | [Qwen3 1.7B Q8_0](https://huggingface.co/Qwen/Qwen3-1.7B-GGUF/blob/90862c4b9d2787eaed51d12237eafdfe7c5f6077/Qwen3-1.7B-Q8_0.gguf) | 1,834,426,016 B | CPU, Windows/Linux x64 |

Both models are Apache-2.0; the engine is [llama.cpp b13858](https://github.com/ggml-org/llama.cpp/releases/tag/b13858), MIT. Both pinned official CPU x64 releases (Windows ZIP, Linux Ubuntu tar.gz), exact model revisions, original file sizes and SHA-256 digests are recorded in `backend/local_ai_manifest.json`. Thirty-one Windows runtime components and forty Linux runtime components are independently checked against the verified archives. On Linux, only same-directory internal archive aliases are accepted; these are flattened into verified regular files, never deployed as symlinks. The Linux executable is installed with executable permissions. Models, executable files and transient runtime state live in ignored `backend/speech_runtime/local_ai/`, not the source repository.

Explicit setup only (from the repository root):

```powershell
python scripts/setup_local_ai.py --profiles quality         # download only if missing
python scripts/setup_local_ai.py --profiles quality fast    # install both if desired
```

On Honor the exact verified files were already staged, so installation reused them without network traffic or duplicated weights:

```powershell
python scripts/setup_local_ai.py --reuse-preflight --profiles quality fast
```

The setup verifies the full archive and model SHA-256, bounds downloads to the specified size, restricts HTTPS redirects to known official artifact hosts, and extracts only the pinned runtime files. The locally staged model files are hard-linked on the same volume where possible (or copied after verification); neither alias should be edited. A damaged installed component is not overwritten or silently accepted. Fresh setup needs the combined weight size plus runtime/extraction space. Setup never installs system packages. **Inference never downloads anything.** The pinned runtime supports Windows x64 and Linux x86_64 with glibc (including common Ubuntu/Debian VPS images). Linux ARM64, Alpine/musl, macOS and other unsupported platforms report unavailable, as do missing or unverified runtime/model files. No external model-provider fallback is configured.

## Deployment on Linux hosting

The model files run on the server, not in every visitor's browser. A visitor downloads only the website and receives API replies/audio over HTTPS. No model-provider API key or token invoice is involved; the operator still pays for hosting, storage, CPU, bandwidth, and maintenance. A static-only website host cannot run these backend processes. Use a Linux x86_64 glibc VPS, VM or suitable persistent container with an unprivileged application account, or an equivalent Windows x64 host.

From the checkout on the Linux host, where Python 3.11+ and backend dependencies are installed:

```bash
# Fast only, or both profiles (quality is preferred where available):
python3 scripts/setup_local_ai.py --profiles fast
# On a fast-only host set the study profile in the API service environment:
export SPRIQ_STUDY_AI_PROFILE=fast
# Alternative: install both and use the default quality profile for study.
# python3 scripts/setup_local_ai.py --profiles quality fast
# For speech, separately install the isolated speech environment and
# Vosk/Piper artifacts using the speech setup instructions in README.
cd backend
python3 -m uvicorn main:app --host 127.0.0.1 --port 8000 --workers 1
```

Use the Linux launcher from the supported host's cloned source, not a copied Windows `.exe`. The setup downloads and SHA-256 verifies the platform-specific runtime and selected GGUF models; do not copy the repository's Windows runtime files. Keep `backend/speech_runtime/local_ai/models/` and `runtime-linux-x64/` on persistent storage; the large binary artifacts are deliberately excluded from GitHub/Git. The operator must provision the files before serving, then restart the backend to pick up source changes. The model service binds only to a random authenticated loopback port and must never be exposed publicly. Run a single Uvicorn worker (without `--reload` on production); one generation is served at a time and a busy reply is explicit. For more simultaneous users, plan separate isolated backend instances with adequate memory and CPU, rather than starting extra workers that compete for a single local model.

Suggested starting resources for a small deployment: 2-4 vCPU, at least 4 GiB RAM for fast-only (prefer 6 GiB including application/speech), or at least 8 GiB for quality (prefer 8-12 GiB including other services); leave at least 8-10 GB free disk if installing both models plus speech/runtime/extraction space. GGUF weights alone consume about 4.87 GB for both profiles. These are engineering estimates, not guarantee of concurrent-user throughput or latency; benchmark the actual CPU and container memory ceiling. Only one LLM is loaded at a time.

Serve the built frontend and the API over the same HTTPS origin. Where Nginx forwards the API, preserve streaming (example placed inside an existing TLS `server` configuration):

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:8000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    # Single Internet-facing proxy: discard any visitor-supplied forwarding chain.
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_buffering off;
    proxy_read_timeout 90s;
    proxy_send_timeout 90s;
}
```

Keep the backend loopback-only unless protected by a private container network and a trusted reverse proxy; set normal upload/rate limits, configure TLS/authentication appropriately, and avoid logging conversation request bodies. See official [Nginx proxy buffering](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_buffering) and [proxy timeouts](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_read_timeout). HTTPS (or localhost during development) enables browser microphone permissions. A hosting provider's request timeout must accommodate streaming and cold startup. Check `/api/conversation/status` and use the actual smoke script below before exposing the service.

## Multi-user admission and capacity

Use one API worker per deployment. Inference is deliberately single-slot and has **zero waiting slots**. A long study generation therefore cannot trap a second visitor behind an unbounded queue. Voice turns report a busy response (HTTP 429 before streaming or a terminal SSE error if the shared engine was taken concurrently); the visitor can retry. Study endpoints that also serve course material preserve that verified non-AI fallback, mark its real engine, and expose `X-SPRIQ-AI-Capacity: busy` or `verifying` when this was the actual reason. The custom vacancy page offers an explicitly separate non-AI route or a retry; it never presents such a route as model-generated. Adding Uvicorn workers does not increase this model's generation capacity.

- Set **`SPRIQ_STUDY_AI_PROFILE=quality`** (default) or **`fast`** in the API environment. Study tools use exactly that installed model for all endpoints, including code advice and custom vacancies. Voice remains selectable by the visitor. A missing selected profile gives disclosed unavailability, never a silent substitution. Changes require restarting the backend.
- Optional **`SPRIQ_AI_THREADS=1..4`** caps CPU inference. On Linux the effective count is the minimum of the explicit cap, CPU count, affinity and the integer CPU quota (with a floor of one thread). In a shared or constrained container start at 1–2 and measure both non-AI response time and actual Qwen generation time. The memory limits and model sizes above are separate from thread counts.
- **`GET /api/conversation/status`** reports live busy/loading state plus `maxConcurrent:1`, `queueLimit:0`, `threads` and `requestSeconds`. Installation metadata is coalesced and cached for four seconds; a cold concurrent reader receives `503 ai_verifying` with `Retry-After: 1` rather than launching a duplicate multi-gigabyte integrity scan. The browser retries only this status GET with bounded backoff and cancellation. Generation is never automatically repeated because of overload, and always revalidates the actual model before use.
- Leaving a non-streaming study request (notes, defense, course tutor, vacancy roadmap or code mentor) now propagates browser/proxy disconnects to Qwen, including before its first text token. The watch starts only after the actual request body ends, does not copy source material, and never competes with the streamed dialogue's own monitor. Already-running media extraction and file integrity verification are separate operations; an intermediary that keeps the upstream open prevents immediate disconnection reporting. Independent generation deadlines still apply.
- Check **`python -B -m unittest discover -s tests -p test_hosted_ai.py -v`** and the conversation/interview browser-transport tests before changing admission policy. Fixtures cover 16 overlapping cold status polls sharing one inventory, eight concurrent checks sharing one full file digest, explicit fast profile, cgroup quotas, busy versus non-AI results, and a real chunked loopback HTTP request closed mid-generation followed by a successful second request. The model for those concurrency tests is synthetic; they do not establish production capacity. Use a staged, private deployment for real concurrency and latency measurements before increasing traffic.

## Engine operation and lifecycle

- `local_ai_status()` exposes `available`, `engine`, `profiles.quality`/`fast` (`available`, `ready`, `loaded`, model name, reason), default/active profile and bounded runtime metadata; never local paths, random port or authentication token.
- `warmup(profile)` starts/reuses exactly the requested model. Profile switch unloads the old model first, waits up to six seconds for Windows to reclaim memory if necessary, then starts the new one. Linux also checks the cgroup memory ceiling where available. It does not silently substitute a different model. Cold startup has a 60-second hard deadline. Quality needs a machine with approximately 8 GiB or more total RAM, fast approximately 4 GiB; cold launch checks available memory as well.
- `stream_chat(messages, profile='quality', max_tokens=96, temperature=.45, cancel_event=None)` yields only visible `delta.content` from bounded SSE, ignoring reasoning content, tool calls, roles and metadata. One inference at a time (busy is explicit). The engine rejects unsupported roles, unbounded messages, nonfinite temperatures/invalid token limits, malformed/incomplete SSE and excessive output. Context 4096 tokens, engine max output 256 tokens; the dialogue API applies tighter limits. No context shifting or prompt-cache reuse. The bounded generation deadline is 45 seconds within a 75-second cold request budget.
- Cancellation, incomplete/failed generation or consumer close stops the decoding child; no hidden generation continues. Completed responses keep one model warm, idle unload after about 120 seconds. A cross-worker OS lock prevents two model servers running simultaneously. A Windows Job Object with kill-on-close and one-process limit prevents orphan children on API exit. Linux uses a private process group and a parent-death SIGKILL exec wrapper (including core-dump suppression). `shutdown_local_ai()` and `atexit` perform explicit cleanup on both platforms.
- Child arguments enforce offline mode, loopback-only random port, random secret token read from an ephemeral key file and random model alias. Startup verifies the alias and unauthorized completion requests are actually refused. Web UI/MCP proxy, slot endpoints, prompt cache/context shifting, special chat-token parsing, reasoning preservation, and logging are disabled. HTTP uses direct loopback connections with no proxy or redirect. The child receives a minimal environment, no model provider/API keys or tool arguments. No prompts, transcripts, generated audio, tokens or replies are written by this engine to files or databases. Only a transient random key file during launch and an OS lock file are needed.

The security boundary is local service isolation, not a guarantee against other malicious programs already running as the same OS account. The application API must still enforce same-origin, request limits, cancellation and authorization according to the product. A local language model can hallucinate, mix registers, miss a requested follow-up question, or give imperfect grammar. Its feedback is a conversational suggestion, not an automatic verified pronunciation/academic grade or high-stakes authority. The quality profile is generally better for multilingual practice; the fast profile can make more mistakes but responds sooner.

## Tests and measurements

```powershell
python -B -m unittest discover -s tests -p test_local_ai.py -v
# Full actual local model + speech test provided by the conversation API stage:
python -B scripts/check_voice_conversation.py
```

Unit fixtures exercise only trusted synthetic requests and temporary files: strict message limits, loopback SSE visible-text filtering and malformed/oversize responses, authenticated startup handshake, file tamper/extra DLL detection, safe archive and URL rules, OS lock, busy/idle behavior, profile selection and cancellation. The actual engine was verified on Honor using synthetic English, German, French, Spanish and Chinese prompts. Quality cold load approximately 8–10s; warm first visible token about 0.79–1.03s, total short answer about 1.58–2.14s in a direct smoke (not latency guarantees). Profile switching to fast succeeded in about 2.12s after the prior model shut down; fast short English answer approximately 0.77s. Cancellation stopped the model in about 0.03s in the tested case with no extra output or child left behind. Actual end-to-end voice performance additionally includes microphone recognition and speech playback and varies by device, text and concurrent workload.

The Linux x86_64 implementation was additionally tested in a separate glibc cloud environment using **the actual official CPU b13858 executable**, verified 24,920,208-byte archive, forty independently verified extracted files and the actual SHA-verified 1,834,426,016-byte fast GGUF. Fast cold warmup took 1.46s; English and French synthetic replies streamed with first token 0.52s / 0.43s and total 1.01s / 0.84s, respectively. Cancellation unloaded the model in 0.17s; abrupt termination of the isolated parent also stopped its child. All 15 engine/installer tests passed on Linux. Quality is supported by the same Linux engine, manifest and setup; the actual quality model was tested across five languages on Windows, not separately downloaded and inferred on Linux. A full production VPS with concurrent visitors has not been benchmarked.

Primary sources: [llama.cpp server documentation](https://github.com/ggml-org/llama.cpp/tree/b13858/tools/server), [MIT license](https://github.com/ggml-org/llama.cpp/blob/b13858/LICENSE), [Qwen3 GGUF repository](https://huggingface.co/Qwen/Qwen3-1.7B-GGUF/tree/90862c4b9d2787eaed51d12237eafdfe7c5f6077), [Qwen3.5 GGUF repository](https://huggingface.co/ggml-org/Qwen3.5-4B-GGUF/tree/8d43d974efc48399cb58957ad49c8b26bf5a109c).