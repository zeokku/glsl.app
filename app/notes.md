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

# LESS 4 math

division only inside parens: `(193 + 255) / 2` -> `448 / 2` (invalid css, silently). Use `((193 + 255) / 2)`
