/**
 * Silent Key Web Audio Chime — Synthesizes a subtle, pleasant notification chime
 * using the browser's native Web Audio API (zero external audio files needed).
 */

export function playMessageChime() {
    try {
        if (typeof window === "undefined") return;
        const soundEnabled = localStorage.getItem("silentkey_sound_enabled") !== "false";
        if (!soundEnabled) return;

        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        const ctx = new AudioContext();
        if (ctx.state === "suspended") {
            ctx.resume().catch(() => {});
        }

        const now = ctx.currentTime;

        // Tone 1: Gentle bell fundamental (D5 ~587 Hz)
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = "sine";
        osc1.frequency.setValueAtTime(587.33, now);
        gain1.gain.setValueAtTime(0.06, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.16);

        // Tone 2: Harmonic sparkle (A5 ~880 Hz)
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = "sine";
        osc2.frequency.setValueAtTime(880.0, now + 0.07);
        gain2.gain.setValueAtTime(0.06, now + 0.07);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.start(now + 0.07);
        osc2.stop(now + 0.28);
    } catch (e) {
        // Silently catch audio policy blocks
    }
}

export function getSoundEnabled() {
    if (typeof localStorage === "undefined") return true;
    return localStorage.getItem("silentkey_sound_enabled") !== "false";
}

export function setSoundEnabled(enabled) {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem("silentkey_sound_enabled", enabled ? "true" : "false");
}
