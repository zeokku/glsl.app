// minimal subset for simple text styling
export const md = (raw: string) => {
  return (
    raw
      // @note CRLF checkouts (git autocrlf) would never split into blocks otherwise
      .replace(/\r\n/g, "\n")
      .split(/\n{2,}/g)
      .map(p => {
        let isHeader = false;

        p = p
          .replace(/^(#+) (.+)/gm, (_, h, title) => {
            isHeader = true;

            let l = h.length;
            return `<h${l}>${title}</h${l}>`;
          })
          .replace(/- [^]+/, list => {
            console.log("list =", list);

            let formatList = (source: string) =>
              "<ul>" +
              source
                .split(/^[ \t]*-/gm)
                .map(l => l.trim())
                .filter(Boolean)
                .map(l => "<li>" + l + "</li>")
                .join("") +
              "</ul>\n"; // @note add new line to split nested list from tailing items

            // @note allow only 1 level deep
            let withNested = list.replace(/(?:[ \t]+- .*(?:\r?\n)?)+/g, formatList);

            return formatList(withNested);
          })
          // @note escape html in code spans, e.g. `#include <$glsl1>`
          .replace(
            /`([^`]+)`/g,
            (_, code: string) =>
              "<code>" +
              code.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") +
              "</code>"
          )
          .replace(/\b_([^_]+)_\b/g, "<i>$1</i>")
          .replace(/\*\*([^\*]+)\*\*/g, "<b>$1</b>")
          .replace(
            /\[(.+?)\]\((.+?)\)/g,
            (_, title, url) => `<a target="_blank" href="${url}">${title}</a>`
          );

        // @note block elements can't be nested in <p>, browser would close it early leaving an empty <p>
        let isBlock = /^\s*<(ul|ol|pre|div|table|blockquote|video)\b/.test(p);

        return isHeader || isBlock ? p : "<p>" + p + "</p>";
      })
      .join("")
  );
};

/**
 * Wraps every part of rendered html that starts with the given heading (up to the next one) into a `<section>`.
 * Used to render each changelog version as a card
 * @param html output of `md()`
 * @param tag heading tag that starts a section
 * @param attrs raw attributes of the section element, e.g. ` class="card"`
 */
export const wrapSections = (html: string, tag = "h2", attrs = "") =>
  html
    .split(new RegExp(`(?=<${tag}[\s>])`))
    .map(part => (part.startsWith(`<${tag}`) ? `<section${attrs}>${part}</section>` : part))
    .join("");
