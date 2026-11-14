# Cloud environment handoff

The current environment is running and connected, with unrestricted networking enforced. React Native dependency downloads, official policy pages, native compilation and both debug APK inspections succeeded. The pinned Hexagon SDK is installed and verified, and `env.sh` activates its exports plus optional ccache.

Saving the revised reusable setup script/startup instructions failed twice with the cloud tool's `CONFLICT / draft_not_editable` response, including after rereading the draft. Configuration persistence is **unconfirmed**. The tool reports that the bound draft may have been published or may be in publication; runtime readiness does not establish its editability. No network or repository membership settings were changed to work around this.

The task workspace contains `/workspace/taskthread-handoff.zip` with the proposed installer, startup instructions, SDK helper, verification reports and a Git patch preserving the task's source commits. APKs are separate local outputs listed in [testing-handoff.md](testing-handoff.md). The archive excludes application `.env`, signing material and dependency/build caches.

For reusable configuration, open a new setup chat from environment settings and provide the archive; the cloud tool requires a new editable setup context. Read the current configuration first and preserve its repository/network/credential settings while applying the prepared scripts. The installer reads the SDK action's existing pins and executes its exact verification block; versions/hashes are not maintained in a second independent list. The new portion was verified against the SDK cache, and the complete proposed shell script passes syntax checks. Fresh-task restoration has not been independently verified.

The current app remains ready for debug-device testing. Google Play prerequisites, including AI safeguards and signed production validation, remain in [play-submission-requirements.md](play-submission-requirements.md).
