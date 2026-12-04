# DO NOT CREATE .env WITH CMD !!!!!!!!!!!!!!!!!!!!!!!

it won't work and impossible to figure what's wrong

THIS WON'T WORK!!!
`echo 'APP_GQL_ENDPOINT="https://glslapp.gamerzero.dev/graphql"' > .env`

https://github.com/vitejs/vite/issues/15776#issuecomment-1922121560

## Driving the app with Playwright (Windows)

- Run the Playwright driver with Node, not Bun: under Bun 1.3.5 on Windows both `chromium.launch` (pipe transport) and `connectOverCDP` (WebSocket) hang. Bun is fine for side servers (e.g. CORS fixtures).
- The cached Playwright Chromium (`ms-playwright/chromium-1071`) is too old for the app (no `Promise.withResolvers`, the page never boots). Use `channel: "msedge"`.
- Navigate with `waitUntil: "commit"` and wait for `.monaco-editor`: on the dev server the `load` event did not fire within 30 s.
- A fresh profile opens the changelog modal, which intercepts clicks. Press Escape until no `.CModal__wrap` is visible.

## Include parsing and `#if` branches

- Include code is parsed by `@shaderfrog/glsl-parser` without preprocessing, so both sides of an `#if`/`#else` stay in the text. Lygia's `generative/voronoise` opens a `for (…) {` in each branch and closes it once after `#endif`, so its parse fails. A failing include is now cached as `null` and skipped (`parseInclude` in `editor.ts`), and its `#include` line gets a warning marker (the shader still compiles) under the `include-parse` owner (compilation markers use `owner` and would overwrite a shared owner); before, it aborted the whole IntelliSense update.
- Preprocessing includes before parsing was decided against for now. Each include is parsed on its own, so macros defined in the user's code or in other includes are invisible to it, and the branches it picks could differ from what the GL compiler sees. Library code with balanced `#if` branches parses fine as is. Besides, the fork's preprocessor (`preprocess(code, { preserveComments: true })`) crashes with `null is not an object (evaluating 'node.type')` on a comment after a conditional's identifier (`#ifndef X // note`, found in lygia `math/const`), and `lighting/pbr` fails too. Without `preserveComments` it doesn't crash, but the `/** */` doc comments used for include hovers are lost.
