"use client";

import { useEffect, useRef } from "react";

type Spot = [x: number, y: number];
const STEP = 24;

// A pinboard. Each card can be dragged by its note, or moved with the arrow keys; where you leave it is remembered in this browser.
// Positions go straight to the page's styles, so dragging never re-draws the cards.
export function Board({ id, className = "", children }: { id: string; className?: string; children: React.ReactNode }) {
  const board = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = board.current!;
    const store = `control-board-${id}`;
    const pins = () => [...root.querySelectorAll<HTMLElement>("[data-pin]")];
    const wide = window.matchMedia("(min-width: 1024px)");
    let spots: Record<string, Spot> = {};
    try { spots = JSON.parse(localStorage.getItem(store) ?? "{}") ?? {}; } catch { /* start tidy */ }

    // Keep the whole card on the board, whatever the window size is now.
    const place = (pin: HTMLElement, [x, y]: Spot): Spot => {
      const minX = -pin.offsetLeft, minY = -pin.offsetTop;
      const spot: Spot = [Math.round(Math.max(minX, Math.min(x, minX + root.clientWidth - pin.offsetWidth))), Math.round(Math.max(minY, Math.min(y, minY + root.clientHeight - pin.offsetHeight)))];
      pin.style.translate = `${spot[0]}px ${spot[1]}px`;
      return spot;
    };
    const showTidy = () => { root.dataset.moved = String(wide.matches && Object.keys(spots).length > 0); };
    const save = () => { try { localStorage.setItem(store, JSON.stringify(spots)); } catch { /* private window: lasts until you leave */ } showTidy(); };
    const arrange = () => {
      for (const pin of pins()) {
        const spot = spots[pin.dataset.pin!];
        if (wide.matches && Array.isArray(spot) && spot.every(Number.isFinite)) place(pin, spot); else pin.style.translate = "";
      }
      showTidy();
    };
    arrange();
    const watch = new ResizeObserver(arrange);
    watch.observe(root);

    let top = 1;
    let held: { pin: HTMLElement; from: Spot; x: number; y: number; lastX: number; now: Spot } | null = null;
    const gripOf = (e: Event) => (wide.matches && e.target instanceof Element ? e.target.closest<HTMLElement>("[data-grip]") : null);
    const spotOf = (pin: HTMLElement): Spot => spots[pin.dataset.pin!] ?? [0, 0];

    const down = (e: PointerEvent) => {
      const grip = gripOf(e), pin = grip?.closest<HTMLElement>("[data-pin]");
      if (!grip || !pin || e.button !== 0) return;
      grip.setPointerCapture(e.pointerId);
      const from = spotOf(pin);
      held = { pin, from, x: e.clientX, y: e.clientY, lastX: e.clientX, now: from };
      pin.style.zIndex = String(++top);
      pin.dataset.held = "true";
    };
    const move = (e: PointerEvent) => {
      if (!held) return;
      held.now = place(held.pin, [held.from[0] + e.clientX - held.x, held.from[1] + e.clientY - held.y]);
      // The card swings a little behind the hand.
      held.pin.style.setProperty("--sway", `${Math.max(-5, Math.min(5, (e.clientX - held.lastX) * 0.5))}deg`);
      held.lastX = e.clientX;
    };
    const up = () => {
      if (!held) return;
      const { pin, now, from } = held;
      held = null;
      delete pin.dataset.held;
      pin.style.removeProperty("--sway");
      if (now[0] !== from[0] || now[1] !== from[1]) { spots[pin.dataset.pin!] = now; save(); }
    };
    const key = (e: KeyboardEvent) => {
      const pin = gripOf(e)?.closest<HTMLElement>("[data-pin]");
      const by = ({ ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] } as Record<string, Spot>)[e.key];
      if (!pin || !by) return;
      e.preventDefault();
      const [x, y] = spotOf(pin);
      pin.style.zIndex = String(++top);
      spots[pin.dataset.pin!] = place(pin, [x + by[0], y + by[1]]);
      save();
    };
    const tidy = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest("[data-tidy]")) return;
      spots = {};
      for (const pin of pins()) { pin.style.translate = ""; pin.style.zIndex = ""; }
      root.querySelector<HTMLElement>("[data-grip]")?.focus({ preventScroll: true });
      save();
    };
    root.addEventListener("pointerdown", down);
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerup", up);
    root.addEventListener("pointercancel", up);
    root.addEventListener("keydown", key);
    root.addEventListener("click", tidy);
    return () => {
      watch.disconnect();
      root.removeEventListener("pointerdown", down);
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerup", up);
      root.removeEventListener("pointercancel", up);
      root.removeEventListener("keydown", key);
      root.removeEventListener("click", tidy);
    };
  }, [id]);
  return (
    <div ref={board} className={`board ${className}`}>
      {children}
      <button type="button" data-tidy className="board-tidy">Tidy up</button>
    </div>
  );
}
