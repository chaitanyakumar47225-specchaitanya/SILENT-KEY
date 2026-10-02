import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from "react";
import { Outlet } from "react-router-dom";
import { doc, getDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase.js";
import Sidebar from "./sidebar.js";
import WelcomeTutorial from "./welcometutorial.js";
import AnnouncementBar from "./announcementbar.js";
import TimedAd from "./timedad.js";
import ReviewPromptModal from "./reviewpromptmodal.js";

const ADMIN_EMAIL = (typeof window !== "undefined" && window.__SILENT_KEY_ADMIN_EMAIL) || "chaitanyakumar47225@gmail.com";
const HEARTBEAT_MS = 10 * 60 * 1000; // update lastSeen every 10 minutes to keep Firestore writes low
export default function Layout() {
    const [profile, setProfile] = useState(null);
    const [showTutorial, setShowTutorial] = useState(false);
    const [showReviewPrompt, setShowReviewPrompt] = useState(false);

    // Automated Review Prompt: Every 3 days if not reviewed, every 30 days after review
    useEffect(() => {
        try {
            if (typeof localStorage === "undefined") return;
            const now = Date.now();
            let firstSeen = Number(localStorage.getItem("silentkey_first_seen") || 0);
            if (!firstSeen) {
                firstSeen = now;
                localStorage.setItem("silentkey_first_seen", String(now));
            }
            const hasReviewed = localStorage.getItem("silentkey_has_reviewed") === "true";
            const lastPrompt = Number(localStorage.getItem("silentkey_last_review_prompt") || 0);
            const lastSubmitted = Number(localStorage.getItem("silentkey_last_review_submitted") || 0);
            const THREE_DAYS = 3 * 24 * 60 * 60 * 1000;
            const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

            if (!hasReviewed) {
                // If not reviewed yet: trigger after 3 days of usage, and repeat every 3 days if postponed
                if ((now - firstSeen >= THREE_DAYS) && (now - lastPrompt >= THREE_DAYS)) {
                    const timer = setTimeout(() => setShowReviewPrompt(true), 4000);
                    return () => clearTimeout(timer);
                }
            } else {
                // If already reviewed: trigger every 30 days
                if ((now - lastSubmitted >= THIRTY_DAYS) && (now - lastPrompt >= THIRTY_DAYS)) {
                    const timer = setTimeout(() => setShowReviewPrompt(true), 4000);
                    return () => clearTimeout(timer);
                }
            }
        } catch (e) {
            console.warn("Review prompt scheduler error:", e);
        }
    }, []);
    // Load the current user's profile once. A live listener here caused an
    // extra read every time the presence heartbeat updated lastSeen.
    useEffect(() => {
        let cancelled = false;
        const user = auth.currentUser;
        if (!user)
            return;
        async function loadProfile() {
            try {
                const snap = await getDoc(doc(db, "users", user.uid));
                if (cancelled || !snap.exists())
                    return;
                const data = snap.data() || {};
                try {
                    const tokenResult = await user.getIdTokenResult();
                    data.isAdmin = Boolean(tokenResult?.claims?.admin) || user.email === ADMIN_EMAIL;
                } catch {
                    data.isAdmin = user.email === ADMIN_EMAIL;
                }
                setProfile(data);
                if (data.hasSeenTutorial === false) {
                    setShowTutorial(true);
                }
            }
            catch (err) {
                console.error("Profile load error:", err);
            }
        }
        loadProfile();
        return () => {
            cancelled = true;
        };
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
        if (!user)
            return;
        try {
            await updateDoc(doc(db, "users", user.uid), { hasSeenTutorial: true });
        }
        catch (err) {
            console.error(err);
            // Even if the write fails, don't trap the user behind the modal —
            // it just means it might show again next session.
        }
    };
    // Presence heartbeat — keeps lastSeen fresh so the admin panel can
    // tell who's "currently active" (lastSeen within the last couple
    // minutes) vs just registered-but-gone. Firestore has no built-in
    // disconnect detection like Realtime Database does, so this is a
    // best-effort heartbeat, not a guaranteed instant-offline signal.
    useEffect(() => {
        const user = auth.currentUser;
        if (!user)
            return;
        const ping = () => {
            updateDoc(doc(db, "users", user.uid), {
                lastSeen: serverTimestamp(),
            }).catch(() => { });
        };
        ping(); // immediately on mount
        const interval = setInterval(ping, HEARTBEAT_MS);
        return () => {
            clearInterval(interval);
        };
    }, []);
    return (_jsxs("div", { className: "app-shell", children: [_jsx(Sidebar, { profile: profile }), _jsxs("div", { className: "main-content", children: [_jsx(AnnouncementBar, {}), _jsx("div", { className: "route-content", children: _jsx(Outlet, {}) })] }), showTutorial && _jsx(WelcomeTutorial, { onDone: finishTutorial }), _jsx(TimedAd, {}), showReviewPrompt && _jsx(ReviewPromptModal, { profile, onClose: () => setShowReviewPrompt(false), onSubmitted: () => setShowReviewPrompt(false) })] }));
}
