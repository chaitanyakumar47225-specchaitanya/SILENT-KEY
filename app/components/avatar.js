import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Avatar
 * Props:
 *   photoURL  – string | null
 *   nickname  – string
 *   size      – number (px, default 44)
 *   online    – boolean (shows green dot)
 */
export default function Avatar({ photoURL, nickname = "", size = 44, online = false }) {
    const dim = { width: size, height: size };
    const fontSize = Math.round(size * 0.38);
    const initial = (nickname || "?")[0].toUpperCase();
    return (_jsxs("div", { className: "avatar-wrap", style: dim, children: [photoURL ? (_jsx("img", { src: photoURL, alt: nickname, className: "avatar-img", style: dim, referrerPolicy: "no-referrer", loading: "lazy", onError: (e) => {
                    e.currentTarget.style.display = "none";
                    e.currentTarget.nextElementSibling.style.display = "flex";
                } })) : null, _jsx("div", { className: "avatar-fallback", style: { ...dim, fontSize, display: photoURL ? "none" : "flex" }, children: initial }), online && _jsx("span", { className: "online-dot" })] }));
}
