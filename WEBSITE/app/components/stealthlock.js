import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useCallback } from "react";

const PIN_STORAGE_KEY = "silentKeyPin_v10";
const BLUR_ON_HIDE_KEY = "silentKeyBlurOnHide_v10";
const LOCKED_SESSION_KEY = "silentKeyLockedSession_v10";

export function getStealthPin() {
    try {
        return localStorage.getItem(PIN_STORAGE_KEY) || "";
    } catch {
        return "";
    }
}

export function setStealthPin(pin) {
    try {
        if (!pin) {
            localStorage.removeItem(PIN_STORAGE_KEY);
            sessionStorage.removeItem(LOCKED_SESSION_KEY);
        } else {
            localStorage.setItem(PIN_STORAGE_KEY, String(pin).trim());
        }
        window.dispatchEvent(new CustomEvent("silentkey:stealth-updated"));
    } catch {}
}

export function getBlurOnHide() {
    try {
        return localStorage.getItem(BLUR_ON_HIDE_KEY) === "true";
    } catch {
        return false;
    }
}

export function setBlurOnHide(enabled) {
    try {
        localStorage.setItem(BLUR_ON_HIDE_KEY, enabled ? "true" : "false");
        window.dispatchEvent(new CustomEvent("silentkey:stealth-updated"));
    } catch {}
}

export function triggerImmediateLock(decoy = false) {
    try {
        sessionStorage.setItem(LOCKED_SESSION_KEY, "true");
        window.dispatchEvent(new CustomEvent("silentkey:lock-now", { detail: { decoy } }));
    } catch {}
}


function Watermark23Bg() {
    const rows = Array.from({ length: 18 });
    return _jsx("div", {
        className: "stealth-bg-watermark-23",
        "aria-hidden": "true",
        children: rows.map((_, i) => (
            _jsx("div", {
                className: "stealth-bg-watermark-row",
                children: "SILENT KEY • v11.2.3   •   SILENT KEY • v11.2.3   •   SILENT KEY • v11.2.3   •   SILENT KEY • v11.2.3"
            }, i)
        ))
    });
}

export default function StealthLock() {
    const [pin, setPinState] = useState(getStealthPin());
    const [blurOnHide, setBlurState] = useState(getBlurOnHide());
    const [isLocked, setIsLocked] = useState(() => {
        try {
            const savedPin = getStealthPin();
            if (!savedPin) return false;
            return sessionStorage.getItem(LOCKED_SESSION_KEY) === "true";
        } catch {
            return false;
        }
    });
    const [tabBlurred, setTabBlurred] = useState(false);
    const [decoyMode, setDecoyMode] = useState(false);
    const [enteredPin, setEnteredPin] = useState("");
    const [error, setError] = useState("");
    const [scratchNotes, setScratchNotes] = useState(() => {
        try {
            return localStorage.getItem("silentKeyDecoyNotes") || "Meeting agenda:\n- Review Q4 server latency metrics\n- Update documentation endpoints\n- Check weekly sprint backlog";
        } catch {
            return "";
        }
    });
    const [calcInput, setCalcInput] = useState("");
    const [calcResult, setCalcResult] = useState("0");

    const syncConfig = useCallback(() => {
        setPinState(getStealthPin());
        setBlurState(getBlurOnHide());
    }, []);

    useEffect(() => {
        window.addEventListener("silentkey:stealth-updated", syncConfig);
        const onLockNow = (e) => {
            setIsLocked(true);
            setEnteredPin("");
            setError("");
            if (e?.detail?.decoy) {
                setDecoyMode(true);
            }
        };
        window.addEventListener("silentkey:lock-now", onLockNow);
        return () => {
            window.removeEventListener("silentkey:stealth-updated", syncConfig);
            window.removeEventListener("silentkey:lock-now", onLockNow);
        };
    }, [syncConfig]);

    // Double-Escape panic hotkey listener
    useEffect(() => {
        let lastEsc = 0;
        const onKeyDown = (e) => {
            if (e.key === "Escape") {
                const now = Date.now();
                if (now - lastEsc < 420) {
                    e.preventDefault();
                    sessionStorage.setItem(LOCKED_SESSION_KEY, "true");
                    setIsLocked(true);
                    setDecoyMode(true);
                    setEnteredPin("");
                    setError("");
                }
                lastEsc = now;
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, []);

    // Tab visibility / window blur shield
    useEffect(() => {
        if (!blurOnHide) {
            setTabBlurred(false);
            return;
        }
        const onVisibility = () => {
            if (document.hidden) {
                setTabBlurred(true);
                if (pin) {
                    sessionStorage.setItem(LOCKED_SESSION_KEY, "true");
                    setIsLocked(true);
                }
            }
        };
        const onWindowBlur = () => {
            if (blurOnHide) setTabBlurred(true);
        };
        const onWindowFocus = () => {
            if (!document.hidden && !isLocked) {
                setTabBlurred(false);
            }
        };
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("blur", onWindowBlur);
        window.addEventListener("focus", onWindowFocus);
        return () => {
            document.removeEventListener("visibilitychange", onVisibility);
            window.removeEventListener("blur", onWindowBlur);
            window.removeEventListener("focus", onWindowFocus);
        };
    }, [blurOnHide, pin, isLocked]);

    const handleUnlock = (candidatePin) => {
        const check = (candidatePin !== undefined ? candidatePin : enteredPin).trim();
        if (!pin || check === pin) {
            sessionStorage.removeItem(LOCKED_SESSION_KEY);
            setIsLocked(false);
            setDecoyMode(false);
            setTabBlurred(false);
            setEnteredPin("");
            setError("");
        } else {
            setError("Incorrect PIN code.");
            setEnteredPin("");
        }
    };

    const handleCalcPress = (val) => {
        if (val === "C") {
            setCalcInput("");
            setCalcResult("0");
            return;
        }
        if (val === "=") {
            const clean = calcInput.trim();
            // Secret unlock: typing the PIN into the decoy calculator and pressing = unlocks!
            if (pin && clean === pin) {
                handleUnlock(clean);
                setCalcInput("");
                return;
            }
            if (!pin && clean === "0000") {
                handleUnlock("0000");
                setCalcInput("");
                return;
            }
            try {
                const safeExpr = clean.replace(/[^0-9+\-*/.()]/g, "");
                // eslint-disable-next-line no-new-func
                const evaluated = safeExpr ? Function(`"use strict"; return (${safeExpr})`)() : 0;
                setCalcResult(String(Number.isFinite(evaluated) ? Number(evaluated.toFixed(6)) : "Error"));
            } catch {
                setCalcResult("Error");
            }
            return;
        }
        const next = calcInput + val;
        setCalcInput(next);
        if (pin && next === pin) {
            handleUnlock(next);
            setCalcInput("");
        }
    };

    if (!isLocked && !tabBlurred) return null;

    if (decoyMode) {
        return _jsx("div", {
            className: "stealth-lock-overlay",
            children: [_jsx(Watermark23Bg, {}), _jsxs("div", {
                className: "stealth-decoy-shell", style: { position: "relative", zIndex: 2 },
                children: [
                    _jsxs("div", {
                        className: "stealth-decoy-header",
                        children: [
                            _jsx("strong", { children: "📝 QuickScratch & Utility Pad" }),
                            _jsx("button", {
                                type: "button",
                                className: "ghost xs",
                                onClick: () => pin ? setDecoyMode(false) : handleUnlock(""),
                                title: "Switch to PIN screen",
                                children: "v11.2.3"
                            })
                        ]
                    }),
                    _jsxs("div", {
                        className: "stealth-decoy-grid",
                        children: [
                            _jsxs("div", {
                                className: "stealth-decoy-card",
                                children: [
                                    _jsx("label", { children: "Scratchpad Notes" }),
                                    _jsx("textarea", {
                                        value: scratchNotes,
                                        onChange: (e) => {
                                            setScratchNotes(e.target.value);
                                            try { localStorage.setItem("silentKeyDecoyNotes", e.target.value); } catch {}
                                        },
                                        rows: 8
                                    })
                                ]
                            }),
                            _jsxs("div", {
                                className: "stealth-decoy-card",
                                children: [
                                    _jsx("label", { children: pin ? "Calculator (Enter PIN to resume)" : "Calculator (Enter 0000 or click v11.2.3 to resume)" }),
                                    _jsxs("div", {
                                        className: "stealth-calc-display",
                                        children: [
                                            _jsx("div", { className: "stealth-calc-expr", children: calcInput || "0" }),
                                            _jsx("div", { className: "stealth-calc-res", children: calcResult })
                                        ]
                                    }),
                                    _jsx("div", {
                                        className: "stealth-calc-keys",
                                        children: ["7", "8", "9", "/", "4", "5", "6", "*", "1", "2", "3", "-", "C", "0", "=", "+"].map((k) => (
                                            _jsx("button", {
                                                type: "button",
                                                className: k === "=" ? "primary" : "ghost",
                                                onClick: () => handleCalcPress(k),
                                                children: k
                                            }, k)
                                        ))
                                    })
                                ]
                            })
                        ]
                    })
                ]
            })]
        });
    }

    if (!isLocked && tabBlurred) {
        return _jsx("div", {
            className: "stealth-lock-overlay",
            onClick: () => setTabBlurred(false),
            children: [_jsx(Watermark23Bg, {}), _jsxs("div", {
                className: "stealth-lock-card", style: { position: "relative", zIndex: 2 },
                children: [
                    _jsx("div", { className: "stealth-lock-badge", children: "🛡️" }),
                    _jsx("h3", { children: "Stealth Privacy Curtain Active" }),
                    _jsx("p", { children: "Chat contents are hidden while this tab is unfocused. Click anywhere to resume." }),
                    _jsx("button", { type: "button", onClick: () => setTabBlurred(false), children: "Resume Session" })
                ]
            })]
        });
    }

    return _jsxs("div", {
        className: "stealth-lock-overlay",
        children: [_jsx(Watermark23Bg, {}), _jsxs("div", {
            className: "stealth-lock-card", style: { position: "relative", zIndex: 2 },
            children: [
                _jsx("div", { className: "stealth-lock-badge", children: "🔒" }),
                _jsx("h3", { children: "Session Locked" }),
                _jsx("p", { children: pin ? "Enter your 4-digit Stealth PIN to unlock Silent Key." : "Session locked via Panic Shortcut. Click below to unlock." }),
                pin ? _jsxs("div", {
                    className: "stealth-pin-box",
                    children: [
                        _jsx("input", {
                            type: "password",
                            inputMode: "numeric",
                            maxLength: 6,
                            autoFocus: true,
                            value: enteredPin,
                            placeholder: "••••",
                            onChange: (e) => {
                                const val = e.target.value.replace(/[^0-9]/g, "");
                                setEnteredPin(val);
                                setError("");
                                if (val === pin) {
                                    handleUnlock(val);
                                }
                            },
                            onKeyDown: (e) => e.key === "Enter" && handleUnlock(enteredPin)
                        }),
                        error && _jsx("div", { className: "stealth-pin-error", children: error }),
                        _jsxs("div", {
                            className: "stealth-lock-actions",
                            children: [
                                _jsx("button", { type: "button", onClick: () => handleUnlock(enteredPin), children: "Unlock" }),
                                _jsx("button", { type: "button", className: "ghost", onClick: () => setDecoyMode(true), children: "📝 Decoy Pad" })
                            ]
                        })
                    ]
                }) : _jsxs("div", {
                    className: "stealth-lock-actions",
                    children: [
                        _jsx("button", { type: "button", onClick: () => handleUnlock(""), children: "Unlock Session" }),
                        _jsx("button", { type: "button", className: "ghost", onClick: () => setDecoyMode(true), children: "📝 Decoy Pad" })
                    ]
                })
            ]
        })]
    });
}
