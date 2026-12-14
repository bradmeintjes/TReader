# Vendored code

## foliate-js

`public/foliate-js/` is [foliate-js](https://github.com/johnfactotum/foliate-js) (MIT),
copied at a pinned commit (see `public/foliate-js/VERSION`). It renders EPUB, MOBI,
AZW3, FB2 and CBZ, and PDF through its bundled PDF.js. It is served as plain files and
loaded at runtime with `import()`, not bundled by Vite.

To update: clone foliate-js at the new commit, copy `LICENSE`, `README.md`, `*.js`
(except `eslint.config.js`, `rollup.config.js`, `reader.js`) and `vendor/` over the
folder, delete `vendor/**/*.map`, update `VERSION`, then run all tests.
