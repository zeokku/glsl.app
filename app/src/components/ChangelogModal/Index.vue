<template lang="pug">
article.changelog.CModal__content(lang="en")
  header
    h1 Changelog

  //- @note every version is wrapped into a card section
  main(v-html="wrapSections(md(changelog))")

  footer
    | Made with 💖 by
    |
    a(@click="onLinkClick", href="https://zeokku.com", target="_blank") ZEOKKU
</template>

<script setup lang="ts">
import changelog from "@/markdown/changelog.md?raw";
import { md, wrapSections } from "../../markdown";

const onLinkClick = () => {
  gtagEvent("zeokku_click");
};
</script>

<style lang="less" module>
@import "@/styles/changelog.less";

.changelog {
  overflow: hidden auto;

  // @note shared with the static /about/ page
  .changelog-content();
}
</style>
