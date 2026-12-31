# Marp Slides

Run `npm ci --ignore-scripts` and `npm run build` here with Node 26. This entry point and the shared Markdown helpers in `../markdown` produce the panel, runtime tools and manifest in `../../plugins/marp`. The guide and market files live there directly.

The renderer uses the MIT-licensed lightweight @marp-team/marp-core. It accepts plain Markdown slides, the default, gaia and uncover themes and the lead and invert slide classes. Only text and basic formatting elements enter the slide DOM. Built-in themes use system fonts. The build removes theme font imports, links to optional CDNs and the legacy dynamic global lookup in a bundled dependency. The page carries the license notices from the actual bundled modules.

The HTML export includes its player. PDF and PPTX use the same rendered JPEG for each page. Text in those two files is not editable. PPTX is packaged in memory using the MIT-licensed fflate library. The plugin does not require an external program or network permission.
