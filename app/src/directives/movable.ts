import { Directive } from "vue";

const movableSymbol = Symbol("vMovable");

interface IMovableState {
  enabled: boolean;
  /** translate offset from the element's layout position */
  x: number;
  y: number;
  cleanup: () => void;
}

interface IMovableElement extends HTMLElement {
  [movableSymbol]: IMovableState;
}

/** px from the bottom-right corner reserved for the native `resize` handle */
const RESIZER_ZONE = 20;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));

/**
 * Applies the translate, clamped so the element stays fully inside the viewport.
 * Also limits max size to the space left in the viewport, so native resize stops at the edge
 * and the element shrinks if the window gets smaller than it.
 */
const applyPosition = (el: IMovableElement) => {
  const state = el[movableSymbol];
  const { style } = el;

  if (!state.enabled) {
    style.translate = style.maxWidth = style.maxHeight = "";
    return;
  }

  const { innerWidth: vw, innerHeight: vh } = window;

  // @note offset* ignore translate. el is `position: fixed` (no offsetParent) so they're viewport relative
  const left = el.offsetLeft;
  const top = el.offsetTop;

  state.x = clamp(state.x, -left, vw - left - el.offsetWidth);
  state.y = clamp(state.y, -top, vh - top - el.offsetHeight);

  style.translate = `${state.x}px ${state.y}px`;

  // @note max-* apply to content box, subtract borders
  style.maxWidth = `${vw - left - state.x - (el.offsetWidth - el.clientWidth)}px`;
  style.maxHeight = `${vh - top - state.y - (el.offsetHeight - el.clientHeight)}px`;
};

export const vMovable: Directive<IMovableElement> = {
  mounted(el, { arg }) {
    let drag: { px: number; py: number; x: number; y: number; w: number; h: number } | null =
      null;

    const onPointerMove = (e: PointerEvent) => {
      if (!drag) return;

      // @note size changed => it's a native resize that slipped through, not a drag
      if (el.offsetWidth !== drag.w || el.offsetHeight !== drag.h) return onPointerUp();

      // @note client coords instead of movementX/Y, movement is wrong when the page is zoomed
      state.x = drag.x + e.clientX - drag.px;
      state.y = drag.y + e.clientY - drag.py;

      applyPosition(el);
    };

    const onPointerUp = () => {
      drag = null;
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!state.enabled || e.button !== 0 || document.fullscreenElement) return;

      // @note the native resize handle (and border) hit-test as el itself, content hits the child (canvas)
      if (e.target === el) return;

      const rect = el.getBoundingClientRect();
      if (e.clientX > rect.right - RESIZER_ZONE && e.clientY > rect.bottom - RESIZER_ZONE) return;

      drag = {
        px: e.clientX,
        py: e.clientY,
        x: state.x,
        y: state.y,
        w: el.offsetWidth,
        h: el.offsetHeight,
      };

      // @note window listeners instead of pointer capture, so the canvas still gets pointermove (shader mouse input)
      window.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);
      window.addEventListener("pointercancel", onPointerUp);
    };

    const onViewportChange = () => applyPosition(el);

    // @note re-clamp after native resize and window resize
    const resizeObserver = new ResizeObserver(onViewportChange);

    const state: IMovableState = (el[movableSymbol] = {
      // @todo arg is boolean, vue types are incorrect
      enabled: arg as unknown as boolean,
      // @todo we can't use bottom/right css because it breaks resizing
      x: window.innerWidth - el.offsetWidth - 50,
      y: (window.innerHeight - el.offsetHeight) / 2,
      cleanup() {
        onPointerUp();
        el.removeEventListener("pointerdown", onPointerDown);
        window.removeEventListener("resize", onViewportChange);
        resizeObserver.disconnect();
      },
    });

    el.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", onViewportChange);
    resizeObserver.observe(el);

    applyPosition(el);
  },

  updated(el, { arg }) {
    el[movableSymbol].enabled = arg as unknown as boolean;

    // @note when disabled, translate is cleared but x/y are kept for re-enabling
    applyPosition(el);
  },

  unmounted(el) {
    el[movableSymbol].cleanup();
  },
};
