export function firebaseErrorCode(error) {
    return String(error?.code || "unknown").replace(/^firestore\//, "");
}
export function firebaseErrorMessage(error, fallback = "Something went wrong.") {
    const code = firebaseErrorCode(error);
    const message = String(error?.message || "").trim();
    if (!message)
        return `${fallback} (${code})`;
    return `${fallback} (${code}: ${message})`;
}
