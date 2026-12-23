// Bloompip site interactions: mobile menu + 6-Worlds Explorer tabs.
// Locked subject labels: Tidal Theater = Numbers & Shapes, Mochi's Nook = Books & Baking, Muffin's Meadow = Emotions & Choices,
// Mossle's Valley = Nature & Science, Fennel's Hollow = Gears & Puzzles, Lumi's Grove = Art & Music.
(function () {
  "use strict";

  // Mobile menu
  var menuBtn = document.querySelector(".menu-btn");
  var navLinks = document.getElementById("nav-links");
  if (menuBtn && navLinks) {
    menuBtn.addEventListener("click", function () {
      var open = navLinks.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) { var first = navLinks.querySelector("a"); if (first) first.focus(); }
    });
    // Close the menu when focus or a tap moves outside it
    function closeMenu(refocus) {
      if (!navLinks.classList.contains("open")) return;
      navLinks.classList.remove("open");
      menuBtn.setAttribute("aria-expanded", "false");
      if (refocus) menuBtn.focus();
    }
    document.addEventListener("focusin", function (e) {
      if (!navLinks.contains(e.target) && e.target !== menuBtn) closeMenu(false);
    });
    document.addEventListener("click", function (e) {
      if (!navLinks.contains(e.target) && !menuBtn.contains(e.target)) closeMenu(false);
    });
    navLinks.addEventListener("click", function (e) {
      if (e.target.closest("a")) closeMenu(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && navLinks.classList.contains("open")) {
        navLinks.classList.remove("open");
        menuBtn.setAttribute("aria-expanded", "false");
        menuBtn.focus();
      }
    });
  }

  // Early Access waitlist form (static site -> FormSubmit AJAX). Never blocks: on any
  // failure it shows a gentle message with a direct-email fallback.
  var wf = document.getElementById("waitlist-form");
  if (wf) {
    var wInput = document.getElementById("waitlist-email");
    var wStatus = document.getElementById("waitlist-status");
    var wBtn = wf.querySelector(".waitlist-submit");
    var MAILTO = "mailto:satish@bloompip.com?subject=Bloompip%20early%20access";
    var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    function setStatus(msg, kind, withFallback) {
      wStatus.className = "waitlist-status" + (kind ? " is-" + kind : "");
      wStatus.textContent = msg;
      if (withFallback) {
        wStatus.appendChild(document.createTextNode(" "));
        var a = document.createElement("a");
        a.href = MAILTO;
        a.textContent = "Email us directly at satish@bloompip.com";
        wStatus.appendChild(a);
        wStatus.appendChild(document.createTextNode("."));
      }
    }

    wf.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = (wInput.value || "").trim();
      if (!email || !EMAIL_RE.test(email)) {
        wInput.setAttribute("aria-invalid", "true");
        setStatus("Please enter a valid email address, like parent@example.com.", "error", false);
        wInput.focus();
        return;
      }
      wInput.removeAttribute("aria-invalid");
      var consent = document.getElementById("adult-consent");
      if (consent && !consent.checked) {
        consent.setAttribute("aria-invalid", "true");
        setStatus("Please confirm you are an adult (18+) before joining the waitlist.", "error", false);
        consent.focus();
        return;
      }
      if (consent) consent.removeAttribute("aria-invalid");
      var honey = wf.querySelector('[name="_honey"]');
      if (honey && honey.value) { // bot: pretend success, send nothing
        setStatus("Thanks! You’re on the Bloompip waitlist.", "ok", false);
        return;
      }
      if (typeof fetch !== "function" || navigator.onLine === false) {
        setStatus("We couldn’t reach the waitlist right now.", "error", true);
        return;
      }
      wBtn.disabled = true;
      setStatus("Joining…", "", false);
      var data = new FormData(wf);
      data.set("email", email);
      var ctrl = typeof AbortController === "function" ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 12000) : null;
      fetch(wf.action, {
        method: "POST",
        headers: { "Accept": "application/json" },
        body: data,
        signal: ctrl ? ctrl.signal : undefined
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          var ok = res.ok && (body.success === true || body.success === "true");
          if (ok) {
            setStatus("Thank you! You’re on the Bloompip waitlist. We’ll be in touch about early access.", "ok", false);
            wf.reset();
          } else {
            setStatus("We couldn’t add you to the waitlist just yet.", "error", true);
          }
        });
      }).catch(function () {
        setStatus("We couldn’t reach the waitlist right now.", "error", true);
      }).then(function () {
        if (timer) clearTimeout(timer);
        wBtn.disabled = false;
      });
    });
    var consentBox = document.getElementById("adult-consent");
    if (consentBox) consentBox.addEventListener("change", function () {
      if (consentBox.checked) { consentBox.removeAttribute("aria-invalid"); setStatus("", "", false); }
    });
    wInput.addEventListener("input", function () {
      if (wInput.getAttribute("aria-invalid") === "true" && EMAIL_RE.test((wInput.value || "").trim())) {
        wInput.removeAttribute("aria-invalid");
        setStatus("", "", false);
      }
    });
  }

  // Worlds explorer
  var tablist = document.querySelector('[role="tablist"][data-worlds]');
  if (!tablist) return;
  var tabs = Array.prototype.slice.call(tablist.querySelectorAll('[role="tab"]'));
  var panel = document.getElementById(tabs[0].getAttribute("aria-controls"));
  var img = panel.querySelector("[data-world-img]");
  var title = panel.querySelector("[data-world-title]");
  var host = panel.querySelector("[data-world-host]");
  var focus = panel.querySelector("[data-world-focus]");
  var desc = panel.querySelector("[data-world-desc]");
  var chips = panel.querySelector("[data-world-chips]");
  var count = panel.querySelector("[data-world-count]");

  function activate(tab, setFocus) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
    });
    var d = tab.dataset;
    img.src = d.img;
    var source = img.parentElement && img.parentElement.querySelector("source");
    if (source) {
      if (d.srcset) { source.srcset = d.srcset; } else { source.removeAttribute("srcset"); }
    } else if (d.srcset) {
      img.srcset = d.srcset;
    }
    img.alt = d.alt;
    title.textContent = d.title;
    host.textContent = "Host: " + d.host;
    focus.textContent = d.focus;
    // Locked subject labels + mobile stage summary (host + subject beside the stage image)
    var sumHost = panel.querySelector("[data-world-sum-host]");
    var sumFocus = panel.querySelector("[data-world-sum-focus]");
    if (sumHost) sumHost.textContent = "Host: " + d.host;
    if (sumFocus) sumFocus.textContent = d.focus;
    desc.textContent = d.desc;
    chips.innerHTML = "";
    (d.chips || "").split("|").forEach(function (c) {
      if (!c) return;
      var li = document.createElement("li");
      li.textContent = c;
      chips.appendChild(li);
    });
    count.textContent = "World " + (tabs.indexOf(tab) + 1) + " of " + tabs.length;
    var wlink = panel.querySelector("[data-world-link]");
    if (wlink && d.page) { wlink.href = d.page; wlink.textContent = "Step inside " + d.title; }
    panel.setAttribute("aria-labelledby", tab.id);
    if (setFocus) tab.focus();
  }

  tabs.forEach(function (tab, i) {
    tab.addEventListener("click", function () { activate(tab, false); });
    tab.addEventListener("keydown", function (e) {
      var n = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") n = (i + 1) % tabs.length;
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") n = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") n = 0;
      else if (e.key === "End") n = tabs.length - 1;
      if (n !== null) { e.preventDefault(); activate(tabs[n], true); }
    });
  });
})();

// Skill pills: inline tap/click micro-previews (polish v2, Dec 23, 2026).
(function () {
  "use strict";
  var EXAMPLES = {
    "Counting & comparing": "Octopip sets out 4 shiny shells and 6 smooth pebbles. Tap the pile that has more!",
    "Early addition": "2 little crabs scuttle in, then 3 more join the tide pool. How many crabs are there now?",
    "Equal groups & sharing": "Share 6 sea stars onto 2 plates so each plate gets the same number.",
    "Letter sounds": "Mochi opens a tiny book and hums ‘mmm’. Which picture starts with that sound: moon, sun, or leaf?",
    "Sight words": "Spot the word ‘the’ hiding on the bookmarks around Mochi’s cozy nook.",
    "Story comprehension": "After the story, Mochi asks: who helped the little bird find its nest?",
    "Picture-card choices": "Muffin holds up picture cards for apple, ball, and bubbles. Tap the one you want!",
    "Feelings & needs": "Muffin’s tummy rumbles. Tap the picture card that shows ‘hungry’ or ‘thirsty’.",
    "Picture choices, no speech needed": "Tap a picture to say hello, ask for a break, or pick a game. No speaking needed.",
    "Observing & sorting": "Mossle gathers leaves, stones, and seed pods. Drag each one into the matching basket.",
    "Plants & animals": "A tiny sprout pops up in Mossle’s greenhouse. What does it need to grow: sun, water, or both?",
    "Cause and effect": "Push the little rain cloud over Mossle’s garden and watch the flowers perk up.",
    "Patterns & sequences": "Fennel’s gears go red, blue, red, blue… which color comes next?",
    "Sorting & matching": "Match each of Fennel’s tools to the shadow that has the same shape.",
    "Step-by-step puzzles": "Help Fennel open the workshop door: turn the gear, then slide the latch, then lift the handle.",
    "Rhythm & beat": "Lumi claps clap-clap-pause. Tap along and copy the beat on the glowing drum!",
    "Melody & sound": "Lumi plays three xylophone keys going up, up, up. Which key comes next?",
    "Colors & making": "Mix sunny yellow and sky blue on Lumi’s palette. What color do you make?"
  };
  var lists = Array.prototype.slice.call(document.querySelectorAll("ul.chips"));
  if (!lists.length) return;
  var uid = 0;
  function norm(t) { return (t || "").replace(/\s+/g, " ").trim(); }

  function setup(list) {
    var preview = list.parentElement.querySelector(":scope > .chip-preview");
    if (!preview) {
      preview = document.createElement("div");
      preview.className = "chip-preview";
      preview.hidden = true;
      preview.setAttribute("aria-live", "polite");
      list.parentElement.insertBefore(preview, list.nextSibling);
    }
    if (!preview.id) preview.id = "chip-preview-" + (++uid);
    list._preview = preview;
    Array.prototype.forEach.call(list.querySelectorAll("li"), function (li) {
      if (li.querySelector(".chip-btn")) return;
      var label = norm(li.textContent);
      if (!EXAMPLES[label]) return;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip-btn";
      btn.textContent = label;
      btn.setAttribute("aria-expanded", "false");
      btn.setAttribute("aria-controls", preview.id);
      li.textContent = "";
      li.appendChild(btn);
    });
  }

  function close(list) {
    var preview = list._preview;
    Array.prototype.forEach.call(list.querySelectorAll(".chip-btn"), function (b) { b.setAttribute("aria-expanded", "false"); });
    preview.hidden = true;
    preview.textContent = "";
  }

  lists.forEach(setup);

  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest(".chip-btn");
    if (!btn) return;
    var list = btn.closest("ul.chips");
    if (!list || !list._preview) return;
    var wasOpen = btn.getAttribute("aria-expanded") === "true";
    close(list);
    if (wasOpen) return;
    var label = norm(btn.textContent);
    btn.setAttribute("aria-expanded", "true");
    var strong = document.createElement("strong");
    strong.textContent = label + ": ";
    list._preview.appendChild(strong);
    list._preview.appendChild(document.createTextNode(EXAMPLES[label]));
    list._preview.hidden = false;
  });

  // When the Home world tabs swap the pills, rebuild buttons and reset the preview.
  var homeChips = document.querySelector("[data-world-chips]");
  if (homeChips && typeof MutationObserver === "function") {
    new MutationObserver(function () {
      setup(homeChips);
      close(homeChips);
    }).observe(homeChips, { childList: true });
  }

  // Homepage Calm Mode preview + AAC buttons
  var calmBtn = document.getElementById("b95-calm-toggle");
  if (calmBtn) {
    var calmCard = document.getElementById("b95-calm-card");
    var calmStatus = document.getElementById("b95-calm-status");
    calmBtn.addEventListener("click", function () {
      var calm = calmBtn.getAttribute("aria-pressed") !== "true";
      calmBtn.setAttribute("aria-pressed", String(calm));
      calmBtn.textContent = calm ? "Switch to Standard Play" : "Switch to Calm Mode";
      if (calmCard) calmCard.setAttribute("data-mode", calm ? "calm" : "standard");
      var mode = document.getElementById("b95-calm-card-mode");
      var line = document.getElementById("b95-calm-card-line");
      if (mode) mode.textContent = calm ? "Calm Mode — Take your time." : "Standard Play";
      if (line) line.textContent = calm ? "Softer colors, still motion, and quiet, gentle sounds." : "Bright colors, gentle motion, and cheerful clay sounds.";
      if (calmStatus) calmStatus.textContent = calm ? "Calm Mode — Take your time." : "Standard Play";
    });
  }
  var aacBtns = document.querySelectorAll(".b95-aac-btn[data-aac]");
  var aacOut = document.getElementById("b95-aac-feedback");
  var aacLines = { Stop: "Stop — everything pauses gently.", Break: "Break — time for a little rest.", Calm: "Calm — slow breaths, soft and quiet.", Help: "Help — a grown-up can help." };
  Array.prototype.forEach.call(aacBtns, function (b) {
    b.addEventListener("click", function () {
      Array.prototype.forEach.call(aacBtns, function (o) { o.setAttribute("aria-pressed", String(o === b)); });
      if (aacOut) aacOut.textContent = aacLines[b.getAttribute("data-aac")] || ("Selected: " + b.getAttribute("data-aac"));
    });
  });
})();
