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
