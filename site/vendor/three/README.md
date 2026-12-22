three.js 0.188.0 (MIT, see `LICENSE`), from the `three` npm package, bundled with
esbuild so that only the classes `site/journey.mjs`, `site/house.mjs`, `site/grounds.mjs` and `site/cubes.mjs` use are kept. To add one, list it
in `entry.js` as `export { ... } from 'three';` and run
`esbuild entry.js --bundle --minify --format=esm --legal-comments=eof --outfile=three.mjs`.
