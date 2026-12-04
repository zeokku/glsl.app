<template lang="pug">
article.App__article.CModal__content
  h1.App__font-shade.App__icon-title
    image-icon
    | {{ t("textures") }}
  section.CShadersListModal_Index__grid(ref="grid")
    .CShadersListModal_Item__item-wrap.App__glow-element-wrap(v-for="(tex, i) in textureUrlArray")
      //- @note bruh @dragover is required?
      .CShadersListModal_Item__item.App__glow-element(
        @click="openFilePicker(i)",
        @dragover="onDragOver",
        @dragleave="onDragLeave",
        @drop.prevent.stop="onDrop($event, i)"
      )
        component.slot.CShadersListModal_Item__view(
          v-if="tex",
          :ref="el => setTextureSourceRef(el, i)",
          :is="tex.isVideo ? 'video' : 'img'",
          :src="tex",
          v-bind.attr=`tex.isVideo && {
                  loop: true,
                  muted: true,
                  autoplay: true,
                  playsinline: true,
                }`
        )
        .slot.CShadersListModal_Item__view(v-else)
          .placeholder
            span
              //- @note because v-for used t as variable it replaced the localization function
              b {{ t("select-media") }}
              | {{ t("dnd-or-click") }}{{ " " }}
              link-icon.inline-icon
              | {{ " " }}{{ t("to-load-from-url") }}
        .CShadersListModal_Item__title
          span.url(
            v-if="slotSourceUrls[i]",
            :class="{ failed: failedSlots[i] }",
            :title="failedSlots[i] ? `${t('texture-load-failed')}: ${slotSourceUrls[i]}` : slotSourceUrls[i]"
          )
            span.url-head {{ splitUrl(slotSourceUrls[i]).head }}
            span.url-tail {{ splitUrl(slotSourceUrls[i]).tail }}
          span(v-else) Texture {{ i }}
          button.link-button(
            @click.stop="onLoadFromUrl(i)",
            :title="t('load-from-url')",
            :aria-label="t('load-from-url')"
          )
            link-icon
</template>

<script lang="ts">
import { shallowReactive, watch } from "vue";
import { glInitialization } from "./Canvas.vue";
import { updateTexture } from "@/gl/glContext";
import { currentShader } from "@/App.vue";

import ImageIcon from "octicons:image";
import LinkIcon from "octicons:link";

// 7.3 Built-In Constants
// min guaranteed 16 textures
export const TEXTURE_SOURCES_LENGTH = 16;

export type TTextureSource = HTMLImageElement | (HTMLVideoElement & { raf: number });
// @note shallow because we need to track either initial texture definition
// or change between img/video elements
// src attribute change is handled by onload event, which is registered once when
// the watcher triggers
export const textureSourceRefs = shallowReactive<Array<TTextureSource | undefined>>(
  Array.from({ length: TEXTURE_SOURCES_LENGTH })
);
</script>

<script setup lang="ts">
import { useI18n } from "petite-vue-i18n";

const { t } = useI18n();

const fileInput = document.createElement("input");
fileInput.type = "file";
fileInput.multiple = true;
fileInput.accept = "image/*, video/*";

type TTextureSourceUrl = String & { isVideo?: boolean };
const textureUrlArray = shallowReactive<TTextureSourceUrl[]>(
  Array.from({ length: TEXTURE_SOURCES_LENGTH })
);

const setTextureSourceRef = (el: TTextureSource | null, index: number) => {
  console.log("set ref", el);

  if (el) textureSourceRefs[index] = el;
};

/**
 * Remote URL of each slot as saved in the current shader
 */
const slotSourceUrls = shallowReactive<Array<string | undefined>>(
  Array.from({ length: TEXTURE_SOURCES_LENGTH })
);
const failedSlots = shallowReactive<boolean[]>(
  Array.from({ length: TEXTURE_SOURCES_LENGTH }, () => false)
);
/**
 * Remote URL whose texture the slot currently holds. Survives shader switches (textures aren't cleared), so the same URL isn't fetched again
 */
const loadedUrls = Array.from<string | undefined>({ length: TEXTURE_SOURCES_LENGTH });

const isMediaBlob = (blob: Blob) =>
  blob.type.startsWith("image/") || blob.type.startsWith("video/");

const setSlotBlob = (index: number, blob: Blob) => {
  const prevUrl = textureUrlArray[index];
  if (prevUrl) URL.revokeObjectURL(prevUrl.toString());

  const url: TTextureSourceUrl = new String(URL.createObjectURL(blob));
  url.isVideo = blob.type.startsWith("video/");

  textureUrlArray[index] = url;
};

const setShaderTexture = (index: number, url?: string) => {
  const { [index]: _, ...textures } = currentShader.value.textures ?? {};

  // @note replace the object, so the save watcher in App.vue picks up the change
  currentShader.value.textures = url ? { ...textures, [index]: url } : textures;
};

/**
 * Stop persisting the slot's URL. The texture itself stays
 */
const unlinkSlotUrl = (index: number) => {
  failedSlots[index] = false;

  if (slotSourceUrls[index] === undefined) return;

  slotSourceUrls[index] = undefined;
  setShaderTexture(index);
};

const fetchTextureBlob = async (url: string) => {
  const response = await fetch(url);

  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);

  const blob = await response.blob();

  if (!isMediaBlob(blob)) throw new Error(`Not an image or video: ${blob.type || "unknown type"}`);

  return blob;
};

/**
 * Splits URL at the last "/", so the file name stays visible while the rest is ellipsized
 */
const splitUrl = (url: string) => {
  const tailStart = url.lastIndexOf("/") + 1;

  return { head: url.slice(0, tailStart), tail: url.slice(tailStart) };
};

const updateFileUrls = (files: FileList, index: number) => {
  // @note allow multiple files drop, so they will be assigned to next indices
  for (let file of files) {
    if (!isMediaBlob(file)) {
      alert(`Slot ${index++} is not a valid texture source!\n${file.type}`);
      continue;
    }

    setSlotBlob(index, file);
    loadedUrls[index] = undefined;
    unlinkSlotUrl(index);

    index++;
  }
};

const onLoadFromUrl = async (index: number) => {
  const input = prompt(t("texture-url-prompt"), slotSourceUrls[index] ?? "");

  if (input === null) return;

  const url = input.trim();

  if (!url) return unlinkSlotUrl(index);

  if (!URL.canParse(url)) return alert(`"${url}" is not a valid URL`);

  const shaderId = currentShader.value.id;

  try {
    setSlotBlob(index, await fetchTextureBlob(url));
  } catch (e) {
    alert(
      `Failed to load texture from URL. Make sure it's reachable and allows cross-origin requests (CORS).\n\n${e}`
    );

    return;
  }

  loadedUrls[index] = url;

  // @note another shader was opened while fetching, keep the texture but don't save it into that shader
  if (currentShader.value.id !== shaderId) return;

  failedSlots[index] = false;
  slotSourceUrls[index] = url;
  setShaderTexture(index, url);
};

const restoreSlotUrl = async (index: number, url: string) => {
  slotSourceUrls[index] = url;

  if (loadedUrls[index] === url) return;

  try {
    const blob = await fetchTextureBlob(url);

    // @note the slot got another source or another shader was opened while fetching
    if (slotSourceUrls[index] !== url) return;

    setSlotBlob(index, blob);
    loadedUrls[index] = url;
  } catch (e) {
    if (slotSourceUrls[index] !== url) return;

    failedSlots[index] = true;

    console.error(`Failed to load texture ${index} from ${url}`, e);
  }
};

// @note textures of the previous shader are kept, only its URLs are detached from the slots
watch(
  () => currentShader.value.id,
  id => {
    if (id === undefined) return;

    slotSourceUrls.fill(undefined);
    failedSlots.fill(false);

    for (const [index, url] of Object.entries(currentShader.value.textures ?? {})) {
      restoreSlotUrl(Number(index), url);
    }
  },
  { immediate: true }
);

const onDrop = (e: DragEvent, index: number) => {
  if (e.dataTransfer) {
    updateFileUrls(e.dataTransfer.files, index);
  }

  e.currentTarget.classList.remove($cssModule.dnd);
};

// const onDragEnter = (e: DragEvent) => {
//   e.currentTarget.classList.add($cssModule.dnd);
//   // console.log("dragenter", (e.target as HTMLElement).getAttribute("class")?.toString());
// };

const onDragOver = (e: DragEvent) => {
  // ref: https://stackoverflow.com/questions/8414154/html5-drop-event-doesnt-work-unless-dragover-is-handled#comment118199122_31085796
  // tldr: default behavior is to prevent drop, so preventing this allow drop
  // @note allow drop only when dnding files
  if (e.dataTransfer!.types.includes("Files")) {
    e.preventDefault();

    // console.log("dragover", (e.target as HTMLElement).getAttribute("class")?.toString());
  }

  e.currentTarget.classList.add($cssModule.dnd);
};

const onDragLeave = (e: DragEvent) => {
  // console.log("dragleave", (e.target as HTMLElement).getAttribute("class")?.toString());

  // @note leave is triggered for current wrapper
  // AND next element is not contained within currentTarget
  if (
    e.target === e.currentTarget &&
    !e.currentTarget.contains(e.relatedTarget as HTMLElement | null)
  ) {
    // console.log("true dragleave");
    e.currentTarget.classList.remove($cssModule.dnd);
  }
};

const openFilePicker = (index: number) => {
  fileInput.onchange = e => {
    if (fileInput.files) {
      updateFileUrls(fileInput.files, index);
    }
  };

  fileInput.click();
};

let cachedTextureElements = Array.from<TTextureSource>({ length: 16 });

watch(textureSourceRefs, async () => {
  console.log("watch texture source refs");

  await glInitialization;

  textureSourceRefs.forEach(async (el, i) => {
    // @note the @bug with updating only single element was propagated to entire array
    // was caused by improper Array.fill(["", null])
    // all array elements were assigned to the same tuple reference
    //

    let cachedEl = cachedTextureElements[i];

    // slot is defined and element has been initialized or changed
    // cached and el will be only different if:
    //     1. empty slot is initialized for the first time
    //     2. type of source is changed (img <-> video)
    // subsequent img / video changes won't trigger this code, instead the textures will be updated in on image load / on next frame
    if (el && cachedEl !== el) {
      console.log("Update texture", i, el);

      if (cachedEl && "raf" in cachedEl) {
        console.log("Cancel frame", cachedEl.raf);

        cancelAnimationFrame(cachedEl.raf);
      }

      cachedTextureElements[i] = el;

      const isVideo = (el: HTMLElement): el is HTMLVideoElement & { raf: number } =>
        el.tagName === "VIDEO";

      if (isVideo(el)) {
        const uploadVideoUpdates = () => {
          // @note remove canplay listener, because it will be fired again when video loops
          el.oncanplay = null;

          // @note autoplay may not start while the modal is hidden (e.g. texture restored on startup)
          el.play();

          requestAnimationFrame(async function frame() {
            el.raf = requestAnimationFrame(frame);

            updateTexture(
              // @note for some reason pixelStorei has no effect on this unless we specify flipY in creation options
              await createImageBitmap(el, {
                imageOrientation: "flipY",
              }),
              i
            );
          });
        };

        // @note only either of these should be processed
        // since we update video each frame
        // change of src will be handled automatically
        if (el.readyState === /* HAVE_ENOUGH_DATA */ 4) uploadVideoUpdates();
        else el.oncanplay = uploadVideoUpdates;

        // @note when modal is closed video is automatically paused
        // so force play state when it's paused, so it doesn't pause again
        el.onpause = () => el.play();
      } else {
        // @note if it's already complete, onload won't fire for this image
        if (el.complete)
          updateTexture(
            await createImageBitmap(el, {
              imageOrientation: "flipY",
            }),
            i
          );

        // @note when you change image source, <img> element remains the same
        // only src attribute changes, so onload event will fire again
        el.onload = async () =>
          updateTexture(
            await createImageBitmap(el, {
              imageOrientation: "flipY",
            }),
            i
          );
      }
    }
  });
});
</script>

<style lang="less" module>
.slot {
  border-radius: 1rem;

  object-fit: contain;

  cursor: pointer;
}

.placeholder {
  display: grid;

  height: 100%;

  padding: 2rem;
  box-sizing: border-box;

  place-items: center;
  align-items: center;

  background: linear-gradient(var(--bg), var(--glow));

  outline: 2px dashed rgba(var(--border-rgb), 0.5);
  border-radius: inherit;

  transition: outline-offset 300ms;

  &:hover {
    outline-offset: -0.5rem;
  }

  .dnd & {
    outline-offset: -0.5rem;
  }
}

.inline-icon {
  width: 1em;
  height: 1em;

  vertical-align: middle;
}

.url {
  display: flex;
  justify-content: center;

  overflow: hidden;

  white-space: nowrap;
  text-transform: none;
}

.url-head {
  overflow: hidden;
  text-overflow: ellipsis;
}

.url-tail {
  flex-shrink: 0;
  max-width: 100%;

  overflow: hidden;
  text-overflow: ellipsis;
}

.failed {
  color: hsl(360 69% 60%);
}

@icon-sz: 1.25em;

.link-button {
  grid-column: 3;

  display: flex;

  color: gray;

  transition: color 300ms ease-out;

  &:hover {
    color: var(--glow);
  }

  svg {
    width: @icon-sz;
    height: @icon-sz;
  }
}
</style>
