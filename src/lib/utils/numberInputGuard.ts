/**
 * User note (Dec 26, 2026): turning the mouse wheel over a quantity or price
 * changed it. The browser steps a focused number field on the wheel and on the
 * up/down arrows; figures here are only ever typed, so both are switched off
 * for every number field in the app. The page still scrolls. The up/down
 * buttons are hidden in index.css.
 */
const isNumberInput = (el: EventTarget | null): el is HTMLInputElement =>
  el instanceof HTMLInputElement && el.type === "number";

export const installNumberInputGuard = () => {
  // The wheel steps only a focused field, so letting go of it keeps the value and lets the page scroll.
  document.addEventListener(
    "wheel",
    (e) => {
      if (isNumberInput(e.target) && e.target === document.activeElement) e.target.blur();
    },
    { capture: true, passive: true },
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if ((e.key === "ArrowUp" || e.key === "ArrowDown") && isNumberInput(e.target)) e.preventDefault();
    },
    { capture: true },
  );
};
