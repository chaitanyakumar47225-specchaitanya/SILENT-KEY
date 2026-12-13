import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, useRef } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { doc, getDoc, updateDoc, serverTimestamp, collection, query, where, onSnapshot } from "firebase/firestore";
import { auth, db } from "../firebase.js?v=14.11.20";
import Sidebar from "./sidebar.js?v=14.11.20";
import WelcomeTutorial from "./welcometutorial.js?v=14.11.20";
import AnnouncementBar from "./announcementbar.js?v=14.11.20";
import NotificationPrompt from "./notificationprompt.js?v=14.11.20";
import TimedAd from "./timedad.js?v=14.11.20";
import StealthLock from "./stealthlock.js?v=14.11.20";
import { ensureUserCryptoKey } from "../utils/crypto.js?v=14.11.20";
import { showMessageNotification } from "../utils/notifications.js?v=14.11.20";

const ADMIN_EMAILS = ["silent.key.msg@gmail.com", "chaitanyakumar47225@gmail.com"];
const ADMIN_EMAIL = "silent.key.msg@gmail.com";

const HEARTBEAT_MS = 10 * 60 * 1000;

export default function Layout() {
    const navigate = useNavigate();
    const location = useLocation();
    const [profile, setProfile] = useState(null);
    const [showTutorial, setShowTutorial] = useState(false);
    const [globalIncomingCall, setGlobalIncomingCall] = useState(null);
    const ringAudioRef = useRef(null);
    const ringIntervalRef = useRef(null);

    // Audio unlock listener on first user interaction
    useEffect(() => {
        const unlock = () => {
            try {
                const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
                if (AudioCtxClass && !window.__skGlobalAudioCtx) {
                    window.__skGlobalAudioCtx = new AudioCtxClass();
                }
                if (window.__skGlobalAudioCtx && window.__skGlobalAudioCtx.state === "suspended") {
                    window.__skGlobalAudioCtx.resume().catch(() => {});
                }
            } catch {}
        };
        document.addEventListener("pointerdown", unlock, { once: true });
        document.addEventListener("keydown", unlock, { once: true });
        return () => {
            document.removeEventListener("pointerdown", unlock);
            document.removeEventListener("keydown", unlock);
        };
    }, []);

    // Load user profile
    useEffect(() => {
        let cancelled = false;
        const user = auth.currentUser;
        if (!user) return;
        async function loadProfile() {
            try {
                const snap = await getDoc(doc(db, "users", user.uid));
                if (cancelled || !snap.exists()) return;
                const data = snap.data() || {};
                try {
                    const tokenResult = await user.getIdTokenResult();
                    data.isAdmin = Boolean(tokenResult?.claims?.admin) || (ADMIN_EMAILS.includes((user.email || "").toLowerCase()) || user.email === ADMIN_EMAIL);
                } catch {
                    data.isAdmin = (ADMIN_EMAILS.includes((user.email || "").toLowerCase()) || user.email === ADMIN_EMAIL);
                }
                setProfile(data);
                ensureUserCryptoKey(user.uid, data, db).catch(() => {});
                if (data.hasSeenTutorial === false) {
                    setShowTutorial(true);
                }
            } catch (err) {
                console.error("Profile load error:", err);
            }
        }
        loadProfile();
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        const handleProfileUpdate = (event) => {
            const patch = event?.detail;
            if (patch && typeof patch === "object") {
                setProfile((current) => ({ ...(current || {}), ...patch }));
            }
        };
        window.addEventListener("silentkey:profile-updated", handleProfileUpdate);
        return () => window.removeEventListener("silentkey:profile-updated", handleProfileUpdate);
    }, []);

    const finishTutorial = async () => {
        setShowTutorial(false);
        const user = auth.currentUser;
        if (!user) return;
        try {
            await updateDoc(doc(db, "users", user.uid), { hasSeenTutorial: true });
        } catch (err) {
            console.error(err);
        }
    };

    // Heartbeat ping
    useEffect(() => {
        const user = auth.currentUser;
        if (!user) return;
        const ping = () => {
            updateDoc(doc(db, "users", user.uid), {
                lastSeen: serverTimestamp(),
            }).catch(() => {});
        };
        ping();
        const interval = setInterval(ping, HEARTBEAT_MS);
        return () => clearInterval(interval);
    }, []);

    const playLoudRing = () => {
        try {
            const AudioCtx = window.__skGlobalAudioCtx || (window.AudioContext ? new window.AudioContext() : null);
            if (!AudioCtx) return;
            if (AudioCtx.state === "suspended") AudioCtx.resume().catch(() => {});
            const now = AudioCtx.currentTime;
            const osc1 = AudioCtx.createOscillator();
            const osc2 = AudioCtx.createOscillator();
            const gain = AudioCtx.createGain();

            osc1.type = "sine";
            osc2.type = "sine";
            osc1.frequency.setValueAtTime(440, now);
            osc2.frequency.setValueAtTime(480, now);

            gain.gain.setValueAtTime(0.55, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(AudioCtx.destination);

            osc1.start(now);
            osc2.start(now);
            osc1.stop(now + 1.2);
            osc2.stop(now + 1.2);
        } catch {}
    };

    const stopRingLoop = () => {
        if (ringIntervalRef.current) {
            clearInterval(ringIntervalRef.current);
            ringIntervalRef.current = null;
        }
    };

    // Global Incoming Call Listener across the entire application
    useEffect(() => {
        const user = auth.currentUser;
        if (!user) return;

        // Only calls in conversations this user belongs to (enforced by Firestore rules too).
        const callsQuery = query(
            collection(db, "calls"),
            where("participants", "array-contains", user.uid),
            where("status", "==", "ringing")
        );

        const unsub = onSnapshot(callsQuery, (snapshot) => {
            let activeIncoming = null;
            snapshot.forEach((docSnap) => {
                const call = docSnap.data();
                if (!call) return;
                const isCallee = call.calleeId === user.uid;
                const isGroupMember = call.type === "group" && call.callerId !== user.uid;
                const isFresh = Date.now() - ((call.createdAt?.seconds || 0) * 1000) < 60000;
                const isDeclined = Array.isArray(call.declinedBy) && call.declinedBy.includes(user.uid);

                if ((isCallee || isGroupMember) && isFresh && !isDeclined) {
                    activeIncoming = { id: docSnap.id, ...call };
                }
            });

            // If user is currently sitting directly in that conversation, conversation.js handles its local banner
            const currentPath = location.pathname || "";
            const isInsideTargetChat = activeIncoming && currentPath.includes(activeIncoming.conversationId);

            if (activeIncoming && !isInsideTargetChat) {
                setGlobalIncomingCall(activeIncoming);
                playLoudRing();
                stopRingLoop();
                ringIntervalRef.current = setInterval(playLoudRing, 2000);

                showMessageNotification({
                    title: activeIncoming.callMedium === "video" ? "📹 Incoming Video Call" : "📞 Incoming Voice Call",
                    body: `${activeIncoming.callerName || "A contact"} is calling you on Silent Key…`,
                    url: `/chat/${activeIncoming.conversationId}`,
                    tag: `sk-call-${activeIncoming.id}`,
                    type: "call"
                });
            } else if (!activeIncoming) {
                setGlobalIncomingCall(null);
                stopRingLoop();
            }
        }, () => {});

        return () => {
            unsub();
            stopRingLoop();
        };
    }, [location.pathname]);

    const handleAnswerGlobalCall = (call) => {
        stopRingLoop();
        setGlobalIncomingCall(null);
        navigate(`/chat/${call.conversationId}`);
    };

    const handleDeclineGlobalCall = async (call) => {
        stopRingLoop();
        setGlobalIncomingCall(null);
        try {
            await updateDoc(doc(db, "calls", call.id), {
                status: "declined",
                updatedAt: serverTimestamp()
            });
        } catch {}
    };

    return _jsxs("div", {
        className: "app-shell",
        children: [
            _jsx(Sidebar, { profile: profile }),
            _jsxs("div", {
                className: "main-content",
                children: [
                    _jsx(AnnouncementBar, {}),
                    _jsx(NotificationPrompt, {}),

                    // Global Incoming Call Alert Card
                    globalIncomingCall && _jsxs("div", {
                        className: "sk-global-call-bar",
                        style: {
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            flexWrap: "wrap",
                            gap: "12px",
                            padding: "12px 18px",
                            background: "linear-gradient(90deg, #064e3b 0%, #065f46 100%)",
                            color: "#ffffff",
                            boxShadow: "0 8px 24px rgba(6, 78, 59, 0.45)",
                            borderBottom: "2px solid #34d399",
                            zIndex: 40,
                            position: "relative"
                        },
                        children: [
                            _jsxs("div", {
                                style: { display: "flex", alignItems: "center", gap: "10px" },
                                children: [
                                    _jsx("span", { style: { fontSize: "24px" }, children: globalIncomingCall.callMedium === "video" ? "📹" : "📞" }),
                                    _jsxs("div", {
                                        children: [
                                            _jsxs("div", { style: { fontWeight: 800, fontSize: "14px" }, children: [
                                                globalIncomingCall.callMedium === "video" ? "Incoming Video Call: " : "Incoming Voice Call: ",
                                                globalIncomingCall.callerName || "Contact"
                                            ] }),
                                            _jsx("div", { style: { fontSize: "11.5px", color: "#a7f3d0" }, children: "Tap Answer to join now • DTLS-SRTP Encrypted" })
                                        ]
                                    })
                                ]
                            }),
                            _jsxs("div", {
                                style: { display: "flex", alignItems: "center", gap: "10px" },
                                children: [
                                    _jsx("button", {
                                        type: "button",
                                        onClick: () => handleAnswerGlobalCall(globalIncomingCall),
                                        style: {
                                            padding: "7px 16px",
                                            borderRadius: "999px",
                                            background: "#10b981",
                                            color: "#022c22",
                                            border: "none",
                                            fontWeight: 800,
                                            fontSize: "13px",
                                            cursor: "pointer"
                                        },
                                        children: "🟢 Answer"
                                    }),
                                    _jsx("button", {
                                        type: "button",
                                        onClick: () => handleDeclineGlobalCall(globalIncomingCall),
                                        style: {
                                            padding: "7px 14px",
                                            borderRadius: "999px",
                                            background: "#ef4444",
                                            color: "#ffffff",
                                            border: "none",
                                            fontWeight: 700,
                                            fontSize: "13px",
                                            cursor: "pointer"
                                        },
                                        children: "🔴 Decline"
                                    })
                                ]
                            })
                        ]
                    }),

                    _jsx("div", {
                        className: "route-content",
                        children: _jsx(Outlet, {})
                    })
                ]
            }),
            showTutorial && _jsx(WelcomeTutorial, { onDone: finishTutorial }),
            _jsx(TimedAd, {}),
            _jsx(StealthLock, {})
        ]
    });
}
