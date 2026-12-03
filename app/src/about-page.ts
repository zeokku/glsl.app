// @note script of the static /about/ page (about/index.html)
import { initGlowElements } from "@/stylingUtils/glow";
import "@/about-background";

/**
 * Reads the setting directly: importing `@/settings` would also run storage migrations on this page
 */
const isGlowEnabled = () => {
  try {
    return JSON.parse(localStorage["glsl-app-settings"] ?? "{}").glowUi !== false;
  } catch {
    return true;
  }
};

// @note same conditions as in App.vue: no glow on touch screen devices or when disabled in settings
if (matchMedia("(hover:hover)").matches && isGlowEnabled()) {
  initGlowElements(["card"]);
}

/**
 * Shows the repo star count in the GitHub button. Any failure (e.g. API rate limit) keeps it hidden
 */
const loadStars = async () => {
  try {
    const res = await fetch("https://api.github.com/repos/zeokku/glsl.app", {
      headers: { Accept: "application/vnd.github+json" },
    });

    if (!res.ok) return;

    const count = (await res.json())?.stargazers_count;

    if (typeof count !== "number" || !Number.isFinite(count)) return;

    const stars = document.querySelector<HTMLElement>(".stars");
    const starsCount = stars?.querySelector(".stars-count");

    if (!stars || !starsCount) return;

    starsCount.textContent = new Intl.NumberFormat("en", { notation: "compact" }).format(count);
    stars.setAttribute("aria-label", `${count} stars`);
    stars.hidden = false;
  } catch {}
};

// @note lazy: after the page is loaded and the browser is idle (no requestIdleCallback in Safari)
addEventListener("load", () => (window.requestIdleCallback ?? setTimeout)(loadStars));
