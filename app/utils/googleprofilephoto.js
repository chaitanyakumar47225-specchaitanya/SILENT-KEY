export function getGoogleProfilePhoto(user) {
    if (!user)
        return "";
    const direct = typeof user.photoURL === "string" ? user.photoURL : "";
    const provider = Array.isArray(user.providerData)
        ? (user.providerData.find((p) => p?.providerId === "google.com")?.photoURL || user.providerData.find((p) => p?.photoURL)?.photoURL || "")
        : "";
    return direct || provider || "";
}
