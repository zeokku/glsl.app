// @note script of the static /about/ page (about/index.html)
import { initGlowElements } from "@/stylingUtils/glow";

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
