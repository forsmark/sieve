# Design

## Context

Three links lead to the web page of a posting. Each is an `<a target="_blank" rel="noopener noreferrer">` with the stored URL:

- Open posting in the header of `DetailPanel.tsx`,
- each source link in the Sources tile of `DetailPanel.tsx`,
- Open posting in the header of `ApplicationPanel.tsx`, with the URL of the application's copy.

The `o` key in `JobsPage.tsx` calls `window.open(url, '_blank', 'noopener,noreferrer')` for the posting under the cursor.

The LinkedIn adapter stores the URL of a search card without its query, such as `https://dk.linkedin.com/jobs/view/software-engineer-at-nordea-4488881572`. The host carries a country, and the last part of the path ends in the job ID. The posting's external ID is the same number, but the client gets only the URL, so the client reads the ID from the URL.

In the home-screen web app, iOS opens a link with `target="_blank"` to another site in an in-app browser. Universal Links, the https addresses that an app claims, do not open the app from there. A custom scheme address, such as `linkedin://…`, goes to the app that registered it.

## Goals / Non-Goals

**Goals:**

- One function decides the address and the target of a posting link, and all four places use it.
- Tests can switch the home-screen web app on and off.

**Non-Goals:**

- Other apps, such as an app for Jobindex. No other source has one that the owner uses.
- Android. Its intent addresses could do the same, but the owner uses an iPhone.
- A fallback to the web page when the app is missing.

## Decisions

**Detect the home-screen web app with `navigator.standalone`.** iOS sets `navigator.standalone` to `true` only in a web app opened from the home screen, and no other browser has the property. The media query `(display-mode: standalone)` also matches an installed web app on Android and on a computer, where `linkedin://` is no app address. A test stubs the property with `Object.defineProperty`, through a helper beside `mockMedia` in `src/client/src/test/`.

**Read the job ID with one pattern.** The host is `linkedin.com` or ends in `.linkedin.com`. The path is `/jobs/view/<id>` or `/jobs/view/<words>-<id>`, with or without a closing slash. `<id>` is the digits at the end. Any other URL gets no app address, so it keeps its web link. The alternative, an `appUrl` field from the server, puts a client concern in the API for one regex.

**Address form `linkedin://job/<id>`.** It is the form that the open-source library universal-app-opener builds for a LinkedIn job on iOS. LinkedIn documents no app addresses. The owner tests the form on the phone before apply starts, see proposal.md.

**Open the app address in the same window, with no `target`.** A custom scheme in a new window would open the in-app browser on an address it cannot show. In the same window iOS hands the address to the app, and the page of sieve stays as it was, because no page loads. The link drops `rel` too, since no new window opens.

**One module `src/client/src/lib/postingLink.ts`.** It exports `linkedInJobId(url)`, `isHomeScreenApp()`, `postingLinkProps(url)`, which returns `href`, `target`, `rel` and the hidden text, and `openPosting(url)` for the `o` key. `postingLinkProps` reads `isHomeScreenApp()` on each render. The value never changes while the page lives, so no hook or state is needed.

**The hidden text says where the link goes.** "(opens in a new tab)" becomes "(opens in the LinkedIn app)" for an app address, so a screen reader user knows sieve stays behind.

## Risks / Trade-offs

- [The address form lands on the wrong screen, or LinkedIn drops it in a later app version] → The owner tests it before apply. When it breaks later, the fix is one string in `postingLink.ts`.
- [iOS asks "Open in LinkedIn?" before each app address] → One tap more than a plain link. iOS asks this in Safari. In the home-screen web app it may not ask. The owner sees which on the phone.
- [The LinkedIn app is missing] → Nothing happens on a tap. Sieve has one user, who has the app. A Safari tab still opens the web page.
- [The home-screen web app loses its link to LinkedIn's web page] → A long press on the link shows the app address, not the web page. The owner can open sieve in Safari for the web page.

## Migration Plan

None. The change is in the client only. A new build ships it, and the home-screen web app picks it up on its next load.
