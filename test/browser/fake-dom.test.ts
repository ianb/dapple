// The fake DOM's own behavior where tests lean on it: closest, and what a press does to the focus.
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { FakeElement, fakeDocument, moveFocus } from "../fake-dom.js";

afterEach(() => {
  moveFocus(null);
  FakeElement.liveFocus = false;
});

/** A layer holding a card that holds a button and a link, and a canvas beside the layer. */
function tree(): { root: FakeElement; layer: FakeElement; card: FakeElement; button: FakeElement; link: FakeElement; label: FakeElement; canvas: FakeElement } {
  const el = (tag: string, attrs?: Record<string, string>): FakeElement => {
    const e = new FakeElement(tag);
    for (const [k, v] of Object.entries(attrs ?? {})) e.setAttribute(k, v);
    return e;
  };
  const [root, layer, card, button, link, label, canvas] = [el("div"), el("div"), el("div", { id: "card", "data-kind": "popup" }), el("button"), el("a", { href: "#x" }), el("span"), el("canvas", { tabindex: "0" })];
  layer.className = "dapple-layer";
  card.className = "dapple-popup dapple-popup-body";
  root.append(canvas, layer);
  layer.append(card);
  card.append(button, link);
  button.append(label);
  return { root, layer, card, button, link, label, canvas };
}

test("closest walks up to the nearest match of a tag, class, id or attribute, or of any in a comma list", () => {
  const t = tree();
  assert.equal(t.label.closest("button"), t.button);
  assert.equal(t.label.closest("a[href], button"), t.button);
  assert.equal(t.link.closest("a[href], button"), t.link);
  assert.equal(t.label.closest(".dapple-popup-body"), t.card);
  assert.equal(t.label.closest("div.dapple-popup#card"), t.card);
  assert.equal(t.label.closest('[data-kind="popup"]'), t.card);
  assert.equal(t.label.closest('[data-kind="menu"]'), null);
  assert.equal(t.label.closest("canvas"), null, "a sibling's subtree is not an ancestor");
  assert.equal(t.card.closest("div"), t.card, "an element is its own closest match");
});

test("a press bubbles pointerdown then mousedown, then moves focus to the nearest focusable element, naming where focus came from and goes", () => {
  const t = tree(), seen: string[] = [];
  const named = (el: unknown): string => (el === t.canvas ? "canvas" : el === t.button ? "button" : "nothing");
  const note = (who: string, on: { el: FakeElement; types: string[] }): void => {
    for (const type of on.types) on.el.addEventListener(type, (e) => void seen.push(`${who} ${type}${typeof e === "object" && e !== null && "relatedTarget" in e ? ` from/to ${named(e.relatedTarget)}` : ""}`));
  };
  note("layer", { el: t.layer, types: ["pointerdown", "mousedown", "focusin", "focusout"] });
  note("button", { el: t.button, types: ["focus", "blur"] });
  note("canvas", { el: t.canvas, types: ["focus", "blur"] });
  moveFocus(t.canvas);
  seen.length = 0;
  // A press on the label inside the button: the button is the nearest focusable.
  t.label.press();
  assert.equal(fakeDocument.activeElement, t.button);
  assert.deepEqual(seen, ["layer pointerdown", "layer mousedown", "canvas blur from/to button", "button focus from/to canvas", "layer focusin from/to canvas"]);
  // A press on the button that already has the focus moves nothing.
  seen.length = 0;
  t.button.press();
  assert.deepEqual(seen, ["layer pointerdown", "layer mousedown"]);
  // A press on something not focusable, with nothing focusable above it, takes the focus away.
  seen.length = 0;
  t.card.press();
  assert.equal(fakeDocument.activeElement, null);
  assert.deepEqual(seen, ["layer pointerdown", "layer mousedown", "button blur from/to nothing", "layer focusout from/to nothing"]);
});

test("a listener that prevents the press's default keeps the focus where it was", () => {
  const t = tree();
  moveFocus(t.canvas);
  t.layer.addEventListener("pointerdown", (e) => {
    if (typeof e === "object" && e !== null && "preventDefault" in e && typeof e.preventDefault === "function") e.preventDefault();
  });
  const { pointerdown } = t.button.press();
  assert.equal(pointerdown.defaultPrevented, true);
  assert.equal(fakeDocument.activeElement, t.canvas);
});

test("focus() and blur() only record the call unless a test turns live focus on", () => {
  const t = tree();
  t.canvas.focus();
  assert.equal(fakeDocument.activeElement, null);
  assert.deepEqual(t.canvas.calls, ["focus"]);
  FakeElement.liveFocus = true;
  t.canvas.focus();
  assert.equal(fakeDocument.activeElement, t.canvas);
  t.canvas.blur();
  assert.equal(fakeDocument.activeElement, null);
});
