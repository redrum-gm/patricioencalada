// Entrada del teclado: puntero (ratón, lápiz, dedo) y teclado de la computadora.
//
// El sitio y el laboratorio comparten el mismo `keyAtPoint` y el mismo mapeo de
// teclas; las diferencias de gesto van como opciones, con los valores por
// defecto iguales a los del sitio:
//
//   - `glide`: arrastrar sobre el keybed desliza la nota (con TOUCH_SLOP).
//   - `glide` incluye el toque sin arrastre: la nota suena al bajar y, si el
//     toque dura menos que TAP_MS, sigue sonando hasta TAP_MS.
//   - `capture`: pointer capture en el pointerdown (laboratorio).
//   - `releaseAll`: pointerup/leave sueltan todo lo pisado (laboratorio).
//
// Cada puntero activo vive en un `Map`, así que varios dedos tocan a la vez y
// cada uno mantiene su nota, su glissando y su cola de tap.
//
// Nada de `window`/`document` a nivel de módulo.

import {
  HOVER_GAP,
  HOVER_LEVEL,
  TAP_MS,
  TYPED_BASE,
  TYPED_SEMITONE_MAP,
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
  const pointers = new Map();
  let lastHover = -HOVER_GAP;

  function heldElsewhere(name, id) {
    for (const [otherId, pointer] of pointers) {
      if (otherId !== id && pointer.name === name) return true;
    }
    return false;
  }

  // Suelta la nota del puntero. `ring` la deja sonando ese resto de TAP_MS: la
  // tecla se levanta ya, pero el sample sigue hasta completar el toque.
  function release(pointer, ring = 0) {
    const name = pointer.name;
    pointer.name = null;
    if (!name || heldElsewhere(name, pointer.id)) return;
    scene.unpress(name, ring > 0 ? { ring } : undefined);
  }

  function attachWindow() {
    window.addEventListener("pointermove", onWindowMove, true);
    window.addEventListener("pointerup", onWindowUp, true);
    window.addEventListener("pointercancel", onWindowCancel, true);
  }

  function detachWindow() {
    window.removeEventListener("pointermove", onWindowMove, true);
    window.removeEventListener("pointerup", onWindowUp, true);
    window.removeEventListener("pointercancel", onWindowCancel, true);
  }

  function onWindowMove(event) {
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;

    if (!pointer.armed) {
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      if (Math.hypot(dx, dy) <= TOUCH_SLOP) return;
      // El toque se volvió gesto: desde acá el dedo se comporta como el mouse.
      // La nota sigue hasta que cambie de tecla; un scroll la corta con el
      // pointercancel.
      pointer.moved = true;
      pointer.armed = true;
      return;
    }

    const key = scene.keyAtPoint(event);
    const name = key?.name || null;
    if (name === pointer.name) return;

    release(pointer);
    pointer.name = name;
    if (key) scene.press(key.name, key.velocity);
  }

  function onWindowUp(event) {
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;

    const releasedName = scene.keyAtPoint(event)?.name || null;
    if (pointer.touch) {
      const elapsed = performance.now() - pointer.at;
      const tapped = !pointer.moved && releasedName === pointer.name;
      release(pointer, tapped ? Math.max(0, TAP_MS - elapsed) : 0);
      scene.setHover(null);
    } else {
      release(pointer);
      scene.setHover(releasedName);
    }

    pointers.delete(pointer.id);
    if (!pointers.size) detachWindow();
  }

  function onWindowCancel(event) {
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;
    release(pointer);
    pointers.delete(pointer.id);
    scene.setHover(null);
    if (!pointers.size) detachWindow();
  }

  function onDown(event) {
    if (pointers.has(event.pointerId)) return;
    const key = scene.keyAtPoint(event);
    if (!key) return;

    if (preventDefault) event.preventDefault();
    if (capture) event.target?.setPointerCapture?.(event.pointerId);

    const touch = event.pointerType === "touch";
    const pointer = {
      id: event.pointerId,
      name: key.name,
      x: event.clientX,
      y: event.clientY,
      touch,
      armed: glide ? !touch : true,
      moved: false,
      at: performance.now()
    };
    pointers.set(pointer.id, pointer);

    // Touch también suena al bajar: es lo que permite el acorde con varios
    // dedos. El hover sigue siendo del mouse.
    if (pointer.armed) scene.setHover(key.name);
    scene.press(key.name, velocity === null ? key.velocity : velocity);

    if (glide && pointers.size === 1) attachWindow();
  }

  function onMove(event) {
    if (pointers.size) return;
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
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;
    release(pointer);
    pointers.delete(pointer.id);
  }

  function onPointerLeave() {
    if (glide) {
      for (const pointer of pointers.values()) {
        if (pointer.armed) release(pointer);
      }
      if (!pointers.size) scene.setHover(null);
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
      pointers.clear();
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

    const base = TYPED_SEMITONE_MAP.get(event.code);
    if (base === undefined) return;
    if (document.querySelector("dialog[open]")) return;
    if (typingTarget()) return;

    // Swallow the mapped keys even when the note is not rendered (a narrow
    // keybed), so Firefox never opens quick-find on a letter.
    event.preventDefault();

    const name = keys.byMidi.get(TYPED_BASE + base);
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
