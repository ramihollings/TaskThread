# Task Thread identity and compatibility

**Task Thread** is the app name. Use **Task Thread** in user-facing text and **TaskThread** for the repository and filenames. The assistant's avatar is the Loop & Knot. A **thread** is a topic and a **knot** holds one saved source. The same knot can appear in several threads.

| Surface | Current name or implementation |
| --- | --- |
| Android distribution | `com.taskthread.app`, with a separate `com.taskthread.app.e2e` test harness |
| App links | `taskthread://` scheme |
| Design and interactions | [Design language](DESIGN_LANGUAGE.md) |
| Visual references | [Illustrations and archive](doc/screenshots/README.md) |
| License and upstream credit | [MIT](LICENSE) and [attribution](ATTRIBUTION.md) |

Names in old migrations, storage keys, Android resources, callbacks or third-party code can have compatibility requirements. Check existing users' saved data, app links, credentials and imports before changing them. Keep copyright and attribution notices intact.

## Open rebrand items (pre-Play)

Verify listing text, store identifiers, publicly available policies and screenshots against the build being submitted. Check actual purchase availability before mentioning paid options. Follow the [store checklist](docs/play-submission-requirements.md) and [publication checklist](docs/legal/owner-publication-checklist.md).

The [historical rename log](docs/history/rename-log.md) preserves previous working names and retired build variants. It is useful when tracing an older commit or migration.
