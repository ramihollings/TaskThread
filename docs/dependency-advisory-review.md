# Dependency advisory review

## 13 December 2026

GitHub reported 51 alerts on `8748846`. The integration could read GitHub’s dependency inventory but received HTTP 403 for the Dependabot alerts endpoint. Checking the inventory against GitHub advisories through OSV identified seven high-severity matches. The upgraded Ruby lockfile resolves all seven.

| Ruby dependency | Previous | Locked |
| --- | --- | --- |
| Active Support | 7.2.2.2 | 8.0.5.2 |
| Addressable | 2.8.8 | 2.10.0 |
| Concurrent Ruby | 1.3.3 | 1.3.8 |
| Faraday | 1.10.4 | 2.16.0 |
| JSON | 2.18.0 | 2.21.2 |
| JWT | 2.10.2 | 3.4.0 |
| Rubyzip | 2.4.1 | 3.7.1 |

The published CocoaPods Core 1.17.0 gemspec excludes the fixed Active Support releases. Keep the exact upstream revision in `Gemfile` until a compatible release ships. Check CocoaPods and both Fastlane versioning plugins when removing the pin.

The app and device tests now use patched selector and glob libraries. The app uses test-exclude 7 for the current glob API. Keep minimatch overrides scoped because older callers need its callable export. Appium 3 removes the affected validate.js dependency. Local and Device Farm tests use the same Yarn lockfile.

Firebase Functions uses a separate npm lockfile for Node 22. The uuid 9 override keeps the CommonJS API used by Google client libraries. Recheck the override when upgrading Firebase Admin. Regenerate the lockfile on Node 22 with `npm install --package-lock-only --prefer-dedupe --engine-strict` in `firebase/functions` and confirm Firestore and Storage are installed.

Both Yarn audits, the Functions and rules-test npm audits, and the Ruby Advisory Database check returned zero findings. After GitHub reindexed [the fixes](https://github.com/ramihollings/TaskThread/compare/8748846...a582afa), an OSV scan of 2,318 entries in GitHub’s software bill of materials found no matching advisories. This count includes repeated packages across manifests. The scan used lower bounds for the two rules-test ranges and six GitHub Actions version patterns. It cannot confirm individual Dependabot alert states or cover the Android SDK, Maven dependencies or the complete iOS pod graph.

### Repeat the checks

Run these from the repository root with the [development tools](../BUILD_ON_YOUR_MACHINE.md) and the standalone `bundler-audit` gem installed.

```sh
yarn audit
(cd e2e && yarn audit)
npm --prefix firebase/functions ci --engine-strict
npm --prefix firebase/functions audit
bundle-audit check --update
```

For the rules tests, run `npm install --package-lock-only --ignore-scripts` and `npm audit` in a temporary directory containing a copy of `firebase/rules-tests/package.json`. That project uses version ranges, so results can change.

## 12 December 2026

On the same Yarn registry, the app audit moved from 8 critical, 223 high, 120 moderate and 4 low findings to **0 critical, 0 high, 43 moderate and 0 low**. The changes replace `expr-eval` with `expr-eval-fork@3.0.3`, disable calculator assignments and function definitions, refresh compatible transitive dependencies and move Metro from 0.83.3 to 0.83.8. The Metro update removes the dependency on the affected image-size version.

The remaining Yarn advisories involve Babel runtime, css-what, glob, minimatch, prismjs and uuid. Some are pinned by upstream packages or require a major upgrade. Review those upgrades with their direct consumers. Separate npm audits of the installed Firebase dependency trees found 9 moderate findings for Functions and none for the rules tests. The Firebase installations use version ranges, so fresh installs may differ.

Counts include dependency paths. They do not establish exploitability or cover native SDKs, Maven, CocoaPods, or the separate GitHub Dependabot inventory. Recheck before release with `yarn audit --json` and npm audits against the versions intended for deployment.

## Previous review on 16 November 2026

This is a bounded triage note, not security clearance. Application source: `c0dbbda54424958b9e456272e010ab09483919e9`. The `yarn.lock` file is unchanged from the prior main commit `80e2a8d3711075b364c217ffe2659e73fc655a1f`; this workspace release does not remediate the existing JavaScript dependency tree.

A read-only `yarn audit --json --level critical`, using the configured Yarn 1.22.22 toolchain, completed with findings (exit 30). The returned summary covered 1,238 dependencies and reported 296 findings: 1 critical, 203 high, 84 moderate and 8 low. These are dependency-tree findings, including transitive and development dependencies; the counts do not establish 296 reachable application vulnerabilities. The audit summary was retained in the agent tool transcript, not as a complete archived advisory report.

The critical advisory is [GHSA-q9v2-7m5w-4693](https://github.com/advisories/GHSA-q9v2-7m5w-4693), affecting installed `expr-eval@2.0.2`, with no patched upstream version reported. It concerns `toJSFunction()`. The application's CalculateEngine uses `Parser.evaluate()` with member access disabled; no application `toJSFunction()` call was found, and an existing regression rejects constructor access. This narrows that particular reported path but does not certify the package or the application as secure.

GitHub's push notice separately reported 296 findings including 6 critical. Access to the detailed Dependabot API returned 403, so those alerts could not be individually reconciled with the registry audit. The counts come from different systems and must not be treated as interchangeable. Maven/native and CocoaPods dependencies were not covered by this Yarn audit.

Before a production submission, review the full accessible advisory inventory, separate shipped runtime paths from build/test-only packages, update or replace affected dependencies with relevant regression and native-build testing, and document any remaining applicability decisions. This remains a release prerequisite; the debug APKs support manual testing and are not presented as security-cleared production builds.
