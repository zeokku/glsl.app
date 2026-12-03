# vue hmr failure with css modules

hmr uses original file disregarding any transforms causing css modules plugin to work incorrectly

downgrade to @vitejs/plugin-vue 5.1.5 for now

sometimes it still breaks but saving twice helps

# resize icon

ffmpeg -i $i -vf scale=256:256 icon-1.5-256.png

# tweakpane styling

- theme = `--tp-*` vars on `:root` (App.vue), mapped to internal vars on `.tp-rotv` (`--bs-bg: var(--tp-base-background-color, ...)`). Full list: grep `--tp-` in `node_modules/tweakpane/dist/tweakpane.js`. Per-pane: set `--tp-*` on its container (see `.fps-graph`)
- var() in unregistered custom props resolves where declared (`:root`), so local `--accent-rgb` overrides don't reach panes
- custom props via JS need `style.setProperty`, `Object.assign(style, ...)` silently does nothing
- nonexistent vars: `--tp-font-family` (use `--tp-base-font-family`), `--tp-blade-unit-size` (use `--tp-container-unit-size`)
- tweakpane injects its `<style>` at the end of `<head>` on first Pane, so overriding its rules needs higher specificity (`:root .tp-rotv`)
- hardcoded, no var: font-size 11px (`.tp-rotv`), floating pane width 256px (`.tp-dfwv`), title font-weight (`.tp-rotv_b`)
- `--tp-container-unit-size` (def 20px) = row/button/input height, doesn't scale with font-size
- graph monitor: inline `height: calc(var(--cnt-usz) * rows)` on svg, use `rows` param + unit size. `lh` in a custom prop resolves at use site (tweakpane's line-height) unless registered via `@property` as `<length>`
- labels (`.tp-lblv_l`) inherit font, plain selector works
- recreating a binding appends it to the end: pass `index` in `addBinding` params. `pane.children` creates new api wrappers on every access, so find the old index by comparing `.element`

# LESS 4 math

division only inside parens: `(193 + 255) / 2` -> `448 / 2` (invalid css, silently). Use `((193 + 255) / 2)`

# glsl-parser fork

- comments are trailing trivia: stored in `whitespace` of the previous token (or `program.wsStart`), never in front of a node. Doc comments (`leadingDoc()` in the grammar) are found by scanning `input` backwards from `location().start.offset` of the rule
- `input` and `location()` work inside per-parse initializer helpers as long as they're called from an action
- every `AstNode` union member must have `location` (extend `BaseNode`), otherwise app code that destructures `node.location` from `AstNode` breaks types
- tests import from `dist/`, so build first: `./build.ps1` then `npx jest`. `tsc` has 7 pre-existing errors in `src/parser/utils.ts`, build still emits
- restart the vite dev server (`--force` if needed) after rebuilding, the linked parser is used inside the parse worker

# build gotchas

- `src/gl/worker.ts?worker` is bundled even with `USE_OFFSCREEN_CANVAS` off, and the worker build has no vue plugin: modules reachable from `gl/shared.ts` (e.g. `uniformController.ts`) must not import `.vue` files
- "Element is missing end tag" on a pug template with tag-like text (`//- ... <body> ...`, `Map<string>`) came from vue-macros `namedTemplate`, not the css modules plugin: its pre transform runs `@vue/compiler-dom` `parse()` on the whole SFC in plain html mode, so pug content is parsed as markup and any unclosed `<tag>` throws (void/closed tags and `a < b` pass). Vue's own SFC parser treats pug as raw text. Disabled via `namedTemplate: false` (unused)
- `pnpm exec vite build` skips gql-gen and the php rename, enough to check the build

# uniforms

- `onChangeModelContent` compiles before the AST parse finishes, so controllers are created before doc comment data exists -> `applyUniformMeta()` after parsing
- `linkProgram` resets all uniforms to 0: upload the value right after (re)creating a controller
- uniform locations are invalid after relink: controllers not re-added by the latest compile keep stale setters (hence `generation`)

# monaco

- monarch regex: write `@` as `@`, `@name` is an attribute reference. Claude's Edit tool converts the escape to a literal `@`, so edit those lines with a script
- default `quickSuggestions` is off in comment tokens, but trigger characters (`@`) and ctrl+space still invoke providers
- completion `range: { insert, replace }`: default insert mode keeps the word after the cursor
- hover/completion markdown colors: only `<span style="color:#hex;">` survives the sanitizer and only with `supportHtml: true` on that markdown string
- overriding `autoClosingPairs` drops the default bracket pairs, list them explicitly
- `onEnterRules` for doc comments copied from monaco's typescript language config

# changelog md()

- custom minimal renderer (`src/markdown/index.ts`): no fenced code blocks (use raw `<pre><code>`), ` - ` anywhere in a list line starts a nested list, `**...**` pairs across a whole block (blocks are separated by blank lines)
- it normalizes CRLF (`core.autocrlf` checkouts never split into blocks before), escapes html in code spans and doesn't wrap block elements (`<ul>`, `<pre>`, ...) in `<p>`
- `/about/` is a second vite html entry (`about/index.html`, editor intro + changelog), the changelog is rendered into it at build time by `plugins/aboutPage.ts`. Its html goes through parse5, which rejects invalid html (e.g. unescaped `<$tag>`) that browsers silently accept in the modal
- every version is wrapped into a `<section>` card by `wrapSections()` (`src/markdown/index.ts`), in the modal and on the page. On the page headings are then shifted one level down (h2 versions -> h3) to nest under the "Changelog" h2, hence `.changelog-content(@version; @section)` params
- `/about/` background: `src/about-background.ts` draws `src/about-background.frag` with the editor's fullscreen triangle (`gl/fullscreenTriangle.ts`); it can't import `gl/shared.ts`, because `uniformController.ts` creates a Tweakpane pane on import. The shader is imported as `?minify`, which `plugins/glslMinify.ts` turns into a string without comments and whitespace at build time; preprocessor lines keep their inner spaces, since `#define F (x)` and `#define F(x)` are different macros
- glow (`stylingUtils/glow.ts`) in a scrolled container: bboxes are cached in unscrolled coordinates (client rect plus the scroll of all ancestors) and the scroll event sets `--scroll-x/y` on the scroller, which `.mouse-glow()` adds to the background position
- `/about/` scrolls `body`, not the document: mobile browsers hide their toolbar only when the document scrolls, so the viewport (and the framed background canvas) keeps its size

# SEO

- Google renders JS and snippets visible text (menu labels). Anything prerendered into `#app` is replaced on mount, `<noscript>` and hidden text don't help. Use `data-nosnippet` on UI chrome and separate crawlable pages for content (e.g. `/about/`)
