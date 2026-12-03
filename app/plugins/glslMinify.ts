import type { Plugin } from "vite";
import { readFile } from "fs/promises";

const QUERY = "?minify";

const isPreprocessor = (line: string) => line.startsWith("#");

/**
 * Removes spaces around operators and punctuation. Spaces between two `+`/`-` are kept: `a - -b` is not `a--b`
 */
const squeezeCode = (code: string) =>
  code
    .replace(/ ?([{}()[\];,=<>?:!&|^%*/]) ?/g, "$1")
    .replace(/(?<![+-]) ([+-])/g, "$1")
    .replace(/([+-]) (?![+-])/g, "$1");

/**
 * Basic GLSL minification: strips comments and whitespace.
 * Preprocessor directives stay on their own lines with only their whitespace runs collapsed:
 * `#define F (x)` and `#define F(x)` are different macros
 */
export const minifyGlsl = (source: string) => {
  // @note GLSL has no string literals, so comments can't be inside of one
  const lines = source
    .replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "")
    .split("\n")
    .map(line => line.trim().replace(/\s+/g, " "))
    .filter(Boolean);

  const chunks: string[] = [];
  let code: string[] = [];

  const flushCode = () => {
    if (code.length) chunks.push(squeezeCode(code.join(" ")));
    code = [];
  };

  for (const line of lines) {
    if (!isPreprocessor(line)) {
      code.push(line);
      continue;
    }

    flushCode();
    chunks.push(line);
  }

  flushCode();

  return chunks.join("\n");
};

/**
 * `import source from "./shader.frag?minify"` imports the shader as a minified string
 */
export const glslMinifyPlugin = (): Plugin => ({
  name: "glsl-minify",

  async load(id) {
    if (!id.endsWith(QUERY)) return;

    const file = id.slice(0, -QUERY.length);

    return `export default ${JSON.stringify(minifyGlsl(await readFile(file, "utf8")))}`;
  },
});
