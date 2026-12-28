export function visible(selector: string) {
  // Tour targets are ordered fallbacks. A combined CSS query would instead
  // match the first element in the DOM, often the header instead of the field.
  for (const option of selector.split(",")) {
    const target = Array.from(
      document.querySelectorAll<HTMLElement>(option),
    ).find(
      (el) =>
        el.getClientRects().length &&
        getComputedStyle(el).visibility !== "hidden" &&
        !el.closest('[inert],[aria-hidden="true"]') &&
        !el.matches(":disabled"),
    );
    if (target) return target;
  }
}
