// Bloompip site interactions: mobile menu + 6-Worlds Explorer tabs.
// Locked subject labels: Tidal Theater = Math, Mochi's Nook = Reading, Biscuit's Meadow = Let's Talk,
// Mossle's Valley = Science, Fennel's Hollow = Puzzles, Lumi's Grove = Art & Music.
(function () {
  "use strict";

  // Mobile menu
  var menuBtn = document.querySelector(".menu-btn");
  var navLinks = document.getElementById("nav-links");
  if (menuBtn && navLinks) {
    menuBtn.addEventListener("click", function () {
      var open = navLinks.classList.toggle("open");
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && navLinks.classList.contains("open")) {
        navLinks.classList.remove("open");
        menuBtn.setAttribute("aria-expanded", "false");
        menuBtn.focus();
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
