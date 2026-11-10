# Lane B — Autonomous Phone Agent (SIDELOAD-ONLY)

Artemis-Flash-style observe→act loop driving Android apps through the
`AutomationModule` accessibility bridge. **This lane is sideload-only.**

## Why the hard gate

Google Play strictly prohibits accessibility-based apps that "autonomously
initiate, plan, and execute actions or decisions." Lane B must therefore be
**completely absent** from the prod Play build. The sideload APK
(`com.taskthread.app.sideload`, `PHONE_AGENT_BUILD=true`) is direct-download
only and is never uploaded to Play.

## Gate mechanics (mirrors the `__E2E__` pattern)

- `babel.config.js`: `process.env.PHONE_AGENT_BUILD === 'true'` →
  `transform-define` plugin `{__PHONE_AGENT__: isPhoneAgent}` (skipped in
  test env; cache key includes the flag). Build command:
  `PHONE_AGENT_BUILD=true ./gradlew assembleSideloadRelease`.
- `env.d.ts`: `declare const __PHONE_AGENT__: boolean;`.
- `jest/setup.ts`: defaults to `false`; tests opt in per-test.
- `android/app/build.gradle`: `sideload` flavor in the `distribution`
  dimension (`applicationIdSuffix ".sideload"`), `buildConfigField
  "boolean", "PHONE_AGENT_ENABLED", "true"` for sideload / `"false"` for
  prod and e2e; the variantFilter drops `sideload+releaseE2e`.
- Every public entry in this folder throws or no-ops when
  `!__PHONE_AGENT__` (constructor throws, screen renders a stub).
- `.eslintrc.js` `no-restricted-imports`: nothing outside this folder may
  import from `src/phoneAgent/**` (except the sideload-wired screen under
  `src/screens/PhoneAgent/`, which is itself gated and never referenced
  from the prod navigator).
- CI bundle-grep (`Verify prod APK has no automation-bridge code` step in
  `.github/workflows/ci.yml`): fails the build if the markers
  `phoneAgent/`, `PhoneAgentSession`, or `PhoneAgentScreen` appear in the
  prod APK's `index.android.bundle`.

Marker strings must be literal runtime strings (never JSDoc-only) — Hermes
can DCE pure-comment literals. Each module below exports a `*_MARKER`
const holding its marker.

## Modules

- `bridge.ts` — typed wrapper around the `AutomationModule` TurboModule
  spec (`src/specs/NativeAutomation.ts`): `isServiceEnabled`,
  `getScreenState`, `performAction`, `openApp`, `takeScreenshot`.
- `engine.ts` — `resolvePhoneAgentEngine()`: the same engine resolution
  the chat agent loop uses (`modelStore.engine` — local llama.rn by
  default, BYOK OpenAI-compatible cloud when a remote model is active).
- `PhoneAgentSession.ts` — the observe→act loop (see below).
- `labels.ts` — `actionLabel()`: plain-language labels for actions,
  used by the screen's step log.

## The loop

1. **Observe**: `bridge.getScreenState()` → compact node list (`[id]
   Class "text"` lines; interactive/text nodes only; capped).
2. **Prompt**: system instructions + goal + compact observations + recent
   action summaries. History compression: the last 3 observations stay
   raw; older ones collapse into one-line step summaries.
3. **Think**: `engine.completion()` with the same completion engine the
   chat agent uses; the model returns one JSON action.
4. **Act**: safety checks (banking/finance deny-list, password-node
   confirmation) → `bridge.performAction()` / `openApp()`.
5. Repeat until the model returns `{"action":"done"}` or the step budget
   (default 25) is exhausted. `session.cancel()` aborts via AbortSignal.

### Asking the user mid-run

Two actions never touch the bridge — they pause the loop and ask the
user, via events the screen renders as an inline question card:

- `{"action":"ask_approval","question":"…"}` — for irreversible or
  hard-to-undo steps, and whenever the model is unsure whether to
  proceed.
- `{"action":"ask_choice","question":"…","options":["…","…"]}` (2–6
  non-empty options) — when two or more on-screen paths are genuinely
  ambiguous.

On a question action the session emits
`{type:'question_requested', step, kind, question, options?}` and waits
until the UI calls `session.answerQuestion(answer)` with
`{approved: boolean}` (approval) or `{choiceIndex: number}` /
`{choice: string}` (choice). `answerQuestion` returns `true` when a
question was pending; with nothing pending it is a safe no-op returning
`false`. The answer is emitted as `{type:'question_answered', step,
answer}` plus an `action_result` whose `ok` reflects the answer, and it
becomes the step's result line in history, so the model reads e.g.
`User approved: …`, `User declined: …`, or `User chose "Work": …` on its
next turn. A decline does **not** count toward the consecutive
safety-denial abort — the loop continues and the model can adapt.
Questions consume steps from the same budget as any other action, which
bounds ask-loops. The wait ends on its own after
`questionTimeoutMs` (run option, default 120000): a timeout is treated
as a decline (the abort-safe default — nothing proceeds, no option is
picked) with the result line noting the timeout. `session.cancel()`
while paused settles the wait as cancelled and ends the run.

Action log lines in the UI use `actionLabel()` (`labels.ts`), which maps
an action + the current `ScreenState` to plain human text (`Tap
"Settings"`, `Scroll down in "Feed"`, `Open Gmail`, `Ask: …`, …) and
never includes typed text for password nodes.

## Safety

- Hard deny-list for `open_app` and for any interaction while a
  deny-listed package is in the foreground: `com.chase.sig.android`,
  `com.bankofamerica.android`, `com.wellsfargo.mobile`,
  `com.citi.citimobile`, `com.paypal.android.p2pmobile`.
- `set_text` into a node flagged `password: true` requires the run option
  `confirmedSensitive: true`.
- Run-start user confirmation is handled by the UI
  (`src/screens/PhoneAgent/PhoneAgentScreen.tsx`), not the session.
- Mid-run `ask_approval` / `ask_choice` (above) are always allowed —
  asking never touches the bridge, even inside a deny-listed foreground
  app — and an unanswered question resolves as a decline after the
  timeout, never as an approval.
