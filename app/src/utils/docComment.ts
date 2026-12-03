import type { DocCommentNode, DocTag } from "@shaderfrog/glsl-parser/ast";

export interface UniformMeta {
  description?: string;
  default?: number[] | boolean;
  min?: number;
  max?: number;
  step?: number;
  /**
   * overrides the name based color heuristic
   */
  kind?: "color" | "vector";
}

export interface DocWarning {
  /**
   * absolute offset of the tag in the parsed source
   */
  offset: number;
  length: number;
  message: string;
}

const UNIFORM_TAGS = new Set(["default", "min", "max", "step", "color", "vector"]);

/**
 * number of components of uniform types supported by the uniforms pane
 */
const COMPONENTS: Record<string, number> = { float: 1, vec2: 2, vec3: 3, vec4: 4 };

/**
 * @returns `[name, description]` of a `@param name description` tag
 */
const splitParam = (value: string) => {
  const [, name = "", text = ""] = value.match(/^(\S*)\s*(?:-\s+)?([\s\S]*)$/) ?? [];
  return [name, text] as const;
};

export const getParamDoc = (doc: DocCommentNode | undefined, paramName: string) => {
  for (const t of doc?.tags ?? []) {
    if (t.tag !== "param") continue;

    const [name, text] = splitParam(t.value);
    if (name === paramName) return text;
  }
};

/**
 * Gray tag name
 * @note monaco's sanitizer only lets through `style` with color, and requires `supportHtml: true`
 */
const tagHtml = (tag: string) => `<span style="color:#a8a8a8;">@${tag}</span>`;

/**
 * Markdown for hovers / completion docs, requires `supportHtml: true`
 */
export const docToMarkdown = (doc: DocCommentNode) => {
  const parts: string[] = [];

  if (doc.description) parts.push(doc.description);

  const params = doc.tags.filter(t => t.tag === "param");

  if (params.length) {
    parts.push(
      params
        .map(t => {
          const [name, text] = splitParam(t.value);
          // @note indent continuation lines so they stay in the list item
          return `- \`${name}\`` + (text ? ` — ${text.replace(/\n/g, "\n  ")}` : "");
        })
        .join("\n")
    );
  }

  const uniformTags = doc.tags
    .filter(t => UNIFORM_TAGS.has(t.tag))
    .map(t => tagHtml(t.tag) + (t.value ? ` \`${t.value}\`` : ""));

  // @note one tag per line: two trailing spaces is a markdown hard line break
  if (uniformTags.length) parts.push(uniformTags.join("  \n"));

  for (const t of doc.tags) {
    if (t.tag === "param" || UNIFORM_TAGS.has(t.tag)) continue;

    parts.push(tagHtml(t.tag) + (t.value ? ` — ${t.value}` : ""));
  }

  return parts.join("\n\n");
};

/**
 * Extract uniform pane settings from doc comment tags
 * @param type glsl type string, e.g. `vec4`
 */
export const parseUniformMeta = (doc: DocCommentNode | undefined, type: string) => {
  const meta: UniformMeta = {};
  const warnings: DocWarning[] = [];

  if (!doc) return { meta, warnings };

  if (doc.description) meta.description = doc.description;

  const warn = (t: DocTag, message: string) =>
    warnings.push({ offset: t.offset, length: t.tag.length + 1, message });

  const components = COMPONENTS[type];

  for (const t of doc.tags) {
    const value = t.value.trim();

    switch (t.tag) {
      case "default": {
        if (type === "bool") {
          if (/^(true|1)$/.test(value)) meta.default = true;
          else if (/^(false|0)$/.test(value)) meta.default = false;
          else warn(t, `@default: bool expects true or false, got "${value}"`);
          break;
        }

        if (!components) {
          warn(t, `@default is not supported for ${type} uniforms`);
          break;
        }

        const values = value
          .split(/[\s,]+/)
          .filter(Boolean)
          .map(Number);

        if (values.some(Number.isNaN)) {
          warn(t, `@default: "${value}" is not a list of numbers`);
        } else if (values.length !== components) {
          warn(
            t,
            `@default: ${type} expects ${components} value${components > 1 ? "s" : ""}, got ${values.length}`
          );
        } else {
          meta.default = values;
        }
        break;
      }

      case "min":
      case "max":
      case "step": {
        if (!components) {
          warn(t, `@${t.tag} is not supported for ${type} uniforms`);
          break;
        }

        const n = Number(value);

        if (!value || Number.isNaN(n)) warn(t, `@${t.tag} expects a number, got "${value}"`);
        else meta[t.tag] = n;
        break;
      }

      case "color": {
        if (type === "vec3" || type === "vec4") meta.kind = "color";
        else warn(t, `@color is only supported for vec3 and vec4 uniforms`);
        break;
      }

      case "vector": {
        if (components && components > 1) meta.kind = "vector";
        else warn(t, `@vector is only supported for vec2, vec3 and vec4 uniforms`);
        break;
      }
    }
  }

  return { meta, warnings };
};

//#region tag completion

/**
 * What a doc comment describes, guessed from the code right after it
 */
export type DocTarget =
  | { kind: "uniform"; type: string }
  | { kind: "function"; returnType: string; params: string[] }
  | { kind: "other" }
  /**
   * nothing recognizable follows (e.g. the comment is not closed yet)
   */
  | { kind: "unknown" };

const PRECISION = String.raw`(?:(?:lowp|mediump|highp)\s+)?`;

const UNIFORM_RE = new RegExp(
  String.raw`^(?:layout\s*\([^)]*\)\s*)?uniform\s+${PRECISION}(\w+)\s+\w+`
);
const FUNCTION_RE = new RegExp(String.raw`^${PRECISION}(\w+)\s+(\w+)\s*\(([^)]*)\)`);
const BUILTIN_TYPE_RE = /^(void|float|int|uint|bool|[iub]?vec[234]|mat[234](x[234])?)$/;

/**
 * @param code source code following the closing `*\/`, `undefined` if the comment isn't closed
 */
export const getDocTarget = (code: string | undefined): DocTarget => {
  code = code?.trimStart();

  if (!code) return { kind: "unknown" };

  let m = code.match(UNIFORM_RE);
  if (m) return { kind: "uniform", type: m[1] };

  m = code.match(FUNCTION_RE);
  if (m) {
    const params = m[3]
      .split(",")
      // @note last identifier is the name, e.g. "in highp vec3 p[2]" -> "p"
      .map(p => p.match(/(\w+)\s*(?:\[[^\]]*\]\s*)?$/)?.[1])
      // @note skip "void" and unnamed prototype params, e.g. "float f(float, vec2);"
      .filter((p): p is string => !!p && !BUILTIN_TYPE_RE.test(p));

    return { kind: "function", returnType: m[1], params };
  }

  return { kind: "other" };
};

export interface DocTagSuggestion {
  /**
   * shown in the list, e.g. `@param uv`
   */
  label: string;
  /**
   * snippet inserted after `@`
   */
  snippet: string;
  /**
   * markdown
   */
  documentation: string;
}

const TAG_DOCS = {
  default:
    "Initial value of the uniform control.\n\nNeeds one value per component, e.g. `0.5, 0.5, 0.5` for `vec3`, or `true`/`false` for `bool`. Tweaked values are kept between recompilations until `@default` changes.",
  min: "Minimum value of the uniform control. Together with `@max` turns a `float` into a slider. Applies to every axis of vectors.",
  max: "Maximum value of the uniform control. Together with `@min` turns a `float` into a slider. Applies to every axis of vectors.",
  step: "Step of the uniform control value. Applies to every axis of vectors.",
  color: "Show the `vec3`/`vec4` uniform as a color picker, regardless of its name.",
  vector:
    "Show the `vec2`/`vec3`/`vec4` uniform as a vector control, even if its name looks like a color.",
  param:
    "Describe a function parameter: `@param name description`. Shown in hovers and parameter hints.",
  returns: "Describe the return value of the function.",
};

/**
 * Context aware tag suggestions
 * @param existing tags already written in the comment
 */
export const getDocTagSuggestions = (
  target: DocTarget,
  existing: Array<Pick<DocTag, "tag" | "value">>
): DocTagSuggestion[] => {
  const has = (tag: string) => existing.some(t => t.tag === tag);
  const suggestions: DocTagSuggestion[] = [];

  const add = (tag: keyof typeof TAG_DOCS, snippet: string = tag, label = "@" + tag) => {
    suggestions.push({ label, snippet, documentation: TAG_DOCS[tag] });
  };

  const addUniformTags = (type: string | undefined) => {
    const components = type && COMPONENTS[type];

    if (!has("default")) {
      if (type === "bool") add("default", "default ${1|true,false|}");
      else if (components)
        add(
          "default",
          "default " + Array.from({ length: components }, (_, i) => `\${${i + 1}:0}`).join(", ")
        );
      else if (!type) add("default", "default ${1:0}");
    }

    if (components || !type) {
      if (!has("min")) add("min", "min ${1:0}");
      if (!has("max")) add("max", "max ${1:1}");
      if (!has("step")) add("step", "step ${1:0.01}");
    }

    if (!has("color") && !has("vector")) {
      if (type === "vec3" || type === "vec4" || !type) add("color");
      if ((components && components > 1) || !type) add("vector");
    }
  };

  switch (target.kind) {
    case "uniform":
      addUniformTags(target.type);
      break;

    case "function": {
      const documented = new Set(
        existing.filter(t => t.tag === "param").map(t => splitParam(t.value)[0])
      );

      for (const p of target.params) {
        if (!documented.has(p)) add("param", `param ${p} $0`, `@param ${p}`);
      }

      if (target.returnType !== "void" && !has("returns")) add("returns", "returns $0");
      break;
    }

    // @note tags of other declarations aren't used
    case "other":
      break;

    case "unknown":
      addUniformTags(undefined);
      add("param", "param ${1:name} $0");
      add("returns", "returns $0");
      break;
  }

  return suggestions;
};

const TAG_LINE_RE = /^[ \t]*(?:\/\*\*|\*(?!\/))?[ \t]*@(\w+)[ \t]*(.*)$/gm;

const collectTags = (text: string) =>
  [...text.matchAll(TAG_LINE_RE)].map(([, tag, value]) => ({ tag: tag!, value: value!.trim() }));

/**
 * Find the doc comment the cursor is in
 * @param before document text up to the cursor
 * @param after document text from the cursor
 * @returns `undefined` if the cursor is not inside a `/** *\/` comment
 */
export const getDocCommentContext = (before: string, after: string) => {
  const open = before.lastIndexOf("/**");

  if (open < 0 || before.lastIndexOf("*/") > open) return;

  // @note "/**" inside a line comment
  if (before.slice(before.lastIndexOf("\n", open) + 1, open).includes("//")) return;

  const close = after.indexOf("*/");
  const lineStart = before.lastIndexOf("\n") + 1;
  const lineEnd = after.indexOf("\n");

  // @note skip the line being edited, so a partially typed tag doesn't count
  const otherLines =
    (lineStart > open ? before.slice(open, lineStart) : "") +
    (lineEnd >= 0 && (close < 0 || lineEnd < close)
      ? after.slice(lineEnd, close < 0 ? undefined : close)
      : "");

  return {
    existing: collectTags(otherLines),
    // @note only the beginning matters
    code: close < 0 ? undefined : after.slice(close + 2, close + 2 + 1000),
  };
};

//#endregion
