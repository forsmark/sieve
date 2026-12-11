# Glossary

The words of this domain. They are binding in code, specs, issues and commit
messages. One name per thing: when a word is here, use it and no synonym.

Each term is a line `**Term**:` followed by its definition. `spec-checks claims`
reads these lines to find the specs a change could contradict.

<!-- Add terms when a change introduces them. The domain-modeling skill helps. -->

**Home-screen web app**:
Sieve opened from its icon on the home screen of an iPhone or iPad. It runs in its own window, without the bars of Safari, and iOS sets `navigator.standalone` there. A link to another site opens in an in-app browser, which never hands the link to an app.

**LinkedIn app link**:
The address `linkedin://job/<id>` that opens a LinkedIn job in the LinkedIn app. `<id>` is the job ID at the end of the posting's LinkedIn URL.

**Verdict**:
The conclusion of an expanded analysis on whether to apply to a posting, as `match-analysis` defines it in *Analysis content*.

**Verdict filter**:
The filter of the job list that shows only the postings whose stored analysis has one of the chosen verdicts, or that have no verdict. In the interface it is the Analysis group of the filters.
