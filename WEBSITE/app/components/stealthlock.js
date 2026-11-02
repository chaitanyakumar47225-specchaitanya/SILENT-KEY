/**
 * Silent Key — Stealth Lock, Panic Esc-Esc & Decoy Screen (v14.9.788)
 * Includes exclusive 23-degree angled background logo + version watermark ("SILENT KEY • v14.9.788")
 * with zero blur and crystal-clear foreground text.
 */
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useCallback, useRef } from "react";

const STORAGE_PIN_KEY = "silentKeyStealthPin_v10";
const STORAGE_BLUR_KEY = "silentKeyBlurOnHide_v10";
const STORAGE_IDLE_KEY = "silentKeyIdleMinutes_v10";
const STORAGE_DECOY_KEY = "silentKeyDecoyMode_v10";
const STORAGE_LOCKED_STATE = "silentKeyIsLocked_v10";

export function getStealthPin() {
  try {
    return localStorage.getItem(STORAGE_PIN_KEY) || "";
  } catch {
    return "";
  }
}

export function setStealthPin(pin) {
  try {
    const clean = String(pin || "").replace(/[^0-9]/g, "").slice(0, 6);
    if (clean) localStorage.setItem(STORAGE_PIN_KEY, clean);
    else localStorage.removeItem(STORAGE_PIN_KEY);
    window.dispatchEvent(new CustomEvent("silentkey:stealth-updated"));
  } catch {}
}

export function getBlurOnHide() {
  try {
    return localStorage.getItem(STORAGE_BLUR_KEY) !== "false";
  } catch {
    return true;
  }
}

export function setBlurOnHide(enabled) {
  try {
    localStorage.setItem(STORAGE_BLUR_KEY, enabled ? "true" : "false");
    window.dispatchEvent(new CustomEvent("silentkey:stealth-updated"));
  } catch {}
}

export function getStealthSettings() {
  try {
    return {
      pin: getStealthPin(),
      blurOnHide: getBlurOnHide(),
      idleMinutes: Number(localStorage.getItem(STORAGE_IDLE_KEY) || "0"),
      decoyMode: localStorage.getItem(STORAGE_DECOY_KEY) || "lock",
    };
  } catch {
    return { pin: "", blurOnHide: true, idleMinutes: 0, decoyMode: "lock" };
  }
}

export function saveStealthSettings({ pin, blurOnHide, idleMinutes, decoyMode }) {
  try {
    if (pin !== undefined) setStealthPin(pin);
    if (blurOnHide !== undefined) setBlurOnHide(blurOnHide);
    if (idleMinutes !== undefined) {
      localStorage.setItem(STORAGE_IDLE_KEY, String(Number(idleMinutes) || 0));
    }
    if (decoyMode !== undefined) {
      localStorage.setItem(STORAGE_DECOY_KEY, decoyMode);
    }
    window.dispatchEvent(new CustomEvent("silentkey:stealth-updated"));
  } catch {}
}

export function triggerImmediateLock(forceDecoy = false) {
  try {
    sessionStorage.setItem(STORAGE_LOCKED_STATE, forceDecoy ? "decoy" : "locked");
    window.dispatchEvent(new CustomEvent("silentkey:lock-now", { detail: { decoy: forceDecoy } }));
  } catch {}
}

/**
 * Reusable 23-degree angled Silent Key Logo + Version Watermark Background Layer (No Blur)
 */
export function AngledBrandWatermark({ opacity = 0.085 }) {
  const rows = Array.from({ length: 14 });
  return _jsx("div", {
    className: "stealth-bg-watermark-23",
    "aria-hidden": "true",
    style: { opacity },
    children: rows.map((_, i) =>
      _jsxs("div", {
        key: i,
        className: "stealth-bg-watermark-row",
        children: [
          _jsx("img", { src: "/assets/brand/silent-key-mark-160.png", alt: "", className: "sk-watermark-inline-logo" }),
          _jsx("span", { children: "SILENT KEY • v14.9.788" }),
          _jsx("img", { src: "/assets/brand/silent-key-mark-160.png", alt: "", className: "sk-watermark-inline-logo" }),
          _jsx("span", { children: "SILENT KEY • v14.9.788" }),
          _jsx("img", { src: "/assets/brand/silent-key-mark-160.png", alt: "", className: "sk-watermark-inline-logo" }),
          _jsx("span", { children: "SILENT KEY • v14.9.788" }),
          _jsx("img", { src: "/assets/brand/silent-key-mark-160.png", alt: "", className: "sk-watermark-inline-logo" }),
          _jsx("span", { children: "SILENT KEY • v14.9.788" })
        ]
      })
    )
  });
}

export default function StealthLock() {
  const [settings, setSettings] = useState(getStealthSettings);
  const [lockMode, setLockMode] = useState(() => {
    try {
      return sessionStorage.getItem(STORAGE_LOCKED_STATE) || null;
    } catch {
      return null;
    }
  });
  const [tabHiddenShield, setTabHiddenShield] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [decoyNotes, setDecoyNotes] = useState(
    "Meeting Notes — Q4 Sprint Planning\n\n• Finalize API schema documentation by Thursday\n• Review server latency metrics for region us-east\n• Update onboarding checklist for new engineering hires\n\n(Tip: Type your PIN or 'unlock' anywhere on a new line to return)"
  );

  const lastEscRef = useRef(0);
  const idleTimerRef = useRef(null);

  const lockNow = useCallback((asDecoy = false) => {
    const current = getStealthSettings();
    const targetMode = asDecoy || current.decoyMode === "notes" ? "decoy" : "locked";
    try {
      sessionStorage.setItem(STORAGE_LOCKED_STATE, targetMode);
    } catch {}
    setLockMode(targetMode);
    setPinInput("");
    setPinError("");
  }, []);

  const unlockNow = useCallback(() => {
    try {
      sessionStorage.removeItem(STORAGE_LOCKED_STATE);
    } catch {}
    setLockMode(null);
    setTabHiddenShield(false);
    setPinInput("");
    setPinError("");
  }, []);

  useEffect(() => {
    const onUpdate = () => setSettings(getStealthSettings());
    const onLockEvent = (e) => lockNow(Boolean(e?.detail?.decoy));
    window.addEventListener("silentkey:stealth-updated", onUpdate);
    window.addEventListener("silentkey:lock-now", onLockEvent);
    return () => {
      window.removeEventListener("silentkey:stealth-updated", onUpdate);
      window.removeEventListener("silentkey:lock-now", onLockEvent);
    };
  }, [lockNow]);

  // Auto-Shield on Tab Switch if enabled
  useEffect(() => {
    const onVisChange = () => {
      if (document.hidden && getBlurOnHide()) {
        if (getStealthPin()) {
          lockNow(false);
        } else {
          setTabHiddenShield(true);
        }
      } else if (!document.hidden) {
        setTabHiddenShield(false);
      }
    };
    document.addEventListener("visibilitychange", onVisChange);
    return () => document.removeEventListener("visibilitychange", onVisChange);
  }, [lockNow]);

  // Double-Esc Panic Key Listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        const now = Date.now();
        if (now - lastEscRef.current < 480) {
          e.preventDefault();
          lockNow(true);
          lastEscRef.current = 0;
        } else {
          lastEscRef.current = now;
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lockNow]);

  // Idle Auto-Lock Timer
  useEffect(() => {
    if (!settings.idleMinutes || settings.idleMinutes <= 0 || lockMode) {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      return;
    }
    const ms = settings.idleMinutes * 60 * 1000;
    const resetTimer = () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        lockNow(false);
      }, ms);
    };
    resetTimer();
    const events = ["mousemove", "keydown", "mousedown", "touchstart"];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [settings.idleMinutes, lockMode, lockNow]);

  if (!lockMode && !tabHiddenShield) return null;

  const expectedPin = settings.pin || "";

  const handleUnlockSubmit = (e) => {
    e?.preventDefault?.();
    if (!expectedPin || pinInput.trim() === expectedPin) {
      unlockNow();
    } else {
      setPinError("Incorrect PIN code.");
      setPinInput("");
    }
  };

  if (lockMode === "decoy") {
    return _jsxs("div", {
      className: "stealth-decoy-overlay",
      children: [
        _jsx(AngledBrandWatermark, { opacity: 0.12 }),
        _jsxs("div", {
          className: "stealth-decoy-header",
          style: { position: "relative", zIndex: 2 },
          children: [
            _jsx("strong", { children: "📝 QuickScratch — Workspace Notes (SILENT KEY • v14.9.788)" }),
            _jsx("button", {
              type: "button",
              className: "ghost sm",
              onClick: () => {
                if (!expectedPin) unlockNow();
                else setLockMode("locked");
              },
              children: expectedPin ? "🔒 Unlock Session" : "↩ Return"
            })
          ]
        }),
        _jsx("textarea", {
          className: "stealth-decoy-textarea",
          style: { position: "relative", zIndex: 2, background: "transparent" },
          value: decoyNotes,
          onChange: (e) => {
            const val = e.target.value;
            setDecoyNotes(val);
            const checkToken = expectedPin || "unlock";
            if (val.endsWith(`\n${checkToken}`) || val.endsWith(` ${checkToken}`)) {
              unlockNow();
            }
          }
        })
      ]
    });
  }

  return _jsxs("div", {
    className: "stealth-lock-overlay",
    children: [
      _jsx(AngledBrandWatermark, { opacity: 0.14 }),
      _jsxs("form", {
        className: "stealth-lock-card",
        style: { position: "relative", zIndex: 2 },
        onSubmit: handleUnlockSubmit,
        children: [
          _jsx("div", {
            style: { display: "flex", justifyContent: "center", marginBottom: "10px" },
            children: _jsx("img", {
              src: "/assets/brand/silent-key-mark-160.png",
              alt: "Silent Key",
              width: "56",
              height: "56",
              style: { transform: "rotate(-23deg)", filter: "none" }
            })
          }),
          _jsx("h3", {
            style: { margin: "0 0 6px", fontSize: "19px", fontWeight: 800, color: "#ffffff" },
            children: "Silent Key Locked • v14.9.788"
          }),
          _jsx("p", {
            style: { margin: "0 0 18px", fontSize: "13px", color: "#e2e8f0" },
            children: expectedPin
              ? "Enter your Stealth PIN to resume your encrypted session."
              : "Session is hidden for privacy. Click below to resume."
          }),
          expectedPin && _jsx("input", {
            type: "password",
            inputMode: "numeric",
            maxLength: 8,
            autoFocus: true,
            value: pinInput,
            onChange: (e) => { setPinInput(e.target.value); setPinError(""); },
            placeholder: "••••",
            style: {
              textAlign: "center",
              fontSize: "22px",
              letterSpacing: "0.35em",
              marginBottom: "12px",
              fontWeight: 700,
              color: "#ffffff",
              background: "#111615"
            }
          }),
          pinError && _jsx("div", {
            style: { color: "var(--danger)", fontSize: "12.5px", marginBottom: "10px", fontWeight: 600 },
            children: pinError
          }),
          _jsxs("div", {
            style: { display: "flex", gap: "10px", width: "100%" },
            children: [
              _jsx("button", {
                type: "button",
                className: "ghost",
                style: { flex: 1 },
                onClick: () => setLockMode("decoy"),
                children: "📝 Decoy Notes"
              }),
              _jsx("button", {
                type: "submit",
                style: { flex: 1 },
                children: "🔓 Unlock"
              })
            ]
          })
        ]
      })
    ]
  });
}
