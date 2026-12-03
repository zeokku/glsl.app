import { Plugin } from "vite";
import { readFileSync } from "fs";
import { resolve } from "path";
import { md, wrapSections } from "../src/markdown";

/**
 * Renders `src/markdown/changelog.md` into the static `about/index.html` page at the `<!--changelog-->` placeholder,
 * so the changelog is indexable without JS
 * @param root app root directory
 */
export const aboutPagePlugin = (root: string): Plugin => {
  const markdownPath = resolve(root, "src/markdown/changelog.md");
  const pagePath = resolve(root, "about/index.html");

  return {
    name: "about-page",

    transformIndexHtml: {
      // @note before minification strips the placeholder comment
      order: "pre",
      handler(html, { filename }) {
        if (resolve(filename) !== pagePath) return html;

        // @note shift headings one level down (versions h2 -> h3, sections h3 -> h4),
        // so they're nested under the page's "Changelog" h2
        // @note every version is a card (same as in the modal), `card` class adds blur and glow on the page
        const changelog = wrapSections(
          md(readFileSync(markdownPath, "utf8")),
          "h2",
          ' class="card"'
        ).replace(/<(\/?)h([1-5])(?=[\s>])/g, (_, slash, level) => `<${slash}h${+level + 1}`);

        return html.replace("<!--changelog-->", () => changelog);
      },
    },

    configureServer(server) {
      // @note match production (directory index), otherwise vite serves the app as spa fallback
      server.middlewares.use((req, res, next) => {
        if (req.url?.split("?")[0] !== "/about") return next();

        res.statusCode = 301;
        res.setHeader("Location", "/about/");
        res.end();
      });

      server.watcher.add(markdownPath);

      server.watcher.on("change", file => {
        if (resolve(file) === markdownPath) server.ws.send({ type: "full-reload" });
      });
    },
  };
};
