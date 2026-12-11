# Proposal

## Why

The owner asked on 2026-12-11, as TASK-2: "Can we make it so linkedIn links opens in mobile app when using my phone? I especially encounter this when using Sieve via a bookmark added to my home screen that it opens the inline browser instead of the linkedIn app that is on my phone".

Sieve opened from the home screen of an iPhone opens a link to another site in an in-app browser. iOS never hands a link from that browser to an app, so a LinkedIn job opens on a LinkedIn page where the owner is not signed in. The LinkedIn app on the same phone is signed in, and it can save and apply.

## What Changes

- In the home-screen web app, a link to a LinkedIn job opens the job in the LinkedIn app. The link uses the app's own address, `linkedin://job/<id>`, with the job ID from the posting's URL. Sieve stays on the page it showed.
- This holds for the three links that lead to a posting: Open posting in the detail view, the LinkedIn link in the Sources tile, and Open posting in the application panel of the board.
- The hidden text of such a link says "opens in the LinkedIn app" in place of "opens in a new tab".
- In a browser tab, on a computer or on a phone, the links work as before: the web page opens in a new tab. A posting from another source works as before everywhere.
- GLOSSARY.md gets the terms *Home-screen web app* and *LinkedIn app link*, with this proposal. DESIGN.md says how a LinkedIn link behaves in the home-screen web app.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `job-browsing`: *LinkedIn jobs open in the LinkedIn app* is new. It sets where a link to a posting opens, in the home-screen web app and elsewhere.

## Impact

- Client: a new module `src/client/src/lib/postingLink.ts` finds the job ID in a LinkedIn URL and tells whether sieve runs as the home-screen web app. `src/client/src/features/jobs/DetailPanel.tsx` and `src/client/src/features/board/ApplicationPanel.tsx` render their posting links through it. The `o` key in `src/client/src/features/jobs/JobsPage.tsx` opens the same address.
- Tests: `postingLink.test.ts`, `DetailPanel.test.tsx`, `BoardPage.test.tsx`. The coverage map `e2e/coverage/job-browsing.json`.
- Docs: GLOSSARY.md, DESIGN.md. GLOSSARY.md also moves the definitions of *Verdict* and *Verdict filter* to the line after the term, the form that `spec-checks claims` reads.
- No server change, no data change, no migration.

## Decisions for the owner

- **Only in the home-screen web app.** In a Safari tab, iOS asks "Open in LinkedIn?" before each app address. The owner's problem is the home-screen web app, so a Safari tab keeps the web link.
- **iPhone and iPad only.** Android has no home-screen bookmark of this kind in the owner's use. An Android phone keeps the web link.
- **Every LinkedIn job link goes to the app, also the one in the Sources tile.** The home-screen web app then has no link to LinkedIn's web page. A Safari tab still has one.
- **No fallback when the app is missing.** Without the LinkedIn app, iOS cannot open the address, and nothing happens. Sieve has one user, who has the app. A fallback timer would also fire while iOS asks "Open in LinkedIn?", and open the web page as well.
- **The address form `linkedin://job/<id>` needs a test on the owner's phone.** LinkedIn does not document its app addresses. One open-source library uses this form. The owner tries it in Safari before apply starts. When the app opens on the wrong screen, the form changes before apply.

## Claims checked

`spec-checks claims` found no claim that shares the change's terms, because no spec names the home-screen web app yet. So the SHALL sentences with an absolute word or a list that name links, sources or the posting's page were read by hand.

- job-browsing › Job detail view: "The detail view SHALL show … links to every source". Every source keeps its link. In the home-screen web app the LinkedIn link leads to the app. No conflict.
- job-ingestion › Posting normalization: "The system SHALL store every accepted posting in one common shape: … link …". The stored link stays the web URL. The client derives the LinkedIn app link from it. No conflict.
- job-ingestion › Duplicates stay out of ranking: "The primary record SHALL list every source that carries the job". The list is unchanged. No conflict.
- notifications › Notification content: "a link that opens the posting in the application". That link leads into sieve, not to the web page of a posting, so the new requirement does not cover it. No conflict.
