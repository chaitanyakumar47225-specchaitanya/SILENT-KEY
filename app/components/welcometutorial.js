import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
const STEPS = [
    {
        icon: "👋",
        title: "Welcome to Silent Key!",
        body: "Quick tour — 4 short steps to get you messaging. You can skip any time.",
    },
    {
        icon: "🔍",
        title: "Message someone",
        body: "Go to Chats and type a friend's SK-ID (like SK-ABC123) into the search box, then tap Search and Start Chat. That's the only way to find people here — no public directory, no usernames.",
    },
    {
        icon: "🔑",
        title: "Find your own SK-ID",
        body: "Your SK-ID is your private address. Open Settings — it's shown in a highlighted box near the top. Tap it to copy it, then share it with whoever you want to be able to message you.",
    },
    {
        icon: "✏️",
        title: "Change your nickname",
        body: "Also in Settings, you can update the name shown to people you chat with at any time. Type a new one and tap Save Changes.",
    },
];
/**
 * WelcomeTutorial
 * Props:
 *   onDone – () => void   (called when finished OR skipped)
 */
export default function WelcomeTutorial({ onDone }) {
    const [step, setStep] = useState(0);
    const isLast = step === STEPS.length - 1;
    const current = STEPS[step];
    const next = () => {
        if (isLast)
            onDone();
        else
            setStep((s) => s + 1);
    };
    return (_jsx("div", { className: "modal-overlay", children: _jsxs("div", { className: "modal tutorial-modal", children: [_jsx("div", { className: "tutorial-icon", children: current.icon }), _jsx("div", { className: "modal-title tutorial-title", children: current.title }), _jsx("div", { className: "modal-body tutorial-body", children: current.body }), _jsx("div", { className: "tutorial-dots", children: STEPS.map((_, i) => (_jsx("span", { className: `tutorial-dot ${i === step ? "active" : ""}` }, i))) }), _jsxs("div", { className: "tutorial-actions", children: [_jsx("button", { className: "ghost", onClick: onDone, children: "Skip" }), _jsx("button", { onClick: next, children: isLast ? "Got it →" : "Next →" })] })] }) }));
}
