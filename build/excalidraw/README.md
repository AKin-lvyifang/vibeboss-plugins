# Excalidraw Whiteboard build

Use Node 22 and npm 10 in this directory. Run `npm ci --ignore-scripts`, then `npm run build`. The build writes `plugin.json` and the self-contained `panel.html` into `../../plugins/excalidraw`. The other two runtime files, `tools.js` and `SKILL.md`, are maintained directly there. The host must support a 50 MB plugin page and user-initiated MCP Apps downloads.

The production adapter targets @excalidraw/excalidraw 0.18.1. It removes network configuration, online library requests, image processing, font downloads, Wasm subsetting and all language bundles except Chinese and English. The card runs a small SVG renderer. The editor initializes only on the panel and full page. When upgrading, check the pinned chunk names, asset URLs, font inventory, editor actions and export paths again.

## Redistribution

The plugin source is covered by the repository license. The generated page carries the notices for the bundled modules in its copyright template. The build reads their license files from the installed packages. The Radix primitives notice is maintained in `licenses/radix.txt` because those npm bundles omit the license file. The upstream [Excalidraw license](https://github.com/excalidraw/excalidraw/blob/v0.18.1/LICENSE) is included verbatim.

The font files are the original WOFF2 files shipped in the pinned package. `Fonts-LICENSE.txt` contains the font copyright notices and license terms. The [upstream font descriptors](https://github.com/excalidraw/excalidraw/tree/v0.18.1/packages/excalidraw/fonts) and the WOFF2 name tables identify the following licenses.

| Family | WOFF2 files | License |
| --- | ---: | --- |
| Xiaolai SC | 209 | SIL OFL 1.1 |
| Assistant | 4 | SIL OFL 1.1 |
| Comic Shanns | 4 | MIT |
| Excalifont | 7 | SIL OFL 1.1 |
| Lilita One | 2 | SIL OFL 1.1 |
| Nunito | 5 | SIL OFL 1.1 |
| Virgil | 1 | SIL OFL 1.1 |

The OFL permits bundling and redistribution with the software when the copyright notices and license accompany it. Fonts remain under their own licenses. No separate Cascadia or Liberation font binaries are distributed. The Excalidraw name identifies the upstream project and does not imply endorsement.
