import { parseDocument } from "htmlparser2";

const BLOCK_TAGS = new Set([
  "article",
  "div",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "pre",
  "section",
]);
const IGNORED_TAGS = new Set(["script", "style", "noscript"]);
const MAX_DESCRIPTION_DEPTH = 128;
const MAX_DESCRIPTION_CHARS = 1_000_000;

type ImportedHtmlNode = ReturnType<typeof parseDocument>["children"][number];

function hasEncodedHtmlTag(value: string) {
  return /&(?:amp;)?lt;\s*(?:\/\s*)?[a-z][a-z0-9:-]*(?:\s|&(?:amp;)?gt;)/i.test(value);
}

function decodeEncodedMarkupLayer(value: string) {
  const entities: Record<string, string> = {
    "#39": "'",
    amp: "&",
    apos: "'",
    gt: ">",
    lt: "<",
    quot: '"',
  };

  return value.replace(/&(amp|lt|gt|quot|apos|#39);/gi, (entity) => {
    return entities[entity.slice(1, -1).toLocaleLowerCase()] ?? entity;
  });
}

function unwrapEncodedMarkup(value: string) {
  let normalizedValue = value;

  for (let depth = 0; depth < 2 && hasEncodedHtmlTag(normalizedValue); depth += 1) {
    normalizedValue = decodeEncodedMarkupLayer(normalizedValue);
  }

  return normalizedValue;
}

function normalizePlainText(value: string) {
  const lines = value.replace(/\u00a0/g, " ").replace(/\r\n?/g, "\n").split("\n");
  const normalizedLines = lines.map((line) => {
    const leadingWhitespace = /^\s*/.exec(line)?.[0] ?? "";
    const normalizedContent = line.slice(leadingWhitespace.length).replace(/\s+/g, " ").trim();

    return normalizedContent ? `${leadingWhitespace ? "  " : ""}${normalizedContent}` : "";
  });

  return normalizedLines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function normalizeImportedHtmlToPlainText(content: string) {
  const document = parseDocument(unwrapEncodedMarkup(content), { decodeEntities: true });
  const parts: string[] = [];
  let length = 0;
  let tail = "";

  const append = (text: string) => {
    length += text.length;
    if (length > MAX_DESCRIPTION_CHARS) {
      throw new RangeError("Imported description exceeds the text limit.");
    }
    parts.push(text);
    // Only the last two characters matter for paragraph spacing.
    tail = (tail + text.slice(-2)).slice(-2);
  };

  const appendBreak = (count = 1) => {
    if (!tail.endsWith("\n")) append("\n");
    if (count === 2 && !tail.endsWith("\n\n")) append("\n");
  };

  const visit = (nodes: ImportedHtmlNode[], depth = 0, listDepth = 0): void => {
    if (depth > MAX_DESCRIPTION_DEPTH) {
      throw new RangeError("Imported description exceeds the nesting limit.");
    }
    for (const node of nodes) {
      if (node.type === "text") {
        append(node.data);
        continue;
      }

      if (node.type !== "tag") {
        continue;
      }

      const tagName = node.name.toLocaleLowerCase();
      if (IGNORED_TAGS.has(tagName)) {
        continue;
      }
      if (tagName === "br") {
        appendBreak();
        continue;
      }
      if (tagName === "ul" || tagName === "ol") {
        const listBreakCount = listDepth > 0 ? 1 : 2;
        appendBreak(listBreakCount);
        visit(node.children, depth + 1, listDepth + 1);
        appendBreak(listBreakCount);
        continue;
      }
      if (tagName === "li") {
        appendBreak();
        // normalizePlainText retains exactly one indent for any nested item.
        append(listDepth > 1 ? "  - " : "- ");
        visit(node.children, depth + 1, listDepth);
        appendBreak();
        continue;
      }
      if (BLOCK_TAGS.has(tagName)) {
        appendBreak(2);
        visit(node.children, depth + 1, listDepth);
        appendBreak(2);
        continue;
      }

      visit(node.children, depth + 1, listDepth);
    }
  };

  visit(document.children);
  return normalizePlainText(parts.join(""));
}
