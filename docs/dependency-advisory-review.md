# Dependency advisory review — 16 November 2026

This is a bounded triage note, not security clearance. Application source: `c0dbbda54424958b9e456272e010ab09483919e9`. The `yarn.lock` file is unchanged from the prior main commit `80e2a8d3711075b364c217ffe2659e73fc655a1f`; this workspace release does not remediate the existing JavaScript dependency tree.

A read-only `yarn audit --json --level critical`, using the configured Yarn 1.22.22 toolchain, completed with findings (exit 30). The returned summary covered 1,238 dependencies and reported 296 findings: 1 critical, 203 high, 84 moderate and 8 low. These are dependency-tree findings, including transitive and development dependencies; the counts do not establish 296 reachable application vulnerabilities. The audit summary was retained in the agent tool transcript, not as a complete archived advisory report.

The critical advisory is [GHSA-q9v2-7m5w-4693](https://github.com/advisories/GHSA-q9v2-7m5w-4693), affecting installed `expr-eval@2.0.2`, with no patched upstream version reported. It concerns `toJSFunction()`. The application's CalculateEngine uses `Parser.evaluate()` with member access disabled; no application `toJSFunction()` call was found, and an existing regression rejects constructor access. This narrows that particular reported path but does not certify the package or the application as secure.

GitHub's push notice separately reported 296 findings including 6 critical. Access to the detailed Dependabot API returned 403, so those alerts could not be individually reconciled with the registry audit. The counts come from different systems and must not be treated as interchangeable. Maven/native and CocoaPods dependencies were not covered by this Yarn audit.

Before a production submission, review the full accessible advisory inventory, separate shipped runtime paths from build/test-only packages, update or replace affected dependencies with relevant regression and native-build testing, and document any remaining applicability decisions. This remains a release prerequisite; the debug APKs support manual testing and are not presented as security-cleared production builds.
