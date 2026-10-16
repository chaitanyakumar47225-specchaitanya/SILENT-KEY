const ADMIN_EMAILS = ["silent.key.msg@gmail.com", "chaitanyakumar47225@gmail.com"];
const ADMIN_EMAIL = "silent.key.msg@gmail.com";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from "react";
import { Outlet } from "react-router-dom";
import { doc, getDoc, updateDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase.js?v=8.7.0";
import Sidebar from "./sidebar.js?v=8.7.0";
import WelcomeTutorial from "./welcometutorial.js?v=8.7.0";
import AnnouncementBar from "./announcementbar.js?v=8.7.0";
import TimedAd from "./timedad.js?v=8.7.0";
import { ensureUserCryptoKey } from "../utils/crypto.js?v=8.7.0";
const HEARTBEAT_MS = 10 * 60 * 1000; // update lastSeen every 10 minutes to keep Firestore writes low
export default function Layout() {
    const [profile, setProfile] = useState(null);
    const [showTutorial, setShowTutorial] = useState(false);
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
                    data.isAdmin = Boolean(tokenResult?.claims?.admin) || (ADMIN_EMAILS.includes((user.email || "").toLowerCase()) || user.email === ADMIN_EMAIL);
                } catch {
                    data.isAdmin = (ADMIN_EMAILS.includes((user.email || "").toLowerCase()) || user.email === ADMIN_EMAIL);
                }
                setProfile(data);
                ensureUserCryptoKey(user.uid, data, db).catch(() => {});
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
    return (_jsxs("div", { className: "app-shell", children: [_jsx(Sidebar, { profile: profile }), _jsxs("div", { className: "main-content", children: [_jsx(AnnouncementBar, {}), _jsx("div", { className: "route-content", children: _jsx(Outlet, {}) })] }), showTutorial && _jsx(WelcomeTutorial, { onDone: finishTutorial }), _jsx(TimedAd, {})] }));
}
