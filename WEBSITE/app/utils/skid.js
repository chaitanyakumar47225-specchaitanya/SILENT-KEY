export const SKID_PATTERN = /^SK-[A-Z]{3}[0-9]{3}$/;
export function normalizeSkId(value) {
    const raw = String(value ?? "")
        .trim()
        .toUpperCase()
        .replace(/\s+/g, "");
    if (!raw)
        return "";
    if (raw.startsWith("SK-"))
        return raw;
    if (raw.startsWith("SK"))
        return `SK-${raw.slice(2).replace(/^-+/, "")}`;
    return `SK-${raw}`;
}
export function isValidSkId(value) {
    return SKID_PATTERN.test(normalizeSkId(value));
}
