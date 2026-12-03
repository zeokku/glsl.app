# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

glsl.app: a browser-based WebGL2 GLSL fragment shader editor (Monaco + custom GLSL IntelliSense, `#include` composability, Tweakpane uniform controls, PWA/offline). Two parts:

- `app/`: Vue 3 + Vite frontend (TypeScript, pug templates, LESS/SCSS CSS modules). This is where nearly all work happens.
- `server/`: optional Kotlin Spring Boot 3 + Netflix DGS GraphQL backend (Postgres, GitHub OAuth2 → JWT http-only cookie). It is run with `docker-compose.yml` at the repo root (env vars listed in `.env.example`). The GraphQL schema at `server/src/main/resources/schema/schema.graphql` is the source of truth for frontend codegen.

## Commands (run from `app/`, pnpm)

```sh
pnpm i
pnpm run gql-gen          # regenerate src/gql/* from the server schema + gql`` docs in .vue files
pnpm run gql-gen:watch
pnpm run dev              # vite dev server on port 55555
pnpm run build            # gql-gen + vite build + rename dist/index.html -> dist/index.php (uses powershell)
pnpm run format           # prettier over src/**/*.{vue,ts}
pnpm exec vue-tsc --noEmit   # type-check (no script defined for it)
bun scripts/validate-loc.ts  # report locale keys missing/unknown relative to en.yaml
```

There is no test suite or linter for the frontend. The server uses Gradle (`server/gradlew build`).

### Setup gotchas

- `@shaderfrog/glsl-parser` is `link:..\..\glsl-parser`: a fork (`Lutymane/glsl-parser`, branch `modern-package+maps`) must be cloned and built **as a sibling of the repo root**, i.e. `../glsl-parser` relative to the repo. The link path is also forced in `pnpm-workspace.yaml` overrides.
- `monaco-editor` (pinned to 0.52.2) and `prettier-plugin-glsl` are patched via `app/patches/`. Bumping those versions requires redoing the patches.
- `app/.env` needs `APP_GQL_ENDPOINT` (e.g. `https://glslapp.gamerzero.dev/graphql`). Env prefixes `VITE_` and `APP_` are exposed. Do **not** create `.env` via `echo ... >` in cmd/PowerShell: the resulting encoding silently breaks Vite's dotenv parsing (see `notes.md`). Write the file with an editor or the Write tool.

## Architecture

### Rendering pipeline (`src/gl/`)

- `glContext.ts` is the facade used by the UI (`initGl`, `updateFragment`, `updateMouse`, `updateResolution`, `updateTexture`). It either runs GL on the main thread by dynamically importing `shared.ts`, or (when the compile-time define `USE_OFFSCREEN_CANVAS` is true and supported) transfers an `OffscreenCanvas` to `worker.ts` and proxies the same calls through `postMessage`.
- `shared.ts` owns the actual WebGL2 state: a fullscreen triangle with a fixed vertex shader (`src/default.vert`), recompiling only the fragment shader, the render loop/FPS, textures, and discovering user uniforms. It calls `addUniformController` (`src/uniformController.ts`, Tweakpane), which needs the DOM. That is why `USE_OFFSCREEN_CANVAS` is set to `false` in `vite.config.ts`. Keep both code paths in mind when changing the GL API.

### Editor (`src/editor.ts`, ~3000 lines)

This holds all Monaco integration: the GLSL language/tokenizer (`src/glsl-lang/`), completions (builtins from parsed OpenGL docs, Lygia functions from `parsedLygia.json`, `#include` path suggestions), hovers, rename (blocked for uniforms/inputs), inline Tweakpane value/color pickers, error line decorations from the GL info log, and formatting (`src/format.ts`, prettier-plugin-glsl, lazy-loaded). The GLSL AST comes from `src/parseGlsl.ts`, which runs the shaderfrog parser in a web worker (`workerParse.ts`). The `dev/` and `scripts/lygiaGen.js` files generate the data files in `src/glsl-lang/`.

`compileShader(code)` waits for `glInitialization` (exported from `Canvas.vue`), then calls `updateFragment`, then updates the decorations. Recompilation can be manual (`isManualRecompilation` from `InfoBar.vue`, `manualRecompilation` setting).

### Includes (`src/processIncludes.ts`)

`#include` lines are resolved before compilation. Angle-bracket includes are npm/module paths, fetched from the configurable `npmPackageProvider` (default unpkg); this is what makes Lygia work. Quoted includes are relative or absolute paths. Built-in virtual includes inject `shaderToy.glsl` / `glsl1.glsl` compatibility defines. Fetched modules are cached per session (`sessionResourceCache`) and optionally in IndexedDB. The function returns per-line include metadata (`IIncludesData`) that the editor uses for decorations and errors.

### State & persistence

- `src/storage2.ts`: IndexedDB (`glsl-app-db`) holds the `shaders` store (`IShader`) and the `cache` store (fetched modules). `utils/storeMigration2.ts` migrates the legacy DB and localStorage keys. Never break this migration path, because user shaders live only in the browser.
- `src/settings.ts`: localStorage-backed settings (`getSetting`/`setSettings`) with `DEFAULT_SETTINGS`.
- Shared reactive state is exported from the **non-setup `<script>` block of SFCs** (e.g. `currentShader`/`infoLog` in `App.vue`, `canvasFps`/`glInitialization` in `Canvas.vue`) and imported elsewhere as `import { x } from "@/App.vue"`. This is the project's pattern in place of a store library.

### Versioning

`currentVersion` in `src/main.ts` (`"MMmmPP"` format, e.g. `010502` = 1.5.2) drives the changelog modal (`src/markdown/changelog.md`). Bump it along with `package.json` when releasing. The build timestamp comes from the virtual module `"📅"` (a plugin in `vite.config.ts`).

### Production build output

The output is meant for PHP hosting. `index.html` gets a `<?php require "seo-header.php" ?>` prefix, and the `%title`/`%desc`/`%img` placeholders are replaced with PHP echoes. Use `<?=$x?>` and avoid `<?php` short tags. `publicDir` is disabled during build. The service worker filename must stay `sw.js` (a renamed SW would leave clients on the old one).

## Conventions

- Templates are **pug** (`<template lang="pug">`). Styles use CSS modules via `vite-plugin-vue-css-modules`.
- vue-macros reactivity transform is in use: `$ref`, `$shallowRef`, `$computed` without `.value`. `defineEmit` is enabled. `::` is the short v-model prefix. `betterDefine` is intentionally disabled.
- Import aliases: `@/` → `src/`, `+/` → `src/components/`. Icons: `import X from "octicons:<name>"` (custom plugin in `plugins/octicons.ts`). `.svg` imports become Vue components. Shader sources are imported with `?raw`, workers with `?worker`.
- i18n: `petite-vue-i18n` with YAML locales in `src/locales/` (`en.yaml` is the reference and contains translator context comments). The `?lang=` query param overrides the setting.
- `tsconfig` has `exactOptionalPropertyTypes: true`.
- Prettier: 100 cols, 2 spaces, `arrowParens: avoid`, `trailingComma: es5`.
- Production builds drop `console.*` (terser `drop_console`).
