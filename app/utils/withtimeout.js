/**
 * withTimeout
 *
 * Firestore's getDoc/getDocs calls have no built-in timeout. If the
 * underlying connection stalls — which can happen when a browser's
 * tracking/storage protections interfere with the Firebase Auth token
 * refresh — the returned promise can sit pending forever: no resolve,
 * no reject, no console error. Any UI gated on `await`-ing that call
 * (e.g. a loading spinner) would then hang indefinitely with nothing
 * for the user to do about it.
 *
 * This wraps a promise so it always settles within `ms` milliseconds,
 * rejecting with a clear, catchable error if the real promise hasn't
 * settled by then. Callers can then show a proper "couldn't load,
 * try again" state instead of spinning forever.
 *
 * @param {Promise} promise
 * @param {number} ms       default 10000 (10s)
 * @param {string} label    used in the timeout error message, for logs
 */
export default function withTimeout(promise, ms = 10000, label = "request") {
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
            reject(new Error(`Timed out waiting for ${label} (${ms}ms)`));
        }, ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
