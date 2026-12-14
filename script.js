(() => {
  var EN = window.EN || {};

  // --- i18n engine ----------------------------------------------------------
  function t(key) {
    return Object.prototype.hasOwnProperty.call(EN, key) ? EN[key] : key;
  }

  // t() always returns English; tv() respects the active language, for strings
  // the viewer writes itself instead of reading from the DOM.
  function tv(key) {
    return cur === "es" ? key : t(key);
  }

  // One button: clicking anywhere on it flips the language, and the ES/EN
  // spans only show which one is active.
  var langToggle = document.getElementById("lang");
  var langOpts = langToggle ? langToggle.querySelectorAll("[data-lang]") : [];
  var T0 = document.title;
  var orig = new Map();
  var origA = new Map();
  var blocks = [];
  // Templates are inert, so their [data-en] blocks and text nodes live outside
  // document.body: walk their content too, or the class sheets stay in Spanish.
  var roots = [document.body].concat(
    Array.prototype.slice.call(document.querySelectorAll("template")).map(t => t.content)
  );

  // Capture the Spanish markup of every [data-en] block once, before any swap.
  roots.forEach(root => {
    root.querySelectorAll("[data-en]").forEach(el => {
      el.setAttribute("data-es", el.innerHTML);
      blocks.push(el);
    });
  });

  var ATTRS = ["aria-label", "alt", "placeholder", "title"];

  function apply(l) {
    // 1. Multi-node headings: swap the whole innerHTML so <br> and <span> survive.
    blocks.forEach(el => {
      var en = el.getAttribute("data-en");
      el.innerHTML = l === "en" && en ? en : el.getAttribute("data-es");
    });

    // 2. Plain text nodes. Skip anything inside a [data-en] block, already handled,
    //    and anything the media viewer owns, which is kept in sync further down.
    roots.forEach(root => {
      var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      var n;
      while (n = w.nextNode()) {
        var parent = n.parentNode;
        if (parent && parent.closest && parent.closest("script,style,[data-en],#viewer-body,#viewer-title,[data-i18n-skip]")) continue;
        if (!orig.has(n)) {
          // Keys are whitespace-normalised: the markup wraps sentences across lines,
          // so a raw text node carries newlines and tabs that a plain key would miss.
          var raw = n.nodeValue;
          var key = raw.replace(/\s+/g, " ").trim();
          if (!key || !Object.prototype.hasOwnProperty.call(EN, key)) continue;
          orig.set(n, [raw, key]);
        }
        var o = orig.get(n);
        if (!o) continue;
        n.nodeValue = l === "es" ? o[0] : o[0].replace(o[0].trim(), EN[o[1]]);
      }
    });

    // 3. Attributes that carry visible or assistive text.
    roots.forEach(root => {
      root.querySelectorAll("[aria-label],[alt],[placeholder],[title]").forEach(e => {
        if (e.closest && e.closest("[data-i18n-skip]")) return;
        if (viewerBody && viewerBody.contains(e)) return;
        var o = origA.get(e) || {};
        ATTRS.forEach(at => {
          if (!e.hasAttribute(at)) return;
          if (!(at in o)) o[at] = e.getAttribute(at);
          e.setAttribute(at, l === "es" ? o[at] : t(o[at]));
        });
        origA.set(e, o);
      });
    });

    // 4. Document-level state.
    document.title = l === "es" ? T0 : t(T0);
    document.documentElement.lang = l;
    langOpts.forEach(o => {
      o.classList.toggle("is-active", o.getAttribute("data-lang") === l);
    });
    if (langToggle) langToggle.setAttribute("aria-pressed", l === "en" ? "true" : "false");
    try {
      localStorage.setItem("lang", l);
    } catch (e) {}

    // 5. An open viewer reads its title and alt from the page, so refresh them.
    refreshViewerLabels();
  }

  // Spanish is the page language; only an explicit choice switches to English.
  // Auto-detecting here would hand Googlebot (en-US) the English copy.
  var cur = "es";
  try {
    cur = localStorage.getItem("lang") || "es";
  } catch (e) {}
  if (cur !== "en") cur = "es";

  if (langToggle) {
    langToggle.addEventListener("click", () => {
      cur = cur === "es" ? "en" : "es";
      apply(cur);
    });
  }
  apply(cur);

  // The cover foot shows the current year so the copy never goes stale. It
  // rolls to the next one in December, a month before the calendar does.
  var now = new Date();
  var liveYear = new Date(now.getFullYear(), now.getMonth() + 1, 1).getFullYear();
  document.querySelectorAll("[data-year]").forEach(el => {
    el.textContent = liveYear;
  });

  // --- media viewer ---------------------------------------------------------
  // One <dialog> for images, YouTube videos and class sheets. Every trigger is
  // a real link, so the feature degrades to plain navigation when this never runs.
  var viewer = document.getElementById("viewer");
  var viewerInner = viewer ? viewer.querySelector(".viewer-inner") : null;
  var viewerBody = document.getElementById("viewer-body");
  var viewerTitle = document.getElementById("viewer-title");
  var viewerClose = document.getElementById("viewer-close");
  var viewerExternal = document.getElementById("viewer-external");
  var viewerPrev = document.getElementById("viewer-prev");
  var viewerNext = document.getElementById("viewer-next");
  var viewerCount = document.getElementById("viewer-count");
  var viewerStatus = document.getElementById("viewer-status");
  var viewerState = null;

  function viewerIsOpen() {
    return !!viewer && (viewer.open === true || viewer.hasAttribute("open"));
  }

  // Titles are read from the page so they follow the active language.
  function triggerTitle(a) {
    var el = a.querySelector("h3");
    if (!el && a.closest) {
      var fig = a.closest(".fig");
      if (fig) el = fig.querySelector("span");
    }
    if (!el && a.parentElement) el = a.parentElement.querySelector(".name-tag");
    if (el) return (el.textContent || "").replace(/\s+/g, " ").trim();
    return triggerAlt(a);
  }

  function triggerAlt(a) {
    var img = a.querySelector("img");
    return img ? img.getAttribute("alt") || "" : "";
  }

  function videoId(a) {
    var explicit = a.getAttribute("data-video");
    if (explicit) return explicit;
    var m = /[?&]v=([\w-]+)/.exec(a.getAttribute("href") || "");
    return m ? m[1] : "";
  }

  // Two triggers can point at the same media: the big band photo is both in the
  // cover collage and in the index portrait, but the carousel lists it once.
  function mediaKey(a, type) {
    if (type === "video") return videoId(a);
    if (type === "class") return a.getAttribute("data-sheet") || "";
    return a.getAttribute("href") || "";
  }

  // Same-type siblings in DOM order: images browse images, videos browse videos.
  // The archive <template> is inert and outside document queries, but its photos
  // are part of the gallery, so they come after the visible ones. Only the first
  // trigger of each media is kept, so the carousel never repeats a photo.
  function siblingsOf(type) {
    var list = [];
    var seen = new Set();
    var add = el => {
      var key = mediaKey(el, type);
      if (key && seen.has(key)) return;
      seen.add(key);
      list.push(el);
    };
    document.querySelectorAll('[data-viewer="' + type + '"]').forEach(add);
    document.querySelectorAll("template").forEach(tpl => {
      tpl.content.querySelectorAll('[data-viewer="' + type + '"]').forEach(add);
    });
    return list;
  }

  function currentTrigger() {
    return viewerState ? viewerState.list[viewerState.index] : null;
  }

  // The caption bar must line up with the media, not with the widest caption.
  // A 300px photo would otherwise get a 600px bar hanging off to the left.
  function syncInnerWidth() {
    if (!viewerInner) return;
    // A class sheet is sized by its own max-width, not by the photo.
    if (viewerState && viewerState.type === "class") {
      viewerInner.style.width = "";
      return;
    }
    var media = viewerBody.firstElementChild;
    if (!media) return;
    // An image that has not decoded yet has no intrinsic size: its box is just
    // the 2px border. Measuring it would pin the inner to 2px, and max-width
    // would then clamp the photo to that for good.
    if (media.tagName === "IMG" && !media.naturalWidth) return;
    var w = media.getBoundingClientRect().width;
    if (w > 0) viewerInner.style.width = Math.ceil(w) + "px";
  }

  function renderMedia() {
    var a = currentTrigger();
    if (!a) return;
    // Release the previous width first: max-width:100% would otherwise clamp the
    // new media to the old container and a small photo would stick to the next.
    if (viewerInner) viewerInner.style.width = "";
    viewerBody.innerHTML = "";
    if (viewerState.type === "class") {
      // The sheet lives in an inert <template>: its photo is only fetched now.
      var tpl = document.getElementById(a.getAttribute("data-sheet"));
      if (tpl && tpl.content) viewerBody.appendChild(tpl.content.cloneNode(true));
    } else if (viewerState.type === "video") {
      var frame = document.createElement("iframe");
      frame.className = "viewer-frame";
      frame.setAttribute("allow", "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share");
      frame.setAttribute("allowfullscreen", "");
      frame.setAttribute("frameborder", "0");
      frame.setAttribute("title", triggerTitle(a));
      // Set src last: nothing is requested until the dialog is actually opening.
      frame.setAttribute("src", "https://www.youtube-nocookie.com/embed/" + videoId(a) + "?autoplay=1&rel=0");
      viewerBody.appendChild(frame);
    } else {
      var img = document.createElement("img");
      img.className = "viewer-img";
      img.setAttribute("alt", triggerAlt(a));
      img.setAttribute("src", a.getAttribute("href"));
      // Only this image may size the bar: a late load from a photo the user
      // already stepped past would otherwise measure the wrong one.
      img.addEventListener("load", () => {
        if (viewerBody.firstElementChild === img) syncInnerWidth();
      });
      viewerBody.appendChild(img);
      if (img.complete) syncInnerWidth();
    }
    // A long sheet keeps its scroll position when stepping; start each one at the top.
    if (viewerBody) viewerBody.scrollTop = 0;
    syncInnerWidth();
  }

  function renderBar() {
    var a = currentTrigger();
    if (!a) return;
    var total = viewerState.list.length;
    var n = viewerState.index + 1;
    var title = triggerTitle(a);
    var single = total < 2;

    if (viewerTitle) viewerTitle.textContent = title;
    if (viewerCount) {
      viewerCount.textContent = n + " / " + total;
      viewerCount.hidden = single;
    }
    if (viewerPrev) {
      viewerPrev.hidden = single;
      viewerPrev.setAttribute("aria-label", tv("Anterior"));
    }
    if (viewerNext) {
      viewerNext.hidden = single;
      viewerNext.setAttribute("aria-label", tv("Siguiente"));
    }
    if (viewerClose) viewerClose.setAttribute("aria-label", tv("Cerrar"));

    // One announcement per change, instead of a silent counter.
    if (viewerStatus) {
      var key = viewerState.type === "video" ? "Vídeo {n} de {total}"
        : viewerState.type === "class" ? "Clase {n} de {total}"
        : "Imagen {n} de {total}";
      var said = tv(key).replace("{n}", n).replace("{total}", total);
      viewerStatus.textContent = title ? said + ": " + title : said;
    }

    var frame = viewerBody.querySelector(".viewer-frame");
    if (frame) frame.setAttribute("title", title);

    if (viewerExternal) {
      if (viewerState.type === "video") {
        viewerExternal.hidden = false;
        viewerExternal.textContent = tv("Ver en YouTube");
        viewerExternal.setAttribute("href", "https://www.youtube.com/watch?v=" + videoId(a));
      } else {
        viewerExternal.hidden = true;
        viewerExternal.removeAttribute("href");
      }
    }
  }

  function render() {
    renderMedia();
    renderBar();
  }

  function refreshViewerLabels() {
    if (!viewerState || !viewerIsOpen()) return;
    renderBar();
  }

  function step(delta) {
    if (!viewerState) return;
    var total = viewerState.list.length;
    if (total < 2) return;
    // Wrap-around: the counter always shows where you are, and no arrow is ever
    // a dead end on a set this small.
    viewerState.index = (viewerState.index + delta + total) % total;
    render();
  }

  function openViewer(a) {
    if (!viewer || !a) return;
    var type = a.getAttribute("data-viewer") === "video" ? "video"
      : a.getAttribute("data-viewer") === "class" ? "class"
      : "image";
    // The YouTube iframe would play over the background piano, so only a video
    // asks the music module to fade its piece out (images and sheets keep it).
    if (type === "video" && typeof CustomEvent === "function") {
      document.dispatchEvent(new CustomEvent("piano:music-pause"));
    }
    var list = siblingsOf(type);
    var index = list.indexOf(a);
    if (index < 0) {
      // A trigger skipped as a duplicate (the index portrait) opens the entry
      // that kept the same media.
      var key = mediaKey(a, type);
      index = list.findIndex(el => mediaKey(el, type) === key);
    }
    viewerState = {
      type: type,
      list: list,
      index: index < 0 ? 0 : index,
      trigger: a
    };
    viewer.classList.toggle("viewer--class", type === "class");
    render();
    if (typeof viewer.showModal === "function") viewer.showModal();
    else viewer.setAttribute("open", "");
    // A cached image may have finished before the dialog was visible, when the
    // measure was 0; size the bar now that it has a layout box.
    syncInnerWidth();
    document.body.classList.add("viewer-open");
    if (viewerClose && viewerClose.focus) viewerClose.focus();
  }

  function finishClose() {
    if (viewerBody) viewerBody.innerHTML = "";
    if (viewerInner) viewerInner.style.width = "";
    if (viewerStatus) viewerStatus.textContent = "";
    if (viewer) viewer.classList.remove("viewer--class");
    document.body.classList.remove("viewer-open");
    var state = viewerState;
    var book = state && state.toBook ? document.getElementById("book") : null;
    viewerState = null;
    if (book) {
      book.scrollIntoView({ behavior: "smooth", block: "start" });
      focusBook();
    } else if (state && state.trigger && state.trigger.focus) {
      state.trigger.focus();
    }
  }

  function closeViewer() {
    if (!viewer) return;
    if (typeof viewer.close === "function") viewer.close();
    else {
      viewer.removeAttribute("open");
      finishClose();
    }
  }

  if (viewer) {
    // A native <dialog> fires "close" for the button, for Escape and for close().
    viewer.addEventListener("close", finishClose);
    if (viewerClose) viewerClose.addEventListener("click", closeViewer);
    if (viewerPrev) viewerPrev.addEventListener("click", () => step(-1));
    if (viewerNext) viewerNext.addEventListener("click", () => step(1));
    viewer.addEventListener("keydown", e => {
      if (e.key === "Escape") {
        // Handled here so it also works when showModal() is unavailable;
        // preventDefault keeps the native cancel from closing a second time.
        e.preventDefault();
        closeViewer();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        step(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        step(-1);
      }
    });
    viewer.addEventListener("click", e => {
      // With showModal() the backdrop reports the dialog itself as the target.
      if (e.target === viewer) closeViewer();
    });
    if (viewerBody) {
      viewerBody.addEventListener("click", e => {
        var cta = e.target && e.target.closest ? e.target.closest(".class-cta") : null;
        if (!cta || !viewerState) return;
        e.preventDefault();
        viewerState.toBook = true;
        closeViewer();
      });
    }
    window.addEventListener("resize", () => {
      if (viewerIsOpen()) syncInnerWidth();
    });
  }

  document.addEventListener("click", e => {
    var a = e.target && e.target.closest ? e.target.closest("[data-viewer]") : null;
    if (!a) return;
    // Leave modified and middle clicks to the browser: the href is the fallback.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (typeof e.button === "number" && e.button !== 0) return;
    e.preventDefault();
    openViewer(a);
  });

  // --- spiral binder --------------------------------------------------------
  function makeNoise(size, alpha) {
    var c = document.createElement("canvas");
    c.width = c.height = size;
    var ctx = c.getContext("2d");
    var img = ctx.createImageData(size, size);
    for (var i = 0; i < img.data.length; i += 4) {
      var v = Math.random() * 255 | 0;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = alpha;
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL();
  }
  var root = document.documentElement;
  root.style.setProperty("--noise", `url(${makeNoise(140, 22)})`);
  var spiralUid = 0;
  function spiralSvg(width) {
    var id = "spiral-" + ++spiralUid;
    var gap = 32;
    var overlap = 18;
    var bottomRoom = 8;
    var height = gap + overlap * 2 + bottomRoom;
    var mid = overlap + gap / 2;
    var rx = 9;
    var ry = 30;
    var t0 = -60 * Math.PI / 180;
    var tipY = ry * Math.sin(t0);
    var pitch = 34;
    var wire = 4.2;
    var hole = 3.4;
    var edge = 28;
    var left = rx + wire / 2;
    var right = hole + 0.4;
    var count = Math.max(1, Math.floor((width - edge * 2 - left - right) / pitch) + 1);
    var span = (count - 1) * pitch + left + right;
    var startX = edge + Math.max(0, (width - edge * 2 - span) / 2) + left;
    var holes = "";
    var shadows = "";
    var wires = "";
    var specs = "";
    for (var i = 0; i < count; i++) {
      var x = startX + i * pitch;
      var top = mid + tipY;
      var bottom = mid - tipY;
      var d = "M " + x.toFixed(2) + " " + top.toFixed(2) + " A " + rx + " " + ry + " 0 1 0 " + x.toFixed(2) + " " + bottom.toFixed(2);
      holes += '<circle cx="' + x.toFixed(2) + '" cy="' + top.toFixed(2) + '" r="3.4" fill="#060606"/>' +
        '<circle cx="' + x.toFixed(2) + '" cy="' + top.toFixed(2) + '" r="3.4" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width=".8"/>' +
        '<circle cx="' + x.toFixed(2) + '" cy="' + bottom.toFixed(2) + '" r="3.4" fill="#060606"/>' +
        '<circle cx="' + x.toFixed(2) + '" cy="' + bottom.toFixed(2) + '" r="3.4" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width=".8"/>';
      shadows += '<path d="' + d + '"/>';
      wires += '<path d="' + d + '"/>';
      specs += '<path d="' + d + '"/>';
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '" aria-hidden="true" focusable="false">' +
      '<defs>' +
      '<linearGradient id="' + id + '-steel" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#0a0a0a"/><stop offset=".2" stop-color="#333"/><stop offset=".44" stop-color="#a6a6a6"/><stop offset=".56" stop-color="#cfcfcf"/><stop offset=".74" stop-color="#5a5a5a"/><stop offset="1" stop-color="#0e0e0e"/>' +
      '</linearGradient>' +
      '<linearGradient id="' + id + '-spec" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".25" stop-color="#fff" stop-opacity=".9"/><stop offset=".5" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>' +
      '</linearGradient>' +
      '<filter id="' + id + '-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter>' +
      '</defs>' + holes +
      '<g fill="none" stroke="#000" stroke-opacity=".55" stroke-width="5.4" transform="translate(2,2.4)" filter="url(#' + id + '-blur)">' + shadows + '</g>' +
      '<g fill="none" stroke="url(#' + id + '-steel)" stroke-width="4.2">' + wires + '</g>' +
      '<g fill="none" stroke="url(#' + id + '-spec)" stroke-width="1.1" transform="translate(.7,-.9)">' + specs + '</g>' +
      '</svg>';
  }
  function renderSpirals() {
    var list = document.querySelectorAll(".spiral");
    for (var i = 0; i < list.length; i++) {
      var width = Math.round(list[i].getBoundingClientRect().width);
      if (width > 0) list[i].innerHTML = spiralSvg(width);
    }
  }
  renderSpirals();
  var spiralTimer;
  window.addEventListener("resize", function () {
    clearTimeout(spiralTimer);
    spiralTimer = setTimeout(renderSpirals, 150);
  });

  // --- reveal/toc/fab -------------------------------------------------------
  var pages = document.querySelectorAll(".page");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          e.target.classList.add("in-view");
          io.unobserve(e.target);
        }
      });
    }, {
      threshold: 0.12
    });
    pages.forEach(p => {
      io.observe(p);
    });
  } else {
    pages.forEach(p => {
      p.classList.add("in-view");
    });
  }
  var cover = document.getElementById("cover");
  if (cover) cover.classList.add("in-view");
  // Landing on the form from anywhere (the cover CTA, the contents row, a
  // class sheet) leaves the caret in the first field. preventScroll keeps the
  // browser from cutting the smooth scroll to #book short.
  var queryName = document.getElementById("query-name");
  function focusBook() {
    if (queryName) queryName.focus({ preventScroll: true });
  }
  // The cover CTA is a plain #book link, so the native jump stays; it only
  // adds the caret.
  var coverCta = document.querySelector(".cover-cta");
  if (coverCta) coverCta.addEventListener("click", focusBook);
  document.querySelectorAll(".toc-row").forEach(row => {
    row.addEventListener("click", () => {
      var id = row.getAttribute("data-target");
      var el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
        if (id === "book") focusBook();
      }
    });
  });
  var fab = document.getElementById("fab");
  var contents = document.getElementById("contents");
  if (fab) {
    fab.addEventListener("click", () => {
      var target = contents || cover;
      if (target) target.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    });
    window.addEventListener("scroll", () => {
      if (window.scrollY > 600) fab.classList.add("show");else fab.classList.remove("show");
    }, {
      passive: true
    });
  }

  // --- contact form ---------------------------------------------------------
  var form = document.getElementById("query-form");
  var note = document.getElementById("q-note");
  if (form) {
    var field = function (n) {
      var el = form.querySelector('[name="' + n + '"]');
      return el ? el.value.trim() : "";
    };
    var send = form.querySelector(".q-submit");
    var sending = false;
    // Turnstile runs in interaction-only mode: invisible unless Cloudflare
    // asks for a check, so the form looks the same as before. The token is
    // single-use, hence the reset after every attempt.
    var tsBox = document.getElementById("q-turnstile");
    var tsWidget = null;
    var renderTurnstile = function () {
      if (!tsBox || !tsBox.dataset.sitekey || !window.turnstile) return;
      tsWidget = window.turnstile.render(tsBox, {
        sitekey: tsBox.dataset.sitekey,
        appearance: "interaction-only",
        size: "flexible",
        theme: "light",
        language: cur === "es" ? "es" : "en"
      });
    };
    if (tsBox && tsBox.dataset.sitekey) {
      if (window.turnstile) renderTurnstile();
      else window.onTurnstileLoad = renderTurnstile;
    }
    var turnstileToken = function () {
      if (tsWidget === null || !window.turnstile) return "";
      return window.turnstile.getResponse(tsWidget) || "";
    };
    // The message box grows with its content, up to a scrollable cap.
    var msg = form.querySelector('textarea[name="message"]');
    var grow = () => {
      if (!msg) return;
      msg.style.height = "auto";
      msg.style.height = Math.min(msg.scrollHeight + 2, 180) + "px";
    };
    if (msg) {
      msg.addEventListener("input", grow);
      grow();
    }
    var setNote = function (key, ok) {
      note.textContent = tv(key);
      note.classList.toggle("is-ok", !!ok);
    };
    form.addEventListener("submit", e => {
      e.preventDefault();
      if (sending) return;
      var name = field("name");
      var email = field("email");
      var message = field("message");
      if (!name || !email) {
        setNote("Agrega un nombre y un correo.");
        return;
      }
      if (!/^[^\s@,;<>()"\[\]\\]+@[^\s@,;<>()"\[\]\\]+\.[^\s@,;<>()"\[\]\\]+$/.test(email)) {
        setNote("Ese correo no parece válido.");
        return;
      }
      var token = turnstileToken();
      if (tsWidget !== null && !token) {
        setNote("Confirma que no eres un robot.");
        return;
      }
      setNote("Enviando…");
      sending = true;
      if (send) send.disabled = true;
      fetch("/api/contact", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          name: name,
          email: email,
          message: message,
          company: field("company"),
          turnstileToken: token
        })
      }).then(res => {
        if (!res.ok) throw new Error("HTTP " + res.status);
        form.reset();
        grow();
        setNote("¡Gracias! Te responderé pronto.", true);
      }).catch(() => {
        setNote("No se pudo enviar. Inténtalo de nuevo.");
      }).finally(() => {
        sending = false;
        if (send) send.disabled = false;
        // Tokens are single-use: the next attempt needs a fresh one.
        if (tsWidget !== null && window.turnstile) window.turnstile.reset(tsWidget);
      });
    });
  }

  // --- copy the footer email ------------------------------------------------
  // The footer address copies instead of opening a mail client; the tip above it
  // confirms the copy and clears itself, so nothing shifts on the page.
  var copyBtn = document.querySelector("[data-copy]");
  if (copyBtn) {
    var copyTip = copyBtn.querySelector(".copy-tip");
    var copyTimer;
    var copyDone = () => {
      if (copyTip) {
        copyTip.textContent = tv("Copiado");
        copyTip.classList.add("is-on");
      }
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        if (copyTip) {
          copyTip.classList.remove("is-on");
          copyTip.textContent = "";
        }
      }, 1600);
    };
    var copyFallback = value => {
      var box = document.createElement("textarea");
      box.value = value;
      box.setAttribute("readonly", "");
      box.style.position = "fixed";
      box.style.opacity = "0";
      document.body.appendChild(box);
      box.select();
      try {
        if (document.execCommand("copy")) copyDone();
      } finally {
        document.body.removeChild(box);
      }
    };
    copyBtn.addEventListener("click", () => {
      var value = copyBtn.getAttribute("data-copy");
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(copyDone, () => copyFallback(value));
      } else {
        copyFallback(value);
      }
    });
  }

  // --- cover dropdowns ------------------------------------------------------
  // The two native selects stay as the value store: piano.js and music.js read
  // .value and listen for change. This replaces only the OS popup with a paper
  // list in the poster's type; without this script the native select remains.
  function enhanceSelect(root) {
    var select = root.querySelector("select");
    var button = root.querySelector(".cover-select-button");
    var valueEl = root.querySelector(".cover-select-value");
    var menu = root.querySelector(".cover-select-menu");
    if (!select || !button || !valueEl || !menu) return;

    var open = false;
    var probe = null;

    function syncValue() {
      var option = select.options[select.selectedIndex];
      valueEl.textContent = option ? option.textContent.trim() : "";
    }

    function measure() {
      if (!probe) {
        probe = document.createElement("span");
        probe.className = "cover-select-probe";
        document.body.appendChild(probe);
      }
      var style = window.getComputedStyle(button);
      probe.style.fontFamily = style.fontFamily;
      probe.style.fontSize = style.fontSize;
      probe.style.fontWeight = style.fontWeight;
      probe.style.fontStyle = style.fontStyle;
      probe.style.letterSpacing = style.letterSpacing;
      probe.style.textTransform = style.textTransform;
      var width = 0;
      for (var i = 0; i < select.options.length; i++) {
        probe.textContent = select.options[i].textContent.trim();
        width = Math.max(width, probe.getBoundingClientRect().width);
      }
      button.style.minWidth = Math.ceil(width) + "px";
    }

    function build() {
      menu.textContent = "";
      for (var i = 0; i < select.options.length; i++) {
        var option = select.options[i];
        var item = document.createElement("li");
        item.className = "cover-select-option";
        item.setAttribute("role", "option");
        item.setAttribute("tabindex", "-1");
        item.setAttribute("aria-selected", String(option.selected));
        item.dataset.value = option.value;
        item.textContent = option.textContent.trim();
        menu.appendChild(item);
      }
    }

    function menuItems() {
      return Array.prototype.slice.call(menu.querySelectorAll(".cover-select-option"));
    }

    function focusOption(index) {
      var items = menuItems();
      if (!items.length) return;
      items[Math.max(0, Math.min(items.length - 1, index))].focus();
    }

    function openMenu() {
      build();
      menu.hidden = false;
      open = true;
      button.setAttribute("aria-expanded", "true");
      root.removeAttribute("data-side");
      if (button.getBoundingClientRect().top < menu.offsetHeight + 12) {
        root.setAttribute("data-side", "down");
      }
      focusOption(select.selectedIndex < 0 ? 0 : select.selectedIndex);
      document.addEventListener("pointerdown", onOutside, true);
      document.addEventListener("keydown", onEscape, true);
    }

    function closeMenu(focusButton) {
      if (!open) return;
      open = false;
      menu.hidden = true;
      button.setAttribute("aria-expanded", "false");
      root.removeAttribute("data-side");
      document.removeEventListener("pointerdown", onOutside, true);
      document.removeEventListener("keydown", onEscape, true);
      if (focusButton) button.focus();
    }

    function choose(next) {
      if (select.value !== next) {
        select.value = next;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        syncValue();
      }
      closeMenu(true);
    }

    function onOutside(event) {
      if (!root.contains(event.target)) closeMenu(false);
    }

    function onEscape(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu(true);
      }
    }

    button.addEventListener("click", function () {
      if (open) closeMenu(true);
      else openMenu();
    });

    menu.addEventListener("click", function (event) {
      var item = event.target.closest(".cover-select-option");
      if (item) choose(item.dataset.value);
    });

    menu.addEventListener("keydown", function (event) {
      var items = menuItems();
      var index = items.indexOf(document.activeElement);
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        focusOption(index + (event.key === "ArrowDown" ? 1 : -1));
      } else if (event.key === "Home") {
        event.preventDefault();
        focusOption(0);
      } else if (event.key === "End") {
        event.preventDefault();
        focusOption(items.length - 1);
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (items[index]) choose(items[index].dataset.value);
      } else if (event.key === "Tab") {
        closeMenu(true);
      }
    });

    // A language switch rewrites the option text; mirror it in the closed label
    // and re-measure the fixed width. The value span is [data-i18n-skip], so
    // the i18n walker leaves it to this component.
    if ("MutationObserver" in window) {
      new MutationObserver(function () {
        syncValue();
        measure();
      }).observe(select, { childList: true, characterData: true, subtree: true });
    }

    select.addEventListener("change", syncValue);
    button.hidden = false;
    select.hidden = true;
    syncValue();
    measure();
  }

  document.querySelectorAll(".cover-select").forEach(enhanceSelect);
})();
