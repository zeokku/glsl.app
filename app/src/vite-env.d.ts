/// <reference types="vite/client" />
/// <reference types="vue/macros-global" />
/// <reference types="vite-plugin-vue-css-modules/macros" />

interface ImportMetaEnv {
  APP_GQL_ENDPOINT: string;
}

/**
 * Minified shader source, see `plugins/glslMinify.ts`
 */
declare module "*?minify" {
  const source: string;
  export default source;
}

declare module "octicons:*" {
  import { Component } from "vue";
  export default Component;
}

declare module "📅" {
  const buildTime: string;
  export default buildTime;
}

declare module "🎉" {
  const versionString: string;
  export default versionString;
}

/**
 * Toggle in `vite.config` to support offscreen canvas. Currently disabled due to custom uniforms.
 */
declare const USE_OFFSCREEN_CANVAS: boolean;
