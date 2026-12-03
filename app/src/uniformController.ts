import { BindingApi } from "@tweakpane/core";
import { Pane } from "tweakpane";
import { getSetting } from "@/settings";
import type { UniformMeta } from "@/utils/docComment";

/**
 * uniform name => settings from its doc comment, filled by the editor after parsing
 */
export const uniformMeta = new Map<string, UniformMeta>();

// @note no container: tweakpane puts the pane into a floating `.tp-dfwv` wrapper on <body>
const uniformsPane = new Pane({
  title: "UNIFORMS",
});

// @note shown by the first controller, `PaneConfig` has no `hidden` option
uniformsPane.hidden = true;

/**
 * Drag the floating pane by its title. A plain click on the title still collapses/expands it.
 */
const makeDraggable = (pane: Pane) => {
  const wrapper = pane.element.parentElement!;
  const title = pane.element.querySelector<HTMLElement>(":scope > .tp-rotv_b")!;

  title.style.cursor = "move";
  title.style.touchAction = "none";

  let x = 0;
  let y = 0;
  let start: { px: number; py: number; x: number; y: number } | null = null;
  let dragged = false;

  title.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;

    start = { px: e.clientX, py: e.clientY, x, y };
    dragged = false;
    title.setPointerCapture(e.pointerId);
  });

  // @note keep the title inside the viewport so the pane can't be lost
  const moveTo = (nx: number, ny: number) => {
    const rect = wrapper.getBoundingClientRect();
    const left = rect.left - x;
    const top = rect.top - y;

    x = Math.min(Math.max(nx, -left), window.innerWidth - left - rect.width);
    y = Math.min(Math.max(ny, -top), window.innerHeight - top - title.offsetHeight);

    wrapper.style.translate = `${x}px ${y}px`;
  };

  title.addEventListener("pointermove", e => {
    if (!start) return;

    const dx = e.clientX - start.px;
    const dy = e.clientY - start.py;

    // @note small threshold so a slightly shaky click still toggles the pane
    if (!dragged && Math.hypot(dx, dy) < 4) return;
    dragged = true;

    moveTo(start.x + dx, start.y + dy);
  });

  // @note pull it back in when the window shrinks
  window.addEventListener("resize", () => moveTo(x, y));

  const onEnd = () => (start = null);
  title.addEventListener("pointerup", onEnd);
  title.addEventListener("pointercancel", onEnd);

  // @note tweakpane toggles the pane on title click, swallow the click that ends a drag.
  // capture on the wrapper runs before the title's own listener
  wrapper.addEventListener(
    "click",
    e => {
      if (!dragged || !title.contains(e.target as Node)) return;

      dragged = false;
      e.stopPropagation();
    },
    { capture: true }
  );
};

makeDraggable(uniformsPane);

// @note the floating pane lives on <body>, outside of #app, keep its labels out of search snippets
uniformsPane.element.parentElement!.setAttribute("data-nosnippet", "");

const COLOR_RE =
  /(colou?r|col$|tint|albedo|diffuse|specular|emissi|ambient|rgba?$|fog|sky|background|bg|fill|stroke|outline|highlight)/i;
const NOT_COLOR_RE =
  /(pos|dir|normal|offset|scale|size|resolution|uv|coord|axis|velocity|rotation)/i;

const COMPONENTS: Record<number, number> = {
  [WebGL2RenderingContext.FLOAT]: 1,
  [WebGL2RenderingContext.FLOAT_VEC2]: 2,
  [WebGL2RenderingContext.FLOAT_VEC3]: 3,
  [WebGL2RenderingContext.FLOAT_VEC4]: 4,
};

type UniformValue = number | boolean | Record<string, number>;

/**
 * @returns `undefined` for types not supported by the pane
 */
const mapUniformToValue = (
  type: number,
  isColor: boolean,
  initial: UniformMeta["default"]
): UniformValue | undefined => {
  if (type === WebGL2RenderingContext.BOOL) return typeof initial === "boolean" ? initial : false;

  const components = COMPONENTS[type];
  if (!components) return;

  const values = Array.isArray(initial) ? initial : [];

  if (components === 1) return values[0] ?? 0;

  // @note vec2 is never a color
  const keys = (isColor && components > 2 ? "rgba" : "xyzw").slice(0, components);

  return Object.fromEntries([...keys].map((k, i) => [k, values[i] ?? 0]));
};

const toUniformArgs = (v: UniformValue) => (typeof v === "object" ? Object.values(v) : [v]);

const copyValue = (v: UniformValue): UniformValue => (typeof v === "object" ? { ...v } : v);

/**
 * description is excluded, so editing the text doesn't reset tweaked values
 */
const uniformMetaKey = (m: UniformMeta | undefined) =>
  JSON.stringify([m?.default, m?.kind, m?.min, m?.max, m?.step]);

type UniformSetter = (v: unknown[]) => void;

interface UniformState {
  type: number;
  setter: UniformSetter;
  binding: BindingApi;
  target: { value: UniformValue };
  metaKey: string;
  generation: number;
}

/**
 * label => controller state, kept between recompilations to preserve tweaked values
 */
const uniformsState = new Map<string, UniformState>();

/**
 * incremented on every successful compilation, so we know which controllers are active
 */
let generation = 0;
let stateShaderId: number | undefined;
let activeShaderId: number | undefined;

/**
 * Set by the editor before compiling, so controllers are reset when switching shaders
 * @note don't import `currentShader` from App.vue here: this module is reachable from the gl worker bundle, which can't compile .vue files
 */
export const setUniformsShaderId = (id: number | undefined) => {
  activeShaderId = id;
};

/**
 * Must be called before (re)creating controllers for a newly linked program
 */
export const beginUniformControllers = () => {
  generation += 1;

  // @note don't leak tweaked values (and controllers) between shaders
  if (activeShaderId !== stateShaderId) {
    stateShaderId = activeShaderId;

    for (const { binding } of uniformsState.values()) binding.dispose();
    uniformsState.clear();
  }

  // @note controllers of uniforms missing from the new program are kept (with their values) but hidden,
  // active ones are recreated visible by `addUniformController`
  for (const { binding } of uniformsState.values()) binding.hidden = true;
  uniformsPane.hidden = true;
};

/**
 * OpenGL makes some optimizations to the shader, so that if uniform is not used anywhere it's simply dropped. And it will not be referenced anywhere and won't have its controller until it's actually used in code.
 *
 * The value is restored from the previous controller with the same label (if type and doc settings didn't change), otherwise it's initialized from `@default`
 * @param label
 * @param type
 * @param setter
 */
export const addUniformController = (label: string, type: number, setter: UniformSetter) => {
  const meta = uniformMeta.get(label);
  const metaKey = uniformMetaKey(meta);
  const prev = uniformsState.get(label);

  const isColor = meta?.kind
    ? meta.kind === "color"
    : COLOR_RE.test(label) && !NOT_COLOR_RE.test(label);

  const value =
    prev && prev.type === type && prev.metaKey === metaKey
      ? copyValue(prev.target.value)
      : mapUniformToValue(type, isColor, meta?.default);

  // @note recreate at the same position, otherwise the binding is appended to the end of the pane.
  // `children` creates new api wrappers, so compare elements
  const index = prev
    ? uniformsPane.children.findIndex(c => c.element === prev.binding.element)
    : -1;

  prev?.binding.dispose();
  uniformsState.delete(label);

  if (value === undefined) return;

  console.log("add uniform controller", label, value);

  const options: Record<string, unknown> = { label };

  if (index >= 0) options.index = index;

  const limits = Object.fromEntries(
    (["min", "max", "step"] as const).filter(k => meta?.[k] !== undefined).map(k => [k, meta![k]])
  );

  if (typeof value === "object") {
    // @note read on every (re)creation, so the setting applies on the next compile
    options.expanded = getSetting("uniformsExpanded");
    options.picker = "inline";

    if ("r" in value) {
      options.color = { type: "float" };
    } else {
      // @note limits are applied per axis for vectors
      for (const axis of Object.keys(value)) options[axis] = { ...limits };
      (options.y as Record<string, unknown>).inverted = true;
    }
  } else if (typeof value === "number") {
    Object.assign(options, limits);
  }

  const target = { value };

  const binding = uniformsPane.addBinding(target, "value", options).on("change", ev => {
    setter(toUniformArgs(ev.value as UniformValue));
  });

  binding.element.title = meta?.description ?? "";

  uniformsState.set(label, { type, setter, binding, target, metaKey, generation });
  uniformsPane.hidden = false;

  // @note linking resets uniforms to 0, so upload restored/default value right away
  setter(toUniformArgs(value));
};

/**
 * Apply updated `uniformMeta` to active controllers: recreate those whose doc settings changed
 * (so they're reinitialized from the new `@default`), update description for others
 */
export const applyUniformMeta = () => {
  for (const [label, s] of uniformsState) {
    // @note setters of inactive controllers refer to stale uniform locations
    if (s.generation !== generation) continue;

    const meta = uniformMeta.get(label);

    if (uniformMetaKey(meta) !== s.metaKey) {
      addUniformController(label, s.type, s.setter);
    } else {
      s.binding.element.title = meta?.description ?? "";
    }
  }
};
