export function toMillis(value) {
    if (!value)
        return 0;
    if (typeof value === "number")
        return Number.isFinite(value) ? value : 0;
    if (value instanceof Date)
        return value.getTime();
    if (typeof value.toMillis === "function")
        return value.toMillis();
    if (typeof value.toDate === "function")
        return value.toDate().getTime();
    if (typeof value.seconds === "number") {
        return value.seconds * 1000 + Math.floor((value.nanoseconds || 0) / 1000000);
    }
    return 0;
}
export function formatDateTime(value, fallback = "Never") {
    const ms = toMillis(value);
    if (!ms)
        return fallback;
    return new Date(ms).toLocaleString([], {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}
export function formatMessageDateTime(value, fallback = "") {
    const ms = toMillis(value);
    if (!ms)
        return fallback;
    return new Date(ms).toLocaleString([], {
        year: "numeric",
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    });
}
