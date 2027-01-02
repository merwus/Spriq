# Programming entry diagnostic • 2027-01-02

## Product contract

The old five-question fixed skip estimate has been replaced (its answers were
not persisted). All seven actual programming tracks now have 12 original,
short situations (84 total), covering fundamentals, data/functions and
application/debugging. Each has four distinct choices and “Не знаю”. Answers
can be changed before submission; explanations and the score appear only when
all questions have a response. The quiz checks an authored key, **does not run
learner code**, and cannot grant progress, complete a lesson, skip required
route stages or establish professional level.

Entry: Обучение → Программирование → Языки → choose a language → Проверка
знаний (available before choosing a first project and in the language
overview/curriculum). Recommend up to three real theory topics, prioritizing
different assessed gaps; if few errors, fill with practice in genuinely
unassessed topics, not claimed weaknesses. Every link opens that exact topic;
without a project it opens an isolated standalone lesson. Four interests per
language (including an undecided option) map to implemented authored projects.
Selecting a recommended project is explicit; switching an existing goal asks
for confirmation and preserves its other project files. All course choices
remain available.

## Persistence and privacy

Records use the exact scoped identity JSON [learnerScope, language, version]
under the programming-diagnostic prefix, currently version 2027-01-02.1.
Guest and separate account/language keys cannot be silently merged. Answers
and the current position persist across closing, navigating away or reload.
A changed/corrupt storage record is not silently replaced; conflict, quota
failure and retry are explicit. Only the exact current diagnostic is removed
after reset confirmation; no user course progress or project data is erased.
The active account's backup and reset include only its valid diagnostic records;
cross-account and malformed identity keys are excluded, invalid backup content
is rejected before writes. Diagnostic data stays device-local and is not
automatically uploaded by private study sync. No Qwen, external evaluator,
telemetry, paid API, microphone or permission is needed.

## Question sources and verification

All task wording, values, alternatives and explanations are original. Official
references provide semantic grounding, not copied tests:

- [Python Tutorial](https://docs.python.org/3/tutorial/)
- SQLite [SELECT](https://www.sqlite.org/lang_select.html),
  [aggregates](https://www.sqlite.org/lang_aggfunc.html),
  [windows](https://www.sqlite.org/windowfunctions.html)
- TypeScript [Handbook](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html)
  and [Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)
- [Go Language Specification](https://go.dev/ref/spec)
- [The Rust Programming Language](https://doc.rust-lang.org/book/)
- [Working draft N4950 of C++](https://timsong-cpp.github.io/cppwp/n4950/) (HTML rendering of the draft, not an ISO publication)
- [Java SE 21 Language Specification](https://docs.oracle.com/javase/specs/jls/se21/html/index.html)
  and [List API](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/List.html)

Every item was separately reasoned through and compared with an explicit
independent answer sheet, exact topic IDs and authored route registry. The
actual SQL WASM library (all 12 situations) and TypeScript compiler and
bounded synthetic JS checks confirmed the deterministic examples. The
developer-side check on Honor additionally ran 35 expected-output fixtures:
12 Python, 11 Go and 12 Java; Go error handling was checked semantically.
C++ and Rust compiler tools were not available on Honor, so their 24
diagnostic answers were reviewed by language semantics without claiming
native execution. Actual in-app native project execution still uses the
existing isolated runner when configured or explicit manual verification.

## Verified tests

- 15/15 targeted Node tests (diagnostic and existing programming backup):
  84 independent answer mappings and 28 real project goal references, storage
  schema/version, account/language/guest separation, conflict/tamper/reset and
  backup isolation, actual SQLite and TypeScript checks.
- 204/204 real browser checks using isolated Edge fixture: all seven complete
  attempts, correct 10/12 synthetic score with two intentional gaps, real
  recommended topics and goal selections, unchanged course and project
  progress, reload/resume, keyboard Escape and focus restoration, confirmed
  versus cancelled reset, storage quota recovery, 320/390/1280 widths and dark
  mode.
- 35 developer-side runtime fixtures for installed Python, Go and Java.

Run from repository root:

    node --test tests/programming-diagnostic.test.mjs tests/programming-backup.test.mjs
    node tests/programming-diagnostic-browser.mjs
    python -B scripts/check_programming_diagnostic_examples.py

The developer-side script requires a trusted checkout; optional Go/Java
toolchains must already be installed. It never uses learner files or downloads
toolchains. The browser test uses fixture API responses, not a real student
account. These measurements do not certify hiring readiness or independent
mastery of any skipped course material.
