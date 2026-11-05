!function() {
  "use strict";
  const DEFAULT_CONFIG = Object.freeze({
    advertiser: "TwinCraft",
    targetUrl: "https://twincraft.netlify.app/",
    sponsoredLabel: "Sponsored",
    rotationIntervalMs: 45000,
    videoUrl: "/assets/advertisements/twincraft/twincraft_studio_45s.mp4?v=14.11.20",
    posterUrl: "/assets/advertisements/twincraft/twincraft_banner.jpg",
    title: "TwinCraft Studio",
    category: "Master Workspace Collection",
    description: "Minimalist Custom Keyboards & Artisan Creator Gear"
  });

  function initSlot(slot) {
    if (!slot || slot.__tc_initialized) return;
    slot.__tc_initialized = true;

    const linkEl = slot.querySelector(".twincraft-ad-link");
    const mediaContainer = slot.querySelector(".twincraft-ad-media-container");
    const kickerEl = slot.querySelector(".twincraft-ad-kicker");
    const titleEl = slot.querySelector(".twincraft-ad-title");
    const descEl = slot.querySelector(".twincraft-ad-desc");
    const counterEl = slot.querySelector(".twincraft-ad-counter");
    const advertiserEl = slot.querySelector(".twincraft-ad-advertiser");

    function renderVideo(videoSrc, posterSrc) {
      if (!mediaContainer) return;
      let vid = mediaContainer.querySelector("video.twincraft-ad-video");
      if (!vid) {
        mediaContainer.innerHTML = "";
        vid = document.createElement("video");
        vid.className = "twincraft-ad-image twincraft-ad-video";
        vid.autoplay = true;
        vid.loop = true;
        vid.muted = true;
        vid.playsInline = true;
        vid.setAttribute("playsinline", "");
        vid.setAttribute("muted", "");
        vid.setAttribute("autoplay", "");
        vid.setAttribute("loop", "");
        vid.style.width = "100%";
        vid.style.height = "100%";
        vid.style.objectFit = "cover";
        vid.style.display = "block";
        mediaContainer.appendChild(vid);
      }
      if (vid.getAttribute("src") !== videoSrc) {
        vid.src = videoSrc;
      }
      if (posterSrc) {
        vid.poster = posterSrc;
      }
      vid.play().catch(function() {});
    }

    function applyConfig(cfg) {
      if (!cfg) return;
      if (cfg.enabled === false) {
        slot.style.display = "none";
        return;
      }
      slot.style.display = "";
      const dest = (cfg.destinationUrl && cfg.destinationUrl.indexOf("https://") === 0)
        ? cfg.destinationUrl.trim()
        : DEFAULT_CONFIG.targetUrl;
      if (linkEl) {
        linkEl.href = dest;
        linkEl.target = "_blank";
        linkEl.rel = "noopener noreferrer sponsored";
      }
      if (kickerEl) kickerEl.textContent = cfg.category || cfg.advertiser || DEFAULT_CONFIG.category;
      if (titleEl) titleEl.textContent = cfg.title || DEFAULT_CONFIG.title;
      if (descEl) descEl.textContent = cfg.description || DEFAULT_CONFIG.description;
      if (advertiserEl && cfg.advertiser) advertiserEl.textContent = cfg.advertiser + " • Partner Feature";
      if (counterEl) counterEl.textContent = "45s Video";

      renderVideo(
        cfg.videoUrl || DEFAULT_CONFIG.videoUrl,
        cfg.posterUrl || DEFAULT_CONFIG.posterUrl
      );
    }

    // Immediately render default 45-second TwinCraft video
    applyConfig({
      enabled: true,
      advertiser: DEFAULT_CONFIG.advertiser,
      title: DEFAULT_CONFIG.title,
      category: DEFAULT_CONFIG.category,
      description: DEFAULT_CONFIG.description,
      destinationUrl: DEFAULT_CONFIG.targetUrl,
      videoUrl: DEFAULT_CONFIG.videoUrl,
      posterUrl: DEFAULT_CONFIG.posterUrl
    });

    slot.__tc_controller = { applyConfig: applyConfig };

    // Sync live config from Firestore if available
    if (typeof fetch === "function") {
      try {
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        const timer = ctrl ? setTimeout(function() { ctrl.abort(); }, 4000) : null;
        fetch("https://firestore.googleapis.com/v1/projects/silent-key-a92a9/databases/(default)/documents/advertisements/twincraft", {
          method: "GET",
          signal: ctrl ? ctrl.signal : undefined,
          cache: "no-store"
        }).then(function(res) {
          if (timer) clearTimeout(timer);
          return res.ok ? res.json() : null;
        }).then(function(doc) {
          if (doc && doc.fields) {
            const f = doc.fields;
            if (f.enabled && f.enabled.booleanValue === false) {
              applyConfig({ enabled: false });
            } else {
              applyConfig({
                enabled: true,
                advertiser: f.advertiser ? f.advertiser.stringValue : DEFAULT_CONFIG.advertiser,
                title: f.title ? f.title.stringValue : DEFAULT_CONFIG.title,
                description: f.description ? f.description.stringValue : DEFAULT_CONFIG.description,
                destinationUrl: f.destinationUrl ? f.destinationUrl.stringValue : DEFAULT_CONFIG.targetUrl,
                videoUrl: (f.videoUrl && f.videoUrl.stringValue && f.videoUrl.stringValue.indexOf("twincraft_video.mp4") === -1) ? f.videoUrl.stringValue : DEFAULT_CONFIG.videoUrl,
                posterUrl: f.posterUrl ? f.posterUrl.stringValue : DEFAULT_CONFIG.posterUrl
              });
            }
          }
        }).catch(function() {});
      } catch (e) {}
    }
  }

  function initAll() {
    const slots = document.querySelectorAll("[data-twincraft-ad]");
    for (let i = 0; i < slots.length; i++) initSlot(slots[i]);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
  window.TwinCraftAdSystem = { CONFIG: DEFAULT_CONFIG, init: initAll, initSlot: initSlot };
}();
