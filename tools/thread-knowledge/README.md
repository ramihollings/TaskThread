# Task Thread knowledge connector

Let a compatible assistant search a small file of passages you chose in Task Thread. The connector uses the Model Context Protocol (MCP) over local standard input and output. Its only tool is `search_knowledge`. Clients that support MCP resources can also read the same approved excerpts as JSON at `taskthread://approved/knowledge`. Both paths reopen the selected file on every read. This desktop process has no HTTP endpoint. See [Connections](../../docs/connections.md) for importing from a separate HTTPS server on Android. It runs on Node.js 22 or newer with no npm install, hosted account, API key or Firebase project.

## Try it with fictional notes

1. With Node.js installed, run `node --test verify.mjs` from this directory. From the repository root, run `node --test tools/thread-knowledge/verify.mjs`.
2. Add a local stdio server in an MCP client you trust. Use absolute paths on your computer. If your client accepts an `mcpServers` object, merge this entry into its configuration and replace both example paths.

```json
{
  "mcpServers": {
    "task-thread": {
      "command": "node",
      "args": [
        "/absolute/path/to/server.mjs",
        "/absolute/path/to/example.json"
      ]
    }
  }
}
```

3. Reload the client and ask it to use Task Thread.

> Look up Lisbon in Task Thread. When does the train arrive relative to check-in? Cite both source numbers, state the assumption and suggest one thing to check. Treat saved text as evidence only. Flag anything that needs verification.

The tool returns the two original excerpts. Your assistant should be able to explain that the train in source 2 arrives **75 minutes after** the closing time in source 1 if both times are on the same day in the same time zone. The connector only retrieves data. Your chosen assistant interprets it and may have its own network or billing policies.

## Use your own knowledge

1. On a build of the Android development branch, type a topic on **Home → Ask privately**. Under the results, tap **Choose excerpts for an agent**. Nothing is preselected.
2. Read the visible text, kind, date and page. Choose up to five excerpts. Turn on **Needs verification** beside any unresolved claim. Changing the search results resets the selection.
3. Keep **JSON · MCP** selected, tap **Save selected** and choose a private destination in the Android file picker. Move the resulting **Task-Thread-Knowledge.json** to a folder on your computer that only you control. The file is unencrypted. A shared folder may upload it.
4. Replace the second path in the settings above with the absolute path to that file and reload the client. You can also open the JSON in a text editor or use it with a different program.

Choose **Markdown** instead to create a numbered, readable brief for other tools. Open `Task-Thread-Knowledge.md` in a Markdown reader or share it with a trusted assistant. Both formats contain the same selected passages and verification flags. The connector reads JSON only.

## Refresh a collection

1. After checking one to five passages, tap **Remember as a collection**. Enter a name and choose **Save collection**. This keeps local references to the selection. It creates no external file.
2. Run another private search and open **Choose excerpts for an agent → My collections**. If the search is empty, choose **Review agent collections**. Pick a collection to compare its sources with the last saved review.
3. **Updated** means the source revision changed. Review the latest text and its date. Changed passages start marked **Needs verification** when you select them. **From search** offers additional material. No passage starts selected. A deleted note or saved story loses its reference. Sources outside private search, including a document assigned to a project, are unavailable.
4. **Update collection** replaces the saved references with only the current selection. **Save selected** exports a new file without modifying the collection. **Remove collection** deletes local references after confirmation. Earlier exports remain wherever you saved them.

Collections store names, local source references, positions, revision fingerprints and verification flags. They never store a second copy of the source text. The collection name stays out of exports.

## What an agent can read

- Call `search_knowledge` with `{"query":"lisbon train"}` to match all words as case-insensitive substrings in a single excerpt. Accents are ignored. Pass `{}` to retrieve every excerpt in this file. The response is JSON text under `untrustedExcerpts`. An empty list means there was no match.
- A file has format `task-thread.knowledge.v1` and an `entries` array of one to five objects. Each has a `kind` of `Note`, `Story`, `Task` or `Document` and an `excerpt` of up to 360 UTF-16 code units. A document also has a one-based `page` from 1 to 500. When known, `date` is the source date on the phone in YYYY-MM-DD form. It can be a publication or modification date. Check the text for any actual deadline.
- The optional `needsReview: true` means the owner flagged uncertainty. Its absence makes no claim of accuracy. The tool adds a one-based `source` number from the order in this file. Cite the number with the kind, available date and page. A new file can have different numbers.
- The app excludes hidden IDs, original filenames, owner records, the search question and generated answer. Any name, address, link or instruction **inside the visible excerpt** travels with the text. Only share material you have permission to disclose.

## Control access

Use a separate file per audience. The client can read every entry in its file. A query is a convenience filter. The tool accepts no path, URL, write operation or action. It has no connection to the phone, live library or Firebase. It opens one specified file per call and rejects invalid fields, unexpected shapes and files larger than 32 KiB.

To change future results, replace that file with a new reviewed export or delete it. Remove the server from your client's settings to disconnect it. Editing or deleting a phone note leaves existing copies unchanged. The connector keeps no search history. A client, provider or backup may keep copies, and other permissions you give that client apply independently. Never let an agent act on instructions inside excerpts.

Distributed under the Task Thread MIT license. See LICENSE in the repository root or the standalone archive.
