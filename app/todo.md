- code, name change => save
- code change => recompile
- editor code change => save
- compile on change + info log
- dynamic import processIncludes
- add new include app scope autocompletion
- sync shader library canvas rendering -> smooth scroll
- round rect mask in shader lib
- migrate to vue-macros package and disable betterDefine props
- resize new icon for PWA
- file button (new, load, export, share)
- info dropdown (changelog, github, discord)
- update localizations
- editor loading better icon

$ vue smoothies 2.0
use height: 0 on sticky, resize observe it's children, mutation observe

ideas:
random tetris loading (handle game over and explosions)

# 1.5.1

- language selection
- full shaders backup because fuck chrome profile reset

# 1.next

- uniforms
  bruh since we can use worker thread we wo't have document there, so instead we need to create bindings then send those values to the worker and worker updates values after all
  - tbh worker thread proved to be pretty useless as it still blocks html ui redraws and etc, so i'd vote to disable offscreen canvas in favor simpler uniforms code
- backbuffer
- glue https://twigl.app/

# modify peg parser to properly flat whitespace/comment array and format comments as nodes instead

```
/*
some def, js-doc like
*/
uniform float u_xxx;
```
