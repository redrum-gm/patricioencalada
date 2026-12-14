// Fullscreen stage for the hero keyboard (site-only).
//
// The keybed and the cover's tool row move into a body-level overlay, so native
// fullscreen (which renders only the fullscreen element's subtree) shows the
// piano and its controls. iPhone Safari has neither Element.requestFullscreen
// nor screen.orientation.lock, so the overlay is the fallback and, in portrait,
// it rotates 90° to lay the keybed out in landscape: the user turns the phone
// to play. `mapPointer` mirrors that rotation for the scene's raycaster; the
// media query is the same one styles/cover.css uses.
//
// Nothing touches window/document at module level: piano.js creates the stage
// with the elements it should move.

const ROTATED_QUERY = "(orientation: portrait) and (pointer: coarse)";
const COARSE_QUERY = "(pointer: coarse)";

export function createStage({ stage, keys, tools, toggle, onChange = null }) {
  const keysHost = stage ? stage.querySelector(".piano-stage-keys") : null;
  const barHost = stage ? stage.querySelector(".piano-stage-bar") : null;
  if (!stage || !keysHost || !barHost || !keys || !tools || !toggle) return null;

  const keysParent = keys.parentNode;
  const keysNext = keys.nextSibling;
  const toolsParent = tools.parentNode;
  const toolsNext = tools.nextSibling;
  const rotated = window.matchMedia(ROTATED_QUERY);
  const coarse = window.matchMedia(COARSE_QUERY);

  const inerted = [];
  let open = false;
  let closing = false;
  let locked = false;
  let scrollY = 0;
  let canvas = null;

  function changed() {
    if (onChange) onChange();
  }

  // --- pointer --------------------------------------------------------------

  // In the rotated stage the canvas has a CSS transform, so its bounding rect
  // is the axis-aligned box of the rotated element and cannot drive the NDC
  // math. A 90° clockwise stage maps screen (cx, cy) to local (x, y) as
  // x = cy - top and y = width - (cx - left); the size comes from the layout
  // box, which the transform does not change. Everything else (cover, lab,
  // landscape stage) keeps the scene's default rect path.
  function mapPointer(event) {
    if (!open || !rotated.matches) return null;
    if (!canvas) canvas = keys.querySelector("canvas");
    if (!canvas) return null;
    const rect = stage.getBoundingClientRect();
    return {
      x: event.clientY - rect.top,
      y: rect.width - (event.clientX - rect.left),
      width: canvas.clientWidth,
      height: canvas.clientHeight
    };
  }

  // --- page lock ------------------------------------------------------------

  function lockPage() {
    scrollY = window.scrollY;
    document.documentElement.classList.add("is-piano-stage");
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.left = "0";
    document.body.style.right = "0";
    document.body.style.width = "100%";
  }

  function unlockPage() {
    document.documentElement.classList.remove("is-piano-stage");
    document.body.style.position = "";
    document.body.style.top = "";
    document.body.style.left = "";
    document.body.style.right = "";
    document.body.style.width = "";
    // The page sets scroll-behavior: smooth; restoring the offset must not
    // animate the jump back.
    const root = document.documentElement;
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    window.scrollTo(0, scrollY);
    root.style.scrollBehavior = previous;
  }

  // Native fullscreen only renders the stage subtree, but the page behind is
  // still tabbable in the CSS fallback: inert every sibling, and keep a focus
  // guard for browsers without `inert`.
  function inertSiblings() {
    for (const element of document.body.children) {
      if (element === stage || element.hasAttribute("inert")) continue;
      if (element.tagName === "SCRIPT" || element.tagName === "STYLE" || element.tagName === "LINK") continue;
      element.setAttribute("inert", "");
      inerted.push(element);
    }
  }

  function restoreSiblings() {
    for (const element of inerted) element.removeAttribute("inert");
    inerted.length = 0;
  }

  // --- events ---------------------------------------------------------------

  // Bubble phase on purpose: an open cover-select menu closes itself on Escape
  // with a capture listener that calls preventDefault(), and that must win over
  // leaving the stage.
  function onKeyDown(event) {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (event.target.closest?.(".cover-select-menu")) return;
    event.preventDefault();
    close().catch(() => {});
  }

  function onFocusIn(event) {
    if (open && !stage.contains(event.target)) toggle.focus({ preventScroll: true });
  }

  function onFullscreenChange() {
    if (!open) return;
    if (document.fullscreenElement === stage) return;
    // Esc or the browser's own exit: the fullscreen is already gone, so tear
    // down instead of asking for another exit. close() may also be waiting for
    // its exitFullscreen() promise; teardown() is idempotent.
    teardown();
  }

  async function requestNative() {
    if (typeof stage.requestFullscreen !== "function") return;
    try {
      await stage.requestFullscreen();
    } catch (error) {
      return; // CSS fallback (iPhone) or a refused request.
    }
    if (!open) {
      // Closed while the transition was pending: do not leave the browser in
      // fullscreen on a hidden element.
      if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {});
      return;
    }

    if (coarse.matches && screen.orientation && screen.orientation.lock) {
      try {
        await screen.orientation.lock("landscape");
        if (open) locked = true;
        else screen.orientation.unlock();
      } catch (error) {
        // iOS rejects the lock; the rotated CSS stage already covers it.
      }
    }
  }

  // --- state ----------------------------------------------------------------

  function openStage() {
    if (open || closing) return;
    open = true;

    stage.hidden = false;
    keysHost.append(keys);
    barHost.append(tools);
    lockPage();
    inertSiblings();

    toggle.setAttribute("aria-pressed", "true");
    toggle.focus({ preventScroll: true });
    changed();

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    requestNative().catch(() => {});
  }

  function teardown() {
    if (!open && stage.hidden) return;
    open = false;
    closing = false;

    document.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("focusin", onFocusIn);
    document.removeEventListener("fullscreenchange", onFullscreenChange);

    if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {});
    if (locked && screen.orientation && screen.orientation.unlock) {
      try {
        screen.orientation.unlock();
      } catch (error) {
        // Nothing to unlock.
      }
    }
    locked = false;

    if (keysParent) keysParent.insertBefore(keys, keysNext);
    if (toolsParent) toolsParent.insertBefore(tools, toolsNext);
    unlockPage();
    restoreSiblings();
    stage.hidden = true;
    toggle.setAttribute("aria-pressed", "false");
    toggle.focus({ preventScroll: true });
    changed();
  }

  async function close() {
    if (!open || closing) return;
    closing = true;

    if (document.fullscreenElement === stage) {
      try {
        await document.exitFullscreen();
      } catch (error) {
        // The transition already failed; tear down anyway.
      }
    }
    teardown();
  }

  toggle.addEventListener("click", () => (open ? close().catch(() => {}) : openStage()));

  return { open: openStage, close, mapPointer, isOpen: () => open };
}
