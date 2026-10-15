(function() {
  "use strict";
  const VIDEO_SRC = "/assets/advertisements/twincraft/twincraft_video.mp4";
  const DEFAULT_URL = "https://twincraft.netlify.app/";

  function isRunningInMobileApk() {
    if (typeof window === "undefined") return false;
    if (window.isSilentKeyNative === true || window.isNativeApp === true || window.isApk === true) return true;
    if (window.SilentKeyNative && typeof window.SilentKeyNative.isNativeApp === "function") {
      try { if (window.SilentKeyNative.isNativeApp()) return true; } catch (e) {}
    }
    const docEl = typeof document !== "undefined" ? document.documentElement : null;
    if (docEl && (docEl.classList.contains("is-native-apk") || docEl.getAttribute("data-app-platform") === "android-apk")) {
      return true;
    }
    const ua = (typeof navigator !== "undefined" && navigator.userAgent) ? navigator.userAgent : "";
    return ua.indexOf("SilentKeyAPK") !== -1 || ua.indexOf("SilentKeyApp") !== -1;
  }

  function isTargetAllowed(targetRaw) {
    const norm = String(targetRaw || "both").toLowerCase().trim();
    if (!norm || norm === "both" || norm.indexOf("both") !== -1) return true;
    const inApk = isRunningInMobileApk();
    if (norm === "mobile" || norm === "apk" || norm.indexOf("mobile apk") !== -1 || norm.indexOf("mobile application") !== -1 || norm.indexOf("android apk") !== -1) {
      return inApk === true;
    }
    if (norm === "website" || norm === "web" || norm.indexOf("only website") !== -1 || norm.indexOf("website only") !== -1) {
      return inApk === false;
    }
    return true;
  }

  function initSlot(slot) {
    if (!slot) return;
    // Start hidden until Firestore confirms both enabled and platform target match
    slot.style.display = "none";

    const mediaContainer = slot.querySelector(".twincraft-ad-media-container");
    if (mediaContainer) {
      mediaContainer.innerHTML = '<video class="twincraft-ad-video" src="' + VIDEO_SRC + '" autoplay muted loop playsinline style="width:100%;height:100%;object-fit:cover;display:block;"></video>';
    }
    const counterEl = slot.querySelector(".twincraft-ad-counter");
    if (counterEl) {
      counterEl.textContent = "VIDEO AD";
    }

    fetch("https://firestore.googleapis.com/v1/projects/silent-key-a92a9/databases/(default)/documents/advertisements/twincraft", {
      method: "GET",
      cache: "no-store"
    })
      .then(function(res) { return res.ok ? res.json() : null; })
      .then(function(doc) {
        if (!doc || !doc.fields) {
          slot.style.display = "none";
          return;
        }
        const f = doc.fields;
        const enabled = !!(f.enabled && f.enabled.booleanValue === true);
        let firstCreative = "";
        if (f.creatives && f.creatives.arrayValue && Array.isArray(f.creatives.arrayValue.values) && f.creatives.arrayValue.values[0]) {
          firstCreative = f.creatives.arrayValue.values[0].stringValue || "";
        }
        let targetPlatform = (f.targetPlatform && f.targetPlatform.stringValue) ||
                             (f.placement && f.placement.stringValue) ||
                             "both";
        if (firstCreative.indexOf("target=mobile") !== -1) targetPlatform = "mobile";
        else if (firstCreative.indexOf("target=website") !== -1) targetPlatform = "website";
        if (!enabled || !isTargetAllowed(targetPlatform)) {
          slot.style.display = "none";
          return;
        }
        const dest = (f.destinationUrl && f.destinationUrl.stringValue) || DEFAULT_URL;
        const title = (f.title && f.title.stringValue) || "TwinCraft Studio";
        const linkEl = slot.querySelector(".twincraft-ad-link");
        const titleEl = slot.querySelector(".twincraft-ad-title");
        if (linkEl && dest.indexOf("https://") === 0) linkEl.href = dest;
        if (titleEl) titleEl.textContent = title;
        slot.style.display = "";
      })
      .catch(function() {
        slot.style.display = "none";
      });
  }

  function initAll() {
    const slots = document.querySelectorAll("[data-twincraft-ad]");
    for (let i = 0; i < slots.length; i++) {
      initSlot(slots[i]);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
