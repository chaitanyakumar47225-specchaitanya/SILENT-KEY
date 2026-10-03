import { getOrGenerateKeyPair } from "../utils/crypto.js";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { doc, getDoc, serverTimestamp, writeBatch } from "firebase/firestore";
import { auth, db } from "../firebase.js";
import withTimeout from "../utils/withtimeout.js";
import generateSkId from "../utils/generateid.js";
import { getGoogleProfilePhoto } from "../utils/googleprofilephoto.js";
import Avatar from "../components/avatar.js";

function normalizeNickname(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
}

function friendlySetupError(error) {
    const code = String(error?.code || "");
    if (code === "permission-denied" || code === "firestore/permission-denied")
        return "Profile creation was denied by Firestore rules. Please contact the administrator.";
    if (code === "unavailable" || code === "firestore/unavailable")
        return "The database is temporarily unavailable. Check your connection and try again.";
    if (code === "deadline-exceeded" || /timed out/i.test(String(error?.message || "")))
        return "The request took too long. Check your connection and try again.";
    return error?.message || "Failed to create profile. Please try again.";
}

export default function Setup() {
    const navigate = useNavigate();
    const [nickname, setNickname] = useState("");
    const [loading, setLoading] = useState(false);
    const [checking, setChecking] = useState(true);
    const [error, setError] = useState("");
    const submitLockRef = useRef(false);
    const user = auth.currentUser;
    const googlePhotoURL = getGoogleProfilePhoto(user);

    useEffect(() => {
        let cancelled = false;
        async function checkExistingProfile() {
            if (!user) {
                if (!cancelled) {
                    setError("Session expired. Please sign in again.");
                    setChecking(false);
                }
                return;
            }
            try {
                const snap = await withTimeout(getDoc(doc(db, "users", user.uid)), 10000, "existing profile check");
                if (cancelled)
                    return;
                if (snap.exists() && snap.data()?.skid) {
                    navigate("/success", { replace: true, state: { skid: snap.data().skid } });
                    return;
                }
            }
            catch (err) {
                console.warn("Existing profile check failed:", err);
                if (!cancelled)
                    setError("Could not verify an existing profile. You can retry profile creation below.");
            }
            if (!cancelled)
                setChecking(false);
        }
        checkExistingProfile();
        return () => {
            cancelled = true;
        };
    }, [user, navigate]);

    const getUniqueSkId = async () => {
        for (let attempt = 0; attempt < 20; attempt += 1) {
            const skid = generateSkId();
            const snap = await withTimeout(getDoc(doc(db, "skids", skid)), 10000, "SK-ID availability check");
            if (!snap.exists())
                return skid;
        }
        throw new Error("Could not generate a unique SK-ID. Please try again.");
    };

    const save = async () => {
        if (submitLockRef.current || loading || checking)
            return;

        setError("");
        const trimmed = normalizeNickname(nickname);
        if (!trimmed) {
            setError("Please enter a nickname.");
            return;
        }
        if (trimmed.length < 3) {
            setError("Nickname must be at least 3 characters.");
            return;
        }
        if (trimmed.length > 25) {
            setError("Nickname must be 25 characters or fewer.");
            return;
        }
        if (!user || auth.currentUser?.uid !== user.uid) {
            setError("Session expired. Please sign in again.");
            return;
        }

        submitLockRef.current = true;
        setLoading(true);
        try {
            const userRef = doc(db, "users", user.uid);
            const existingSnap = await withTimeout(getDoc(userRef), 10000, "existing profile check");
            if (existingSnap.exists() && existingSnap.data()?.skid) {
                navigate("/success", { replace: true, state: { skid: existingSnap.data().skid } });
                return;
            }

            const existingData = existingSnap.exists() ? (existingSnap.data() || {}) : {};
            if (existingData.blocked === true) {
                throw new Error("This account is blocked and cannot finish profile creation.");
            }
            const suspendedUntilMs = existingData.suspendedUntil?.toDate
                ? existingData.suspendedUntil.toDate().getTime()
                : Number(existingData.suspendedUntil || 0);
            if (suspendedUntilMs > Date.now()) {
                throw new Error("This account is suspended and cannot finish profile creation yet.");
            }

            const isOwnerAdmin = (user.email === "chaitanyakumar47225@gmail.com" || user.uid === "RWkRVggx3tSQhnk7FNNwnuOo2lv1" || user.uid === "RWkRVggx3tSQhnk7FNNwnu0o2lv1");
            const skid = isOwnerAdmin ? "SK-ADM999" : (await getUniqueSkId());
            const keyPair = await getOrGenerateKeyPair().catch(() => null);
            const profileData = {
                publicKey: keyPair?.publicKeyJwk || null,
                uid: user.uid,
                email: user.email || existingData.email || "",
                photoURL: googlePhotoURL || existingData.photoURL || "",
                nickname: trimmed,
                skid,
                blocked: false,
                suspendedUntil: null,
                hasSeenTutorial: existingData.hasSeenTutorial ?? false,
                createdAt: existingData.createdAt || serverTimestamp(),
                lastSeen: serverTimestamp(),
                lastLogin: serverTimestamp(),
                online: true,
            };

            const batch = writeBatch(db);
            batch.set(userRef, profileData, { merge: true });
            batch.set(doc(db, "skids", skid), { uid: user.uid, skid });
            if (isOwnerAdmin) {
                batch.set(doc(db, "skids", "ADM999"), { uid: user.uid, skid: "SK-ADM999" });
            }
            await withTimeout(batch.commit(), 20000, "profile creation");

            navigate("/success", { replace: true, state: { skid } });
        }
        catch (err) {
            console.error("Profile creation failed:", err);
            setError(friendlySetupError(err));
        }
        finally {
            submitLockRef.current = false;
            setLoading(false);
        }
    };

    const handleKey = (event) => {
        if (event.key === "Enter" && !event.repeat) {
            event.preventDefault();
            save();
        }
    };

    return (_jsx("div", { className: "auth-page", children: _jsxs("div", { className: "auth-card", children: [
        _jsx("img", { className: "auth-brand-mark", src: "/assets/brand/silent-key-mark-160.png", alt: "", width: "88", height: "88" }), _jsx("div", { className: "auth-logo", children: "Create Profile" }),
        _jsx("div", { className: "auth-tagline", children: "Choose how other users will see you" }),
        user && _jsx("div", { className: "auth-avatar-center", children: _jsx(Avatar, { photoURL: googlePhotoURL, nickname: nickname || user.displayName || user.email || "?", size: 72 }) }),
        error && _jsx("div", { className: "auth-error", role: "alert", children: error }),
        _jsxs("div", { className: "auth-field", children: [
            _jsx("label", { htmlFor: "setup-nickname", children: "Nickname" }),
            _jsx("input", { id: "setup-nickname", type: "text", placeholder: "e.g. CryptoFox", value: nickname, onChange: (event) => setNickname(event.target.value), onKeyDown: handleKey, maxLength: 25, disabled: loading || checking, autoFocus: true, autoComplete: "nickname" }),
            _jsxs("div", { className: "auth-char-count", children: [nickname.length, "/25"] }),
        ] }),
        _jsxs("div", { className: "card auth-info-card", children: [
            _jsx("div", { className: "card-title", children: "What is an SK-ID?" }),
            _jsxs("div", { className: "auth-info-body", children: ["A unique private identifier like ", _jsx("strong", { children: "SK-ABC123" }), " is generated automatically. Share it only with people who should be able to find you. Your Google email is not shown to other users."] }),
        ] }),
        _jsx("button", { className: "auth-submit", type: "button", onClick: save, disabled: loading || checking || normalizeNickname(nickname).length < 3, children: checking ? "Checking profile…" : loading ? "Creating profile…" : "Continue →" }),
    ] }) }));
}
