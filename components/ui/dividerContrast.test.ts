import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** The value of a token inside one block (the text from `start` to the next closing brace). */
function token(start: string, name: string) {
  const block = css.slice(css.indexOf(start)).split("}")[0];
  return block.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`))![1];
}

// WCAG 1.4.11: a divider that carries meaning needs 3:1 against what it sits on (the strip is surface-2).
describe("--color-divider", () => {
  it.each([
    ["dark", "@theme static"],
    ["light", '[data-theme="light"] {'],
  ])("has at least 3:1 contrast on the %s strip", (_n, start) => {
    expect(contrast(token(start, "--color-divider"), token(start, "--color-surface-2"))).toBeGreaterThanOrEqual(3);
  });
});
