import { BindingApi } from "@tweakpane/core";
import { Pane } from "tweakpane";
import { getSetting } from "@/settings";

export const additionalUniformDefinitionsData = new Map<string, unknown>();

// @note no container: tweakpane puts the pane into a floating `.tp-dfwv` wrapper on <body>
const uniformsPane = new Pane({
  title: "UNIFORMS",
});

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

const COLOR_RE =
  /(colou?r|col$|tint|albedo|diffuse|specular|emissi|ambient|rgba?$|fog|sky|background|bg|fill|stroke|outline|highlight)/i;
const NOT_COLOR_RE =
  /(pos|dir|normal|offset|scale|size|resolution|uv|coord|axis|velocity|rotation)/i;

const mapUniformToObject = (label: string, type: number) => {
  const isColor = COLOR_RE.test(label) && !NOT_COLOR_RE.test(label);

  return (
    {
      [WebGL2RenderingContext.FLOAT]: 0,
      [WebGL2RenderingContext.FLOAT_VEC2]: { x: 0, y: 0 },
      [WebGL2RenderingContext.FLOAT_VEC3]: isColor ? { r: 0, g: 0, b: 0 } : { x: 0, y: 0, z: 0 },
      [WebGL2RenderingContext.FLOAT_VEC4]: isColor
        ? { r: 0, g: 0, b: 0, a: 0 }
        : { x: 0, y: 0, z: 0, w: 0 },
      [WebGL2RenderingContext.BOOL]: false,
    } as const
  )[type];
};

const bindings = new Map<string, BindingApi>();

/**
 * OpenGL makes some optimizations to the shader, so that if uniform is not used anywhere it's simply dropped. And it will not be referenced anywhere and won't have its controller until it's actually used in code.
 * @param label
 * @param value
 * @param setter
 */
export const addUniformController = (
  label: string,
  type: number,
  setter: (v: unknown[]) => void
) => {
  const value = mapUniformToObject(label, type)!;

  console.log("add uniform controller", label, value, setter);

  if (bindings.has(label)) {
    bindings.get(label)!.dispose();
  }

  let options = { label };

  if (typeof value === "object") {
    // @note read on every (re)creation, so the setting applies on the next compile
    Object.assign(options, { expanded: getSetting("uniformsExpanded") });
    if ("r" in value) {
      Object.assign(options, {
        picker: "inline",
        color: { type: "float" },
      });
    } else {
      Object.assign(options, {
        picker: "inline",
        y: { inverted: true },
      });
    }
  }

  const binding = uniformsPane.addBinding({ value }, "value", options).on("change", ev => {
    setter(typeof ev.value === "object" ? Object.values(ev.value) : [ev.value]);
  });

  bindings.set(label, binding);
};
