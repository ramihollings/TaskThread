# Task Thread Design Language

Task Thread is a personal AI workspace built around one living filament avatar.
Home, Activity and Projects share a single navigation bar or tablet rail.
Home leads with an editable thought, one dismissible suggestion and recent chats.
Activity brings together requests for approval, open tasks, conversations and
captures. Projects puts real work above tools. Keep existing route identifiers
stable when changing labels.

Use the quick actions sheet for capture, notes, chat, Patterns, Library and
Settings. Keep primary screens free of duplicate toolbars and decorative cards.
Suggestions come from local records and open the matching review screen.
A suggestion never sends text, starts recording or approves a tool. Always
show the request summary and preserve the argument hash when resolving it.

The avatar is the identity across chats, assistant modes, capture, libraries and
controls. Legacy Pal thumbnails remain preserved as user data for compatibility,
but no longer choose the default visual identity. Animate the active hero and
preview; list identities stay still. Whisper dictation and meetings are core
capture flows, with explicit recording/transcription states and editable text.

## Tokens (from `src/theme/tokens/` — use these, don't invent values)

**Spacing** (`spacing.ts`, single scale): none 0 · xxs 2 · xs 4 · s 8 ·
sm 12 · m 16 · ml 20 · l 24 · xl 32 · xxl 40.
Screen padding is `m` (16); cards separate by `sm`–`m`; sections by
`l`–`xl`. When in doubt, add space rather than a divider.

**Radius** (`radius.ts`): none 0 · xxs 2 · xs 4 · s 8 · m 12 · ml 16 ·
l 20 · xl 32 · xxl 40. Cards use `m`–`ml`; sheets and dialogs `l`;
chips/pills are fully rounded.

**Type** (`typography.ts`, Inter; Fraunces for Latin display text):
body 16/24, secondary 14/20, captions/labels 12/16. One title per
screen, sentence case. Body text does the explaining — titles stay
short.

**Color** (`colors.ts`): shared light + dark MD3 bindings. Dark uses obsidian
`#0A0C10`, charcoal surfaces, pale cobalt `#A1BBF9`, and alabaster text.
Light uses warm neutral `#FAF8F4` backgrounds and cobalt `#1456F0` primary
accents so controls remain readable. Use theme colors in every screen,
including menus, sheets, connections, and purchases; preserve semantic
error/success/warning and model-type colors. Brand artwork uses the same
champagne filament knot across Android launcher, Play listing, and in-app
logos. Never restore the old B, yellow, or neural-network marks.

**Elevation**: cards are flat (`elevation={0}`) with surface color
doing the separation, matching the Settings cards.

### Thread empty states

The chat model-setup and Video Thread welcome screens use shared, locale-aware
heading and body typography in `components/ChatEmptyPlaceholder/styles.ts` and
`components/VideoPalEmptyPlaceholder/styles.ts`. Their larger Thread visuals,
warm light surfaces and charcoal/cobalt dark surfaces belong to the same
identity as onboarding and App Info. Model selection and video controls keep
their existing behavior.

These two style files are intentional additions to the theme token consumer
allow-list. The invariant still rejects new consumers elsewhere until their
migration is documented and reviewed.

## Rules

1. **Plain words win.** Say what the thing does, in the words a user
   would use: "Connect a provider", not "Configure API endpoint";
   "No model is loaded yet", not "Model not initialized". Ban
   _initialize, endpoint, configuration, subscription SKU_ from
   user-facing copy (code and docs may keep the precise terms).
2. **One primary action per screen.** One `contained` button; everything
   else is `outlined` or `text`. If two actions feel primary, one of
   them belongs on the next screen.
3. **Cards for choices.** Mutually exclusive options (plans, providers,
   toolkits, approval questions) render as cards or card rows with a
   title, a one-line plain description, and the action — never as
   nested settings mazes or long radio lists.
4. **Progressive disclosure.** The top level of a screen shows the
   few things most users need; advanced controls live behind one
   clearly labelled "Advanced" expander (Settings already does this).
   Don't move things users rely on just to declutter.
5. **Honest states, in plain language.** Disabled/pending features say
   why and what would change ("Sign-in with ChatGPT is coming —
   Task Thread is waiting for OpenAI partner approval. You can use an
   OpenAI API key below today."). Errors show the real message from
   the provider, not "Something went wrong" alone.
6. **Confirmations name the action.** Approval prompts use
   plain-language labels for the exact step ("Tap "Settings"",
   "Type into "Search"") — see `actionLabel()` in
   src/phoneAgent/labels.ts — never raw action names or JSON.
7. **Chat first.** The chat screen stays visually quiet: header shows
   who/what you're talking to and the model; banners are one line with
   one action ("New chat", "More room"); the composer is one field
   with one send affordance.
8. **Terms of art are explained once, then kept.** Where a technical
   term is unavoidable because users meet it elsewhere (e.g.
   "context size"), keep the term but explain it in plain words at
   first use (the chat's "Give this chat more room" sheet does this)
   rather than renaming it in one place only.

## Applied in this pass (2026-10-21)

| Screen                  | Before                                                                  | After                                                                                                                                       |
| ----------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Settings (top level)    | "Model Initialization Settings"                                         | "Model startup"                                                                                                                             |
| Settings                | "Device Selection" / "Select compute device (CPU, GPU, or Hexagon NPU)" | "Device" / "Which processor runs the model: CPU, GPU, or Hexagon NPU."                                                                      |
| Settings                | "Advanced Settings"                                                     | "Advanced"                                                                                                                                  |
| Settings                | "Model Loading Settings"                                                | "Model loading"                                                                                                                             |
| Settings                | "API Settings" (Hugging Face token card)                                | "Hugging Face token"                                                                                                                        |
| Settings                | "Cache & Storage"                                                       | "Storage"                                                                                                                                   |
| Settings                | "App Settings"                                                          | "App"                                                                                                                                       |
| Chat                    | "Model not loaded. Please initialize the model."                        | "No model is loaded yet. Load a model to start chatting."                                                                                   |
| Chat/generation         | "Model context not initialized"                                         | "No model is loaded yet"                                                                                                                    |
| Paywall                 | "Price unavailable — the product isn't published in Play Console yet."  | "Price not available right now. Try again later."                                                                                           |
| Phone Agent (prod stub) | "Phone agent unavailable / …only included in the sideload build…"       | "Phone agent not available / The phone agent isn't part of the Play Store version of Task Thread."                                          |
| Provider Connect (WS-C) | —                                                                       | Built to this language from the start: "Connected accounts", "Connect a provider", plan cards with honest pending notes. No changes needed. |
| Composio (WS-E)         | —                                                                       | Built to this language from the start: "Connect apps with Composio", one-line app blurbs, plain data-flow disclosure. No changes needed.    |
| Paywall (rest)          | —                                                                       | Already conformed ("Start free trial", "Best value", "Cancel anytime in Google Play"). No other changes.                                    |

English strings only in this pass (`src/locales/en.json` values;
keys unchanged). Other locales keep their existing translations of
the old strings until the next translation sync — key parity is
unaffected. Tests asserting the old labels were updated in step
(SettingsScreen, useStructuredOutput).

## Application coverage

The shared Thread scaffold supports new compositions for every screen family:
home/navigation, chat/video and composers, assistant/model/Pattern libraries,
Whisper Capture and transcript detail, Spaces/Memories/Routines/Phone Agent,
Settings/connections, benchmarking, onboarding/tutorials, Help/App Info and all
shared sheets/dialogs. Existing stores, data, edition boundaries and accessible
controls stay available behind these redesigned presentations.

Features may be grouped or combined to make them easier to find. In particular,
Projects exposes memory, user-authored routines and the sideload Phone Agent;
Library groups models and assistant modes; Capture owns dictation and meetings.
The shared scaffold and reviewed migrations are recorded in the token-consumer
invariant so intentional use does not remove protection against unrelated drift.
# Local workspace expansion — November 2026

The document library and Capture speech-pack picker deliberately use the shared
Thread typography tokens for section labels and source/pack status. They follow
the existing charcoal/cobalt surfaces and ThreadScaffold spacing. Projects,
skills, document sources and voice keep the same personal avatar and navigation
structure; new controls expose source provenance and review actions without
introducing a separate visual identity. Long document text is windowed and the
project/task editors scroll on narrow screens. Context and import review sheets
retain clear close/cancel actions and accessible labels.
