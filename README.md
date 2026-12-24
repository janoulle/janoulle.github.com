janoulle.github.com
===================


## Security maintenance

Active font, widget, search and analytics URLs use HTTPS. Internal canonical
URLs use the existing `janoulle.github.io` Pages destination. Historical content
and images stay in place. No provider account, analytics setting, Pages setting
or live publication is changed by preparing this PR.

Use Node 26.15.1 from `.nvmrc` and the committed npm lock on a disposable machine.
Run `npm ci --ignore-scripts` and `npm run test:browser`. Hosted checks render all
six tracked pages at desktop and mobile sizes, exercise the existing blog menu,
and require no browser runtime errors or active HTTP assets. Real HTML/scripts
are loaded through an isolated synthetic origin; external font/widget/analytics
responses are empty fixtures. Tests and scans have kernel networking disabled.
No owner-Mac code, accounts or media requests are used.

The pinned vendored-JavaScript and offline dependency checks include affected
and patched controls. A successful scan covers detected versions, not unknown
bundle identities or the deployed site. Live Pages publication, HTTPS enforcement
and current provider integrations remain separate operational verification.
The existing Pages site publishes `master`, so merging changes its public content.
Do not describe local or hosted fixture results as a production deployment.


The retained bookmark widget creates DOM nodes and sets text content instead
of building HTML from feed fields. Normal HTTP/HTTPS bookmark links remain
available; script, malformed and credential-bearing URLs stay plain text.
Tag path values use the standard URI encoder. Synthetic desktop/mobile checks
exercise the actual script with markup-like labels and notes, unsafe URLs,
replacement and empty states. They do not contact Pinboard or read bookmarks.
