// Entrada del teclado: puntero (ratón, lápiz, dedo) y teclado de la computadora.
//
// El sitio y el laboratorio comparten el mismo `keyAtPoint` y el mismo mapeo de
// teclas; las diferencias de gesto van como opciones, con los valores por
// defecto iguales a los del sitio:
//
//   - `glide`: arrastrar sobre el keybed desliza la nota (con TOUCH_SLOP).
//   - `glide` incluye el toque sin arrastre: suena y se apaga solo a los TAP_MS.
//   - `capture`: pointer capture en el pointerdown (laboratorio).
//   - `releaseAll`: pointerup/leave sueltan todo lo pisado (laboratorio).
//
// Nada de `window`/`document` a nivel de módulo.

import {
  HOVER_GAP,
  HOVER_LEVEL,
  TYPED_BASE,
  TYPED_SHARP,
  TYPED_WHITE_SEMITONE,
  TOUCH_SLOP
} from "./config.js";
import { midiOf } from "./geometry.js";

// El campo de texto que tiene el foco se queda con las letras. Los controles del
// panel (sliders, checkboxes, colores) nunca escriben texto, así que el teclado
// sigue sonando después de mover un slider.
function typingTarget() {
  const el = document.activeElement;
  if (!el || !el.closest) return false;
  if (el.isContentEditable) return true;
  const field = el.closest("textarea, select, input");
  if (!field) return false;
  if (field.tagName !== "INPUT") return true;
  return !["range", "checkbox", "color", "radio", "button", "submit"].includes(field.type);
}

export function createPointer({
  scene,
  onHover = null,
  glide = true,
  velocity = null,
  capture = false,
  releaseAll = false,
  preventDefault = false,
  onEnter = null,
  onLeave = null
}) {
  let drag = null;
  let lastHover = -HOVER_GAP;

  function detachWindow() {
    window.removeEventListener("pointermove", onWindowMove, true);
    window.removeEventListener("pointerup", onWindowUp, true);
    window.removeEventListener("pointercancel", onWindowCancel, true);
  }

  function onWindowMove(event) {
    if (!drag || event.pointerId !== drag.id) return;

    if (!drag.armed) {
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (Math.hypot(dx, dy) <= TOUCH_SLOP) return;
      drag.moved = true;
      if (drag.name) scene.unhold(drag.name);
      drag.name = null;
      return;
    }

    const key = scene.keyAtPoint(event);
    const name = key?.name || null;
    if (name === drag.name) return;

    if (drag.name) scene.unpress(drag.name);
    drag.name = name;
    if (key) scene.press(key.name, key.velocity);
  }

  function onWindowUp(event) {
    if (!drag || event.pointerId !== drag.id) return;

    const key = scene.keyAtPoint(event);
    const releasedName = key?.name || null;
    const wasTouch = !drag.armed;
    const tapped = wasTouch && !drag.moved && releasedName === drag.name;

    if (wasTouch) {
      if (drag.name) scene.unhold(drag.name);
      if (tapped && key) scene.playTap(midiOf(key.name), key.velocity);
      scene.setHover(null);
    } else {
      if (drag.name) scene.unpress(drag.name);
      scene.setHover(releasedName);
    }

    drag = null;
    detachWindow();
  }

  function onWindowCancel(event) {
    if (!drag || event.pointerId !== drag.id) return;
    if (drag.name) {
      if (drag.armed) scene.unpress(drag.name);
      else scene.unhold(drag.name);
    }
    drag = null;
    detachWindow();
    scene.setHover(null);
  }

  function onDown(event) {
    if (drag) return;
    const key = scene.keyAtPoint(event);
    if (!key) return;

    if (preventDefault) event.preventDefault();
    if (capture) event.target?.setPointerCapture?.(event.pointerId);

    drag = {
      id: event.pointerId,
      name: key.name,
      x: event.clientX,
      y: event.clientY,
      armed: glide ? event.pointerType !== "touch" : true,
      moved: false
    };

    if (drag.armed) {
      scene.setHover(key.name);
      scene.press(key.name, velocity === null ? key.velocity : velocity);
    } else {
      scene.hold(key.name);
    }

    if (glide) {
      window.addEventListener("pointermove", onWindowMove, true);
      window.addEventListener("pointerup", onWindowUp, true);
      window.addEventListener("pointercancel", onWindowCancel, true);
    }
  }

  function onMove(event) {
    if (drag) return;
    if (event.pointerType !== "mouse") return;

    const key = scene.keyAtPoint(event);
    const changed = scene.setHover(key?.name || null);
    if (!changed || !key || !onHover) return;

    const now = performance.now();
    if (now - lastHover < HOVER_GAP) return;
    lastHover = now;
    onHover(midiOf(key.name), HOVER_LEVEL);
  }

  // El laboratorio suelta con pointerup en el contenedor y no arrastra.
  function onUp(event) {
    if (glide) return;
    const key = scene.keyAtPoint(event);
    for (const name of [...scene.held]) {
      if (name !== key?.name) scene.unpress(name);
    }
    if (key) scene.unpress(key.name);
  }

  function onPointerLeave() {
    if (glide) {
      if (drag && drag.armed && drag.name) {
        scene.unpress(drag.name);
        drag.name = null;
        return;
      }
      if (!drag) scene.setHover(null);
      return;
    }

    for (const name of [...scene.held]) scene.unpress(name);
    scene.setHover(null);
    if (onLeave) onLeave();
  }

  function attach(container) {
    container.addEventListener("pointerdown", onDown);
    container.addEventListener("pointermove", onMove);
    container.addEventListener("pointerleave", onPointerLeave);
    if (!glide) container.addEventListener("pointerup", onUp);
    if (onEnter) container.addEventListener("pointerenter", onEnter);
    scene.onReset(() => {
      drag = null;
      detachWindow();
    });
  }

  return { attach, onDown, onMove, onUp, onLeave: onPointerLeave, cancel: onWindowCancel };
}

export function createKeyboard({ scene, keys, velocity, unlock = null, observe = null }) {
  const typed = new Map();
  let live = true;

  function releaseTyped() {
    for (const name of typed.values()) scene.unpress(name);
    typed.clear();
  }

  function onKeyDown(event) {
    if (event.repeat || event.isComposing) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (!live) return;

    const white = TYPED_WHITE_SEMITONE.get(event.code);
    if (white === undefined) return;
    if (document.querySelector("dialog[open]")) return;
    if (typingTarget()) return;

    // Swallow the mapped keys even when the note is not rendered (a narrow
    // keybed), so Firefox never opens quick-find on a letter.
    event.preventDefault();

    const semitone = event.shiftKey && TYPED_SHARP.has(white % 12) ? white + 1 : white;
    const name = keys.byMidi.get(TYPED_BASE + semitone);
    if (!name || typed.has(event.code)) return;

    typed.set(event.code, name);
    if (unlock) unlock();
    scene.press(name, velocity);
  }

  function onKeyUp(event) {
    const name = typed.get(event.code);
    if (!name) return;
    typed.delete(event.code);
    scene.unpress(name);
  }

  function watch() {
    // Capture phase: preventDefault() must land before Firefox decides to open
    // its quick-find bar on a bare letter.
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", releaseTyped);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) releaseTyped();
    });

    // The letters only listen while the keybed is on screen, plus half a
    // viewport below it: on a short window the keys load just under the fold,
    // and scrolling past them (Contents, the form) turns the mapping off.
    if (observe && "IntersectionObserver" in window) {
      new IntersectionObserver(
        ([entry]) => {
          live = entry.isIntersecting;
        },
        { rootMargin: "0px 0px 50% 0px" }
      ).observe(observe);
    }

    scene.onReset(() => typed.clear());
  }

  return { watch, releaseTyped, onKeyDown, onKeyUp, typed };
}
