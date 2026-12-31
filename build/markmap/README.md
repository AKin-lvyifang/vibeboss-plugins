# Markmap Mind Map

Run `npm ci --ignore-scripts` and `npm run build` here with Node 26. The build combines the local entry point, the shared Markdown plugin files in `../markdown`, and the locked production dependencies. The four runtime files are in `../../plugins/markmap`. The guide and market materials are maintained directly there.

The MIT-licensed markmap-view renderer lays out escaped labels from markdown-it block tokens. The plugin uses system fonts. The renderer includes d3-flextree (WTFPL v2). Its notice and the licenses of the modules included in the bundle are in the notices template of panel.html. The adapter removes the unused CDN selector and keeps only the D3 category palette used by Markmap.
