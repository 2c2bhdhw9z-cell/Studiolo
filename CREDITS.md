# Credits

Studiolo is written by its team. These outside building blocks are used, each under its own license:

| What | Used for | License | Where |
|---|---|---|---|
| [Preact](https://preactjs.com) 10.29.8 (preact, preact/hooks) | UI rendering | MIT | `web/vendor/preact.module.js`, `web/vendor/hooks.module.js` |
| [htm](https://github.com/developit/htm) 3.1.1 | JSX-like templates without a build step | Apache-2.0 | `web/vendor/htm.module.js` |
| [EB Garamond](https://github.com/octaviopardo/EBGaramond12) (via @fontsource/eb-garamond 6.0.1) | Display type | SIL OFL 1.1 | `web/theme/fonts/` |
| [Alegreya Sans](https://github.com/huertatipografica/Alegreya-Sans) (via @fontsource/alegreya-sans 6.0.1) | Interface type | SIL OFL 1.1 | `web/theme/fonts/` |
| [IBM Plex Mono](https://github.com/IBM/plex) (via @fontsource/ibm-plex-mono 6.0.1) | Monospace type | SIL OFL 1.1 | `web/theme/fonts/` |
| [marked](https://github.com/markedjs/marked) 18.4.4 | Markdown rendering in Commonplace | MIT | `web/vendor/marked.esm.js` |
| [DOMPurify](https://github.com/cure53/DOMPurify) 3.5.2 | Sanitising rendered HTML | Apache-2.0 or MPL-2.0 | `web/vendor/purify.esm.js` |
| Six books from [Project Gutenberg](https://www.gutenberg.org): Machiavelli, *The Prince* (tr. W. K. Marriott, [#1232](https://www.gutenberg.org/ebooks/1232)); Dante, *Inferno* (tr. H. W. Longfellow, [#1001](https://www.gutenberg.org/ebooks/1001)); Shakespeare, *Sonnets* ([#1041](https://www.gutenberg.org/ebooks/1041)); *Three Hundred Aesop's Fables* (tr. G. F. Townsend, [#21](https://www.gutenberg.org/ebooks/21)); *The Autobiography of Benvenuto Cellini* (tr. J. A. Symonds, [#4028](https://www.gutenberg.org/ebooks/4028)); Vasari, *Lives of the Most Eminent Painters, Sculptors and Architects*, Vol. IV (tr. G. du C. de Vere, [#28420](https://www.gutenberg.org/ebooks/28420)) | Lectern's sample Library, converted to Markdown | Public domain (US); Gutenberg licence header and footer removed | `web/apps/lectern/seed/files/Library/`, sources in `web/apps/lectern/seed/CONTENT.md` |
| Seven paintings from [Wikimedia Commons](https://commons.wikimedia.org): Antonello da Messina, Carpaccio, Botticelli (2), Leonardo, Raphael, Piero della Francesca | Loggia's sample Pictures, resized to 1600 px | Public domain (PD-Art) | `web/apps/loggia/seed/files/Pictures/`, file pages in `web/apps/loggia/seed/CONTENT.md` |
| Albrecht Dürer, *St Jerome in his Study* (1514), [National Gallery of Art](https://www.nga.gov) image via Wikimedia Commons | Loggia's sample Pictures | CC0 1.0 (NGA Open Access) | as above |
| *Studiolo from the Ducal Palace in Gubbio* (about 1478–82), [The Metropolitan Museum of Art](https://www.metmuseum.org/art/collection/search/198556), Rogers Fund 1939 | Loggia's sample Pictures | CC0 1.0 (The Met Open Access) | as above |
| Four Renaissance-style dances by the Studiolo team, synthesised by `server/tools/compose.mjs` | Cantoria's sample Music | Team's own work (no outside material) | `web/apps/cantoria/seed/files/Music/` |
