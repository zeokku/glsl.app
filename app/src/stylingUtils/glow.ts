const isNodeElement = (n: Node): n is HTMLElement => n.nodeType === Node.ELEMENT_NODE;

let cache = new Map<
  HTMLElement,
  {
    bbox: {
      left: number;
      top: number;
      right: number;
      bottom: number;
      width: number;
      height: number;
      sx?: number;
      sy?: number;
    };
    gr: number;
  }
>();

/**
 * Summed scroll offset of the element's ancestors, including the document (<html>)
 */
const ancestorsScroll = (el: HTMLElement) => {
  let x = 0;
  let y = 0;

  for (let parent = el.parentElement; parent; parent = parent.parentElement) {
    x += parent.scrollLeft;
    y += parent.scrollTop;
  }

  return { x, y };
};

/**
 * Store bounding rectangle and computed glow radius
 * @param el
 * @returns
 */
const updateCache = (el: HTMLElement) => {
  const { left, top, right, bottom, width, height } = el.getBoundingClientRect();
  // @note value is in rem units
  const gr = parseFloat(getComputedStyle(el).getPropertyValue("--gr")) * 16;

  // @note unscrolled coordinates, so the cache stays valid when the element's scroller is scrolled
  // (the pointer is offset by the scroll instead, see `sx`/`sy`), e.g. body on /about/ or a modal's list
  const { x: dx, y: dy } = ancestorsScroll(el);

  const cacheItem = {
    bbox: { left: left + dx, top: top + dy, right: right + dx, bottom: bottom + dy, width, height },
    gr,
  };

  cache.set(el, cacheItem);

  return cacheItem;
};

if (import.meta.env.DEV) {
  Object.assign(window, { glowCache: cache });
}

export const initGlowElements = (classNames: string[]) => {
  const selector = classNames.map(cn => "." + cn).join(",");

  const resizeObserver = new ResizeObserver(entries => {
    console.log(entries);

    entries.forEach(({ target }) => {
      updateCache(target as HTMLElement);
    });
  });

  const mutationObserver = new MutationObserver(entries => {
    entries.forEach(e => {
      e.addedNodes.forEach(n => {
        // @note not element
        if (!isNodeElement(n)) return;

        if (n.matches(selector)) {
          resizeObserver.observe(n, { box: "border-box" });
        } else {
          // @note bruh it only matched children, but glow-wrap elements can be added directly as well
          n.querySelectorAll(selector).forEach(e => {
            resizeObserver.observe(e, { box: "border-box" });
          });
        }
      });
    });
  });

  mutationObserver.observe(document.body, { childList: true, subtree: true });

  // @note elements already in the DOM (static pages) are not reported by the mutation observer
  document.querySelectorAll(selector).forEach(e => {
    resizeObserver.observe(e, { box: "border-box" });
  });

  const pointer = { x: 0, y: 0 };

  window.addEventListener("pointermove", ({ x, y }) => {
    Object.assign(pointer, { x, y });

    for (const [el, { bbox, gr }] of cache) {
      // @note skip hidden elements (like modals)
      if (!bbox.width || !bbox.height) continue;

      let ox = x + (bbox.sx ?? 0);
      let oy = y + (bbox.sy ?? 0);

      if (
        bbox.top - oy > gr || //
        ox - bbox.right > gr ||
        oy - bbox.bottom > gr ||
        bbox.left - ox > gr
      ) {
        el.style.removeProperty("--mx");
        el.style.removeProperty("--my");
        continue;
      }

      el.style.setProperty("--mx", Math.round(x - bbox.left) + "px");
      el.style.setProperty("--my", Math.round(y - bbox.top) + "px");
    }
  });

  // @note scroll doesn't bubble but when using capturing, we can actually check if any child elements were scrolled
  window.addEventListener(
    "scroll",
    ({ target }) => {
      // @note document scroll is dispatched on the document itself, use <html> (inherited by glow elements)
      const scroller =
        target instanceof Document ? target.scrollingElement : (target as HTMLElement);

      if (!(scroller instanceof HTMLElement)) return;

      const glowList = scroller.querySelectorAll<HTMLElement>(selector);

      if (glowList.length) {
        const scrollX = scroller.scrollLeft;
        const scrollY = scroller.scrollTop;

        const style = scroller.style;
        style.setProperty("--scroll-x", scrollX + "px");
        style.setProperty("--scroll-y", scrollY + "px");

        glowList.forEach(e => {
          const item = cache.get(e);
          if (!item) return;

          Object.assign(item.bbox, {
            sx: scrollX,
            sy: scrollY,
          });
        });
      }
      // (target as HTMLElement).querySelectorAll<HTMLElement>(selector).forEach(el => {
      //   // @note this is still very slow (e.g. in shader library modal)
      //   // const { bbox } = updateCache(el);
      // });
    },
    { capture: true, passive: true }
  );

  // @note handle when we need to update bbox after transition ended
  document.addEventListener("transitionend", ({ propertyName, target }) => {
    // @note bruh vue <transition> stops propagation
    if (!["transform", "translate", "scale", "opacity"].includes(propertyName)) return;

    (target as HTMLElement).querySelectorAll<HTMLElement>(selector).forEach(updateCache);
  });
};
