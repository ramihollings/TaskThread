# Contributing to Task Thread

A thread is a topic. A knot is a saved source. A good first contribution makes it easier to capture a source, see what it connects to or get back to the evidence.

Read the [walkthrough](README.md#walkthrough), [roadmap](ROADMAP.md) and [code of conduct](CODE_OF_CONDUCT.md). [Open an issue](https://github.com/ramihollings/TaskThread/issues/new/choose) for a reproducible bug or a proposal. For a privacy or security concern, [report it privately](SECURITY.md).

For a documentation change, stage new guides and images, then run `python3 scripts/check-project-docs.py`. This checks relative links in current Markdown guides, the Android license copy and the download links for the version in `package.json`. Pass the APK path as an argument to compare its checksum with the README before publishing a new version.

## Try a change

1. Fork the repository, clone your fork and create a small branch from `main`.
2. Use Node.js 22.21 or newer, Yarn 1.22.22 and [the Android build instructions](BUILD_ON_YOUR_MACHINE.md). A basic local save and search should work without a paid account, provider key or Firebase project.
3. Install the locked dependencies and run focused tests from the repository root.

```sh
yarn install --frozen-lockfile
yarn test --runInBand --coverage=false src/screens/ThreadHome/__tests__/KnowledgeMap.test.tsx
yarn typecheck
yarn lint
```

Choose the suites closest to the change. Run `yarn l10n:validate` for copy changes and `yarn verify:fonts` for typography. [Additional checks](docs/android-reference.md#developer-checks) cover optional services.

## Where to start

| Area | Code |
| --- | --- |
| Map, topics and followed questions | [Home](src/screens/ThreadHome/), [Living Threads](src/services/living/) |
| Capture, search and sources | [Notebook](src/services/notebook/), [Library](src/screens/WorkspaceHome/), [Inbox](src/screens/inbox/) |
| Local and external providers | [Routing](src/services/router/), [Connections](src/services/connections/) |
| Shared components and motion | [Components](src/components/), [Theme](src/theme/) |

## Send a pull request

- Keep changes focused. Use a commit subject such as `fix: keep the selected thread after a save`. The repository accepts `feat`, `fix`, `docs` and `chore`.
- Explain the user-visible result, checks run and anything still untested. For interface changes, try light and dark mode, large text, reduced motion and TalkBack. Use fictional data in screenshots.
- Describe new permissions, data leaving the device, possible provider charges and migration or recovery effects. Keep private files, account data, credentials and signing keys out of commits and test fixtures.
- Include the source and license of third-party material in [credits](ATTRIBUTION.md). Preserve upstream notices. Contributions should be compatible with the [MIT license](LICENSE).
