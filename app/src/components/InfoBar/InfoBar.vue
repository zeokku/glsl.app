<template lang="pug">
.info(ref="info")
  .input-wrap.App__input-wrap.App__glow-element-wrap
    input.name-input.App__glow-element(
      v-model="currentShader.name",
      :title="t('shader-name-tooltip') + (currentShader.name ? `:\n\n` + currentShader.name.toUpperCase() : '')",
      :placeholder="t('shader-name-placeholder')"
    )

  Button(@click="onTexturesOpen", :title="t('textures')")
    image-icon
    .CMenuBar_MenuBar__hide-narrow {{ t("textures") }}

  .App__glow-element-wrap(style="border-radius: 0.5rem")
    .fps-indicator
      | FPS:
      //- | {{ " " }}
      //- span(style="font-family: monospace; font-size: 1rem") {{ Math.round(canvasFps) }}
      .fps-graph(ref="fpsPaneContainer")
      //- @todo canvas resolution

  Button(v-if="isManualRecompilation", @click="onRecompile", :title="t('compile')")
    compile-icon
    .CMenuBar_MenuBar__hide-narrow {{ t("compile") }}

  Modal(:visible="textureModalVisible", @close="textureModalVisible = false")
    textures-modal
</template>

<script lang="ts">
export const isManualRecompilation = shallowRef<boolean>(getSetting("manualRecompilation"));
</script>

<script setup lang="ts">
/*
shader name
saved status
compile status
fps
*/
import { onMounted, shallowRef, watch } from "vue";

import { currentShader } from "@/App.vue";
import { canvasFps } from "@/components/Canvas.vue";

import Button from "+/MenuBar/Button.vue";
import ImageIcon from "octicons:image";
import CompileIcon from "octicons:package-dependencies";

import Modal from "+/Modal.vue";
import TexturesModal from "+/TexturesModal.vue";

import { useI18n } from "petite-vue-i18n";
import { getSetting, setSettings } from "@/settings";

let textureModalVisible = $shallowRef<boolean>(false);

const info = $shallowRef<HTMLDivElement>();
const fpsPaneContainer = $shallowRef<HTMLDivElement>();

const { t } = useI18n();

onMounted(() => {
  import("tweakpane").then(({ Pane }) => {
    let fpsPane = new Pane({
      container: fpsPaneContainer!,
    });

    let monitor = fpsPane.addBinding(canvasFps, "value", {
      view: "graph",
      readonly: true,
      min: 20,
      max: 70,
      // @note graph height = --tp-container-unit-size * rows, unit size is set in css (.fps-graph)
      rows: 1,
    });

    console.log("fps monitor", monitor);

    const fpsMonitorView = monitor.controller.view;

    fpsMonitorView.labelElement.style.display = "none";
  });
});

const onTexturesOpen = () => {
  textureModalVisible = true;
};

const onRecompile = async () => {
  const { getModel, compileShader, processIncludes } = await import("@/editor");

  compileShader(await processIncludes(getModel().getLinesContent()));
};

watch(isManualRecompilation, manualEnabled => {
  setSettings({ manualRecompilation: manualEnabled });

  if (manualEnabled) return;

  // @note recompile when manual is disabled
  onRecompile();
});

window.addEventListener("dragenter", (e: DragEvent) => {
  if (e.relatedTarget !== null) return;
  if (e.dataTransfer?.types?.[0] !== "Files") return;

  textureModalVisible = true;
});
</script>

<style module lang="less">
.info {
  display: flex;
  align-items: center;

  gap: 1rem;

  input {
    text-transform: uppercase;
  }
}

.fps-indicator {
  // font-style: italic;
  border-radius: 0.5rem;
  padding: 0.5rem 0.75rem;

  background-color: var(--bg);

  display: flex;
  align-items: center;
  gap: 1rem;
}

.fps-graph {
  width: 10rem;

  // @note per-pane overrides of the global tweakpane theme (App.vue)
  // @note tweakpane sets inline `height: calc(var(--cnt-usz) * rows)` on svg.tp-grlv_g
  --tp-container-unit-size: 1.5rem;
  --tp-container-horizontal-padding: 0;
  --tp-container-vertical-padding: 0;
  --tp-monitor-background-color: transparent;

  :global(.tp-lblv_v) {
    max-width: 100%;
  }

  @media (width < 600px) {
    width: 5em;
  }
}

.input-wrap {
  min-width: 18em;

  @media (width<600px) {
    min-width: 10em;
  }
}
</style>
