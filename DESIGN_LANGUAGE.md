# Task Thread design language

A **thread** is a topic. A **knot** is a saved source. A knot can belong to several threads. One tap on a topic should lead back to the actual material, with a clear way to read or correct it.

![Design preview of the avatar map and reading inbox in two themes](docs/knowledge-ui.png)

*Illustration with sample data. Validate changes on a device with both themes and large text.*

## One place for each action

| Destination | What belongs here |
| --- | --- |
| Home | The avatar map, a composer for thoughts and questions, recent chats and one relevant suggestion. Keep the first save available without account or model setup. |
| Inbox | Incoming material in Reading, connections in Ideas, time-sensitive items in Today. A story becomes a knot only after review. |
| + | The shared menu for Link or text, File, Voice, Feeds, Mail and Connections. Use a sheet to preview content and choose its destination. |
| Library | Notebook, Files, Media and Projects. Keep the original accessible from every thread where it appears. |
| More | Secondary tools and settings. Keep models and provider credentials in Assistant settings. |

Use the [shared dock and tablet rail](src/navigation/AppNavigationShell.tsx). This shell reads the shared typography weights directly. Use semibold for the active destination and medium for the others. The mint lens, icon and accessible selected state also identify the active destination when the device font renders both weights the same way. Keep the internal route IDs stable. Preserve unfinished drafts when changing tabs. A visible suggestion opens its review screen. It must never start recording, send content or grant permission on its own.

## Keep the first view small

More has three rows. Keep the app-wide search here. A search result links to its existing destination. Settings names five destinations and loads model diagnostics only inside Advanced. The same back button and the Android Back gesture return from a detail to its parent. Hide unavailable account controls in the standalone build.

The avatar has a single shared editor. Start with the preview, looks and Motion. Show one group of custom adjustments at a time. Respect system reduced motion across previews and transitions.

## Expressive, quiet surfaces

- Use [ThreadPage and ThreadSection](src/components/ThreadScaffold/ThreadScaffold.tsx) for headings and page spacing, [ThreadTabs](src/components/ThreadTabs.tsx) for local views, and [SuprSurface](src/components/SuprSurface/index.tsx) for cards, controls and themed text. Use [Sheet](src/components/Sheet/Sheet.tsx) for a focused review.
- Give each page one clear heading. Use sentence case. Reserve semibold for the heading or selected state. Put dates, counts and explanations in readable secondary text. Let excerpts wrap. Support system text sizes and avoid reducing content to make it fit.
- Use the active `useSuprTheme()` colors. [Thread glass](src/theme/threadGlass.ts) defines panel fills, edges, tint, highlights and strand colors in both themes. Make the selected item recognizable by label, state and shape as well as color. Preserve explicit error and warning text.
- Use [KnotMark](src/components/KnotMark.tsx) for saved sources. The [knowledge map](src/screens/ThreadHome/KnowledgeMap.tsx) can show up to four topics near the avatar. Additional topics are available through **Your knowledge**. Stack topic buttons outside the artwork on narrow screens or at large text sizes.
- Keep actions at least 48 device-independent pixels high where possible. Use descriptive accessibility labels and expose selected, expanded and disabled states. Let headings remain discoverable to TalkBack. Limit decorative layers to artwork that has no tap behavior.

## Movement should explain a change

The [avatar](src/components/ThreadAvatar/) reflects actual input, speech, thinking, success, attention and rest. Show a brief strand pulse after a confirmed Home save, only for visible topics that contain that knot. A reorder or a background refresh should never imply a save. Keep the confirmation readable with all animation disabled.

Use [ThreadReveal](src/components/ThreadReveal.tsx) and the shared [transition settings](src/theme/transitions.ts) for small changes. Check system reduced motion, avatar motion settings, app backgrounding and active inference. Keep decorative artwork still in lists. Respect vibration settings and avoid repeated feedback on redraws.

## Review a change

1. Start with a blank installation. Save one thought with two tags, then find and correct it from both topics. Repeat with **Stay on this device** enabled.
2. Open a long article, switch themes and increase text size. Check reading controls and passage selection. Make sure an excerpt stays editable before saving.
3. Use TalkBack and the largest available text scale. Check narrow split screen, a wide tablet rail, keyboard overlap, gesture navigation, reduced motion and a long topic name. Try both empty and populated states.
4. Check that local search and connected chat remain distinct. Tell users what will leave their device before any optional upload. Never display credentials or sensitive provider responses in a failure notice.

Existing [theme consumer checks](src/theme/tokens/__tests__/invariants.test.ts) cover direct token imports. The shared page, dialog and sheet components, empty states, capture pack selector and document labels are established consumers. Reuse the shared components when extending these surfaces.

[Documentation](docs/README.md) · [Phone checklist](docs/testing-handoff.md) · [Visual archive](doc/screenshots/README.md) · [Attribution](ATTRIBUTION.md)
