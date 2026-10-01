/**
 * Silent Key — Private Sponsored Advertisement Component
 * Advertiser: TwinCraft (https://twincraft.netlify.app/)
 *
 * Security & Design Principles:
 * 1. Fixed, immutable destination URL default (strictly https://twincraft.netlify.app/)
 * 2. Zero dynamic code execution, zero external script injection, zero arbitrary HTML parsing
 * 3. Rotates through product creatives (01 -> 12 -> 01) every 5 seconds (configurable)
 * 4. Pauses on hover, focus, and touch; resumes seamlessly
 * 5. Preloads next creative only (prevents memory waste)
 * 6. Responsive, zero layout shift (CLS = 0) with reserved 16:9 media container
 * 7. Full accessibility (alt text, ARIA counter, keyboard focus, reduced motion)
 * 8. Config-driven architecture with dynamic Firestore sync and graceful local fallback
 */

(function () {
  'use strict';

  // Strict frozen default advertiser configuration
  const TWINCRAFT_AD_CONFIG = Object.freeze({
    advertiser: 'TwinCraft',
    targetUrl: 'https://twincraft.netlify.app/',
    sponsoredLabel: 'Sponsored',
    rotationIntervalMs: 5000,
        banner: Object.freeze({
      id: 'tc-banner-master',
      src: '/assets/advertisements/twincraft/twincraft_banner.jpg',
      alt: 'TwinCraft — Upgrade Your Tech Style: Wireless Audio, Smartwatch Combos & Curated Accessories',
      title: 'Upgrade Your Tech Style',
      category: 'Smart Deals • Real Products',
      description: 'Discover trending wireless audio, curated watches, and daily-use tech at budget-friendly prices.'
    }),
        creatives: Object.freeze([
      Object.freeze({
        id: 'tc-prod-01',
        src: '/assets/advertisements/twincraft/twincraft_product_01.jpg',
        alt: 'TwinCraft Wireless Earbuds 2nd Gen — ₹1,846 (23% OFF)',
        title: 'TwinCraft Wireless Earbuds 2nd Gen',
        category: 'True Wireless Audio',
        description: 'Lightweight true-wireless earbuds with portable charging case • 4.6★ Rated • ₹1,846'
      }),
      Object.freeze({
        id: 'tc-prod-02',
        src: '/assets/advertisements/twincraft/twincraft_product_02.jpg',
        alt: 'TwinCraft Wireless Earbuds 1st Gen — ₹805 (27% OFF)',
        title: 'TwinCraft Wireless Earbuds 1st Gen',
        category: 'Budget Audio Hero',
        description: 'Compact white wireless earbuds with matching high-capacity charging case • ₹805'
      }),
      Object.freeze({
        id: 'tc-prod-03',
        src: '/assets/advertisements/twincraft/twincraft_product_03.jpg',
        alt: 'TwinCraft Curated Watch 304 — ₹7,170 (27% OFF)',
        title: 'TwinCraft Curated Watch 304',
        category: 'Curated Minimalist Watch',
        description: 'Modern minimalist dial with tactile controls and durable comfort strap • ₹7,170'
      }),
      Object.freeze({
        id: 'tc-prod-04',
        src: '/assets/advertisements/twincraft/twincraft_product_04.jpg',
        alt: 'TwinCraft Curated Watch 323 — ₹7,556 (30% OFF)',
        title: 'TwinCraft Curated Watch 323',
        category: 'Executive Dress Watch',
        description: 'Dress-focused wristwatch with stainless steel link bracelet • ₹7,556'
      }),
      Object.freeze({
        id: 'tc-prod-05',
        src: '/assets/advertisements/twincraft/twincraft_product_05.jpg',
        alt: 'TwinCraft TWS Earbuds 181 — ₹1,300 (28% OFF)',
        title: 'TwinCraft TWS Earbuds 181',
        category: 'Everyday Audio',
        description: 'In-ear true wireless earbuds with punchy bass and pocketable compact case • ₹1,300'
      }),
      Object.freeze({
        id: 'tc-prod-06',
        src: '/assets/advertisements/twincraft/twincraft_product_06.jpg',
        alt: 'TwinCraft Curated Watch 014 — ₹7,730 (21% OFF)',
        title: 'TwinCraft Curated Watch 014',
        category: 'Luxury Classic Timepiece',
        description: 'Square gold-tone bezel luxury dress watch with genuine brown leather strap • ₹7,730'
      }),
      Object.freeze({
        id: 'tc-prod-07',
        src: '/assets/advertisements/twincraft/twincraft_product_07.jpg',
        alt: 'TwinCraft Curated Watch 081 — ₹7,908 (25% OFF)',
        title: 'TwinCraft Curated Watch 081',
        category: 'Prestige Emerald Watch',
        description: 'Gold-tone luxury watch with striking sunburst emerald green dial • ₹7,908'
      }),
      Object.freeze({
        id: 'tc-prod-08',
        src: '/assets/advertisements/twincraft/twincraft_product_08.jpg',
        alt: 'TwinCraft Curated Watch 080 — ₹7,835 (24% OFF)',
        title: 'TwinCraft Curated Watch 080',
        category: 'Tachymeter Chronograph',
        description: 'Precision multi-dial tachymeter sport chronograph with rugged case • ₹7,835'
      }),
      Object.freeze({
        id: 'tc-prod-09',
        src: '/assets/advertisements/twincraft/twincraft_product_09.jpg',
        alt: 'TwinCraft Curated Watch 082 — ₹7,981 (25% OFF)',
        title: 'TwinCraft Curated Watch 082',
        category: 'Tactical Outdoor Watch',
        description: 'Matte olive tactical outdoor timepiece engineered for active lifestyle • 4.9★ • ₹7,981'
      }),
      Object.freeze({
        id: 'tc-prod-10',
        src: '/assets/advertisements/twincraft/twincraft_product_10.jpg',
        alt: 'TwinCraft Curated Watch 083 — ₹7,053 (27% OFF)',
        title: 'TwinCraft Curated Watch 083',
        category: 'Stealth Minimalist Watch',
        description: 'Pitch-black stealth dial with obsidian bezel and low-profile design • ₹7,053'
      }),
      Object.freeze({
        id: 'tc-prod-11',
        src: '/assets/advertisements/twincraft/twincraft_product_11.jpg',
        alt: 'TwinCraft Affiliate Program — Promote Products, Earn Commission',
        title: 'TwinCraft Affiliate Program',
        category: 'Earn With Us',
        description: 'Promote verified products with custom coupon codes and direct UPI commission payouts.'
      }),
      Object.freeze({
        id: 'tc-prod-12',
        src: '/assets/advertisements/twincraft/twincraft_product_12.jpg',
        alt: 'TwinCraft Store & Fast Support — 3-7 Days Delivery & 7-Day Return',
        title: 'TwinCraft Fast Delivery & Support',
        category: 'Store Guarantee',
        description: 'Secure Shiprocket order fulfillment, 3-7 day delivery, and verified 7-day return window.'
      })
    ])
  });

  // Strict URL safety check
  const TRUSTED_TARGET = 'https://twincraft.netlify.app/';

  function sanitizeTargetUrl(url) {
    if (!url || typeof url !== 'string') return TRUSTED_TARGET;
    var lower = url.trim().toLowerCase();
    if (lower.indexOf('javascript:') === 0 || lower.indexOf('data:') === 0 || lower.indexOf('vbscript:') === 0) {
      return TRUSTED_TARGET;
    }
    if (lower.indexOf('https://') !== 0) {
      return TRUSTED_TARGET;
    }
    return url.trim();
  }

  function initAdSlot(slot) {
    if (!slot || slot.__tc_initialized) return;
    slot.__tc_initialized = true;

    const creatives = TWINCRAFT_AD_CONFIG.creatives;
    let total = creatives.length;
    let currentCreatives = Array.from(creatives);
    let currentIndex = 0;
    let rotationTimer = null;
    let isInteracting = false;
    let currentIntervalMs = TWINCRAFT_AD_CONFIG.rotationIntervalMs;
    let currentDestinationUrl = TRUSTED_TARGET;
    const preloadedImages = new Set();

    // Query scoped child elements
    const link = slot.querySelector('.twincraft-ad-link');
    const img = slot.querySelector('.twincraft-ad-image');
    const kicker = slot.querySelector('.twincraft-ad-kicker');
    const title = slot.querySelector('.twincraft-ad-title');
    const desc = slot.querySelector('.twincraft-ad-desc');
    const counter = slot.querySelector('.twincraft-ad-counter');

    // Defensive target validation
    if (link) {
      link.href = currentDestinationUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer sponsored';
    }

    // Graceful failure handling on image load error (Requirement 11 & 20)
    if (img) {
      img.addEventListener('error', function () {
        // Skip missing creative immediately without breaking rotation
        stepNext();
      });
    }

    // Preload next image safely
    function preloadCreative(index) {
      const creative = currentCreatives[index];
      if (!creative || preloadedImages.has(creative.src)) return;
      preloadedImages.add(creative.src);
      try {
        const preloader = new Image();
        preloader.src = creative.src;
      } catch (e) {
        // Non-blocking catch
      }
    }

    function preloadNext() {
      if (total <= 0) return;
      const nextIdx = (currentIndex + 1) % total;
      preloadCreative(nextIdx);
    }

    // Preload immediate next (index 1)
    preloadNext();

    function updateCreative(index) {
      if (total <= 0) return;
      const creative = currentCreatives[index];
      if (!creative) return;

      const prefersReducedMotion = window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (img) {
        if (!prefersReducedMotion) {
          img.style.opacity = '0.35';
          setTimeout(function () {
            img.src = creative.src;
            img.alt = creative.alt || creative.title || 'TwinCraft Advertisement';
            img.style.opacity = '1';
          }, 140);
        } else {
          img.src = creative.src;
          img.alt = creative.alt || creative.title || 'TwinCraft Advertisement';
          img.style.opacity = '1';
        }
      }

      if (kicker && creative.category) kicker.textContent = creative.category;
      if (title && creative.title) title.textContent = creative.title;
      if (desc && creative.description) desc.textContent = creative.description;
      if (counter) counter.textContent = (index + 1) + ' / ' + total;

      if (link) {
        link.setAttribute('aria-label', 'Sponsored advertisement by TwinCraft: ' + (creative.title || '') + ' — ' + (creative.description || ''));
      }

      preloadNext();
    }

    function stepNext() {
      if (isInteracting || total <= 0) return;
      currentIndex = (currentIndex + 1) % total;
      updateCreative(currentIndex);
    }

    function startTimer() {
      stopTimer();
      rotationTimer = setInterval(stepNext, currentIntervalMs);
    }

    function stopTimer() {
      if (rotationTimer !== null) {
        clearInterval(rotationTimer);
        rotationTimer = null;
      }
    }

    function onUserEnter() {
      isInteracting = true;
    }

    function onUserLeave() {
      isInteracting = false;
    }

    // Interaction listeners
    slot.addEventListener('mouseenter', onUserEnter);
    slot.addEventListener('mouseleave', onUserLeave);
    slot.addEventListener('focusin', onUserEnter);
    slot.addEventListener('focusout', onUserLeave);
    slot.addEventListener('touchstart', onUserEnter, { passive: true });
    slot.addEventListener('touchend', onUserLeave, { passive: true });

    // Document visibility change listener
    function onVisibilityChange() {
      if (document.hidden) {
        isInteracting = true;
      } else {
        isInteracting = false;
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange);

    startTimer();

    // Clean up lifecycle handler for test suites & unmounts
    slot.__tc_destroy = function () {
      stopTimer();
      slot.removeEventListener('mouseenter', onUserEnter);
      slot.removeEventListener('mouseleave', onUserLeave);
      slot.removeEventListener('focusin', onUserEnter);
      slot.removeEventListener('focusout', onUserLeave);
      slot.removeEventListener('touchstart', onUserEnter);
      slot.removeEventListener('touchend', onUserLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      delete slot.__tc_initialized;
      delete slot.__tc_destroy;
    };

    // Expose instance controller for testing / programmatic stepping
    slot.__tc_controller = {
      getCurrentIndex: function () { return currentIndex; },
      setIndex: function (idx) {
        if (total <= 0) return;
        currentIndex = (idx % total + total) % total;
        updateCreative(currentIndex);
      },
      stepNext: stepNext,
      isPaused: function () { return isInteracting; },
      pause: onUserEnter,
      resume: onUserLeave,
      destroy: slot.__tc_destroy,
      applyConfig: function (cfg) {
        if (!cfg) return;
        if (cfg.enabled === false) {
          slot.style.display = 'none';
          stopTimer();
          return;
        }
        slot.style.display = '';
        if (cfg.destinationUrl) {
          currentDestinationUrl = sanitizeTargetUrl(cfg.destinationUrl);
          if (link) link.href = currentDestinationUrl;
        }
        if (cfg.rotationIntervalMs && Number(cfg.rotationIntervalMs) >= 1000) {
          currentIntervalMs = Number(cfg.rotationIntervalMs);
          startTimer();
        }
        if (Array.isArray(cfg.creatives) && cfg.creatives.length > 0) {
          currentCreatives = cfg.creatives.map(function (c, i) {
            if (typeof c === 'string') {
              var fn = c.split('/').pop().replace(/\.[^.]+$/, '');
              return {
                id: 'tc-dyn-' + i,
                src: c,
                alt: 'TwinCraft — ' + fn,
                title: cfg.title || 'TwinCraft Studio',
                category: cfg.advertiser || 'Sponsored Partner',
                description: 'Minimalist Workspace & Artisan Creator Gear'
              };
            }
            return c;
          });
          total = currentCreatives.length;
          currentIndex = 0;
          updateCreative(0);
        }
      }
    };

    // Asynchronously synchronize with Firestore ad configuration if online/available
    (function syncWithFirestore() {
      if (typeof fetch !== 'function') return;
      try {
        var proto = 'https';
        var host = 'firestore.googleapis.com';
        var projectId = 'silent-key-a92a9';
        var endpoint = proto + '://' + host + '/v1/projects/' + projectId + '/databases/(default)/documents/advertisements/twincraft';
        var abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var tId = abortCtrl ? setTimeout(function () { abortCtrl.abort(); }, 3500) : null;

        fetch(endpoint, {
          method: 'GET',
          signal: abortCtrl ? abortCtrl.signal : undefined,
          cache: 'no-store'
        }).then(function (res) {
          if (tId) clearTimeout(tId);
          if (!res.ok) {
            // If 403 or 404, ad was disabled or removed
            if (res.status === 403 || res.status === 404) {
              if (slot.__tc_controller) slot.__tc_controller.applyConfig({ enabled: false });
            }
            return null;
          }
          return res.json();
        }).then(function (docData) {
          if (!docData || !docData.fields) return;
          var f = docData.fields;
          var isEnabled = f.enabled && f.enabled.booleanValue === true;
          if (!isEnabled) {
            if (slot.__tc_controller) slot.__tc_controller.applyConfig({ enabled: false });
            return;
          }
          var targetUrl = (f.destinationUrl && f.destinationUrl.stringValue) || TRUSTED_TARGET;
          var intervalMs = (f.rotationIntervalMs && Number(f.rotationIntervalMs.integerValue || f.rotationIntervalMs.doubleValue)) || 5000;
          var rawCreatives = (f.creatives && f.creatives.arrayValue && f.creatives.arrayValue.values) || [];
          var creativePaths = [];
          for (var i = 0; i < rawCreatives.length; i++) {
            var val = rawCreatives[i].stringValue;
            if (val && typeof val === 'string' && val.indexOf('/assets/advertisements/') === 0) {
              creativePaths.push(val);
            }
          }
          if (slot.__tc_controller) {
            slot.__tc_controller.applyConfig({
              enabled: true,
              destinationUrl: targetUrl,
              rotationIntervalMs: intervalMs,
              creatives: creativePaths.length > 0 ? creativePaths : undefined,
              title: f.title ? f.title.stringValue : undefined,
              advertiser: f.advertiser ? f.advertiser.stringValue : undefined
            });
          }
        }).catch(function () {
          // Graceful fallback: maintain local configuration without logging errors
        });
      } catch (e) {
        // Fallback silently
      }
    })();
  }

  function initAll() {
    const slots = document.querySelectorAll('[data-twincraft-ad]');
    for (let i = 0; i < slots.length; i++) {
      initAdSlot(slots[i]);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }

  // Global namespace for modular/testing access
  window.TwinCraftAdSystem = {
    CONFIG: TWINCRAFT_AD_CONFIG,
    init: initAll,
    initSlot: initAdSlot
  };
})();
