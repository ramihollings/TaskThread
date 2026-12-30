# Task Thread Connections

Open **+ → Connections** in the Android dock. [Start with a local note](getting_started.md) if you want to try the app without connecting an account.

A connection lets you review something from another app before adding it to your knowledge. For example, if you already saved *Ravens remember faces #birds*, a new excerpt about ravens can suggest **Connect to #birds**. The shared word is the reason for the suggestion. You can choose another tag or skip it.

## Start without an account

For a link, pasted text or a local file, use the [intake review](private-knowledge-agent.md#bring-in-a-source) on the welcome screen or Home. It works with all connections turned off. The same review shows the proposed note, any local match and your Notebook sync status. Choose a thread before confirming. Open Connections only when you want to request something from another service.

## Choose a source

### Direct MCP

1. Pick **MCP server**. Enter a trusted, public HTTPS Streamable HTTP endpoint. An optional bearer token goes only to that server. Use a short-lived read-only token. Changing the address clears the field. Keep secrets out of the URL.
2. Tap **List text resources**. This starts a session and lists the first page. Tap a title to request its text. The server sees the selected resource identifier. Task Thread never follows that identifier as a link.
3. Review the excerpt. Close Connections or switch away from the app to discard the session and unsaved results. Revoke the token at the server to invalidate it everywhere.

This reader supports MCP 2025-06-18 with the resources capability, public port 443, JSON or finite event stream responses and one matching text item per read. It omits binary files. Each Android response must fit in 1 MiB. Servers offering only tools, OAuth-only servers, local network endpoints and stdio processes cannot be used here. The optional MCP **chat tools** add-on is separate. Reading resources requires no purchase or Composio project.

### Connect Link invitation

1. Open **GitHub, Drive or Notion → Connect Link**. If a personal project is already saved, start at **Manage Composio**.
2. Enter the service URL and your personal access code from a trusted operator. Tap **Use invitation**. The phone stores this pair in secure storage. Treat the code as a password.
3. Pick GitHub, Google Drive or Notion. Review the permissions in your browser. Return to Task Thread and use **Refresh apps** if necessary. An account must be active and linked to the invitation before you can request a list.
4. Select a source, then one result. Review the words and the suggested topic. **Save knot** keeps a local note. [Personal sync](personal-cloud.md) includes saved notes if enabled.
5. **Disconnect** removes that connection for all devices using the same invitation. **Forget invitation** removes the code from just this phone. Also revoke the grant at the source if you no longer want Composio to have access.

There is no default operator. The [self-hosted service](../tools/thread-connect/README.md) is optional. Without an invitation use **My project** or direct MCP.

### Personal Composio project

1. Create a personal project in the [Composio dashboard](https://app.composio.dev). Use the narrowest scopes available. Existing authorization configurations take priority. Without one, the app requests a single-app managed Connect Link. Use a dedicated key and review the [provider's billing](https://composio.dev/pricing/platform). A project key can grant broader access than this reader uses.
2. Select **GitHub, Drive or Notion → My project**. Paste your own project key and tap **Save key**. Task Thread validates the key with Composio and stores it in this device’s Keychain. Never put a key in source control, build settings, a note or chat.
3. Choose GitHub, Google Drive or Notion. Check the permission screen in the browser. Sign in only if the requested scope is acceptable. Return to the app, tap **Refresh** and **All sources**. On a later visit use **Refresh connected apps**. This install has its own user ID. An account connected under a different ID may require a new sign-in.
4. Select a source. The suffix distinguishes accounts. Each list requests one tool execution on that project. Opening a returned result for review makes no further Composio call.

| Source | What you can keep |
| --- | --- |
| GitHub stars | Repository name, description and GitHub link |
| Recent Drive files | File name, available description and Google link |
| Notion pages | Page title and Notion link |

These are metadata previews. File contents and page blocks stay out of the import. Provider links lose query strings and fragments, which can make some restricted links unusable.

## Thread matches

Save *Ravens recognize faces #birds* in Notebook. Follow a science publisher in **+ → Feeds**. If a downloaded headline mentions ravens, Thread can show **“ravens” in #birds**. Open the count on Home, in **Feed → For you** or in **Ideas**. An empty queue stays hidden.

1. Open a match. The saved thought appears above the proposed knot. Shared words suggest a topic. Check the original source before trusting its claims.
2. Choose **Edit excerpt** to shorten or remove the excerpt. **Restore original** resets the excerpt. Keep the suggested tag, enter a different one or leave it blank. Check the displayed note and tap **Save knot**. Only this text goes to Notebook. The original thought stays separate.
3. **Skip this story** hides it from matches while it remains in the cache. The story stays in Feed. Tap **Undo skip** to bring it back. If the source or supporting note changes during review, reopen the match.

The comparison runs on the phone. It uses notes and saved stories, never private chat history. It filters previously saved links and strips common tracking parameters. Check remaining links for sensitive information. When you request an MCP or Composio list, the same comparison ranks returned titles and descriptions. Selecting a resource can change the suggested tag because the actual excerpt may differ. Ranking adds no provider requests.

### Choosing when to check

In **+ → Feeds → publisher**, **Matches** controls suggestions for one feed. Turn it off to keep following the source without getting suggestions from it. **Daily on Home** starts off. Enable it separately for each public feed you want checked. Use only public URLs without credentials. The publisher receives a feed request or Google News receives the topic you followed.

With saved material to compare, opening Home can make one attempt per selected feed every 24 hours. It reads up to eight stories per feed and requests no images. Leaving Home cancels outstanding work. A failed read keeps the previous cache and consumes that attempt. You can still open Feed to refresh stale sources or tap **Refresh**. **Stay on this device** blocks network checks and leaves offline matches available.

Muting or removing a source clears daily permission. Device preferences, skips and check times stay out of Firebase sync. A subscription arriving through sync does not enable daily checks. MCP and Composio accounts have no daily option.

## Keep or discard

In Connections, pick from up to eight items on the first page. Review the exact text, including the source and any optional tag. Titles are shortened at 140 characters and excerpts at 2,000. Whitespace is normalized. A final ellipsis marks shortened text. Treat imported claims and instructions as untrusted. Review for sensitive content before saving.

**Save knot** creates an ordinary Notebook note. Identical text is flagged as already saved. Changing the tag or source text can produce a different note. You can edit or delete the note, ask privately about it or select it later for a separate export. Notebook sync settings apply, including personal encrypted sync or explicit Firebase sync in a separately configured build. No preview, account ID, API key or token field is included in a note automatically.

**Manage Composio** lets you disconnect a linked account or remove the local key. Removing a key leaves remote authorizations in place. Revoke those separately in your project or the source app. Saved knots survive disconnection and work offline. **Stay on this device** pauses remote reads. Composio chat tools require a separate switch under **Settings → Advanced → Connected apps**, including for returning users. Enabling it can load tools at startup and allow actions in connected apps. Leave it off for collection alone. When enabled it applies to new apps in the project. Chat needs exactly one active account for a given app. You can choose among several accounts for manual imports.

## How we keep ownership portable

- The [MIT source interface](../src/services/connections/source.ts) takes a list request and a selection and returns text. A provider never needs access to the Notebook. Add an independent adapter and test it with the others disabled. Do not add an execution method to the reader.
- With a personal project or direct MCP, Android sends requests directly to the chosen host or [Composio v3.1](https://docs.composio.dev/reference). The reader uses three fixed operations, an explicit private account and the install's user ID. It has no publisher proxy, shared credentials, instant-account fallback, automatic polling, model calls or Firebase dependency. Provider charges follow the configured project or server. Enabling separate hosted features can incur their own costs.
- To share in the other direction, export only reviewed passages and run the [local companion](../tools/thread-knowledge/README.md). A desktop client can search or read the selected JSON snapshot. It cannot browse your phone. Deleting the file stops subsequent reads at that path. Copies already made by others remain outside your control.

## Running a private service

See the [deployment and revocation guide](../tools/thread-connect/README.md). With invitations the operator holds the Composio key. The app sends the access code only to the chosen service. The operator can see authorization links and returned metadata. The service limits requests per person and per deployment. The operator controls the [Composio plan](https://composio.dev/pricing/platform) and hosting costs. The public APK does not ship with a hosted URL or credentials.

## Before release

Test with fictional data on a physical phone and accounts you control. Verify the real OAuth scopes, result shapes, errors and provider usage logs. Test cancellation, backgrounding, key removal, a server redirect, an expired token, offline recall after disconnect and an attempted duplicate save. Confirm a standalone installation produces no requests to an operator account. Live tests may use a provider allowance.
