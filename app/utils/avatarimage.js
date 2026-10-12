export function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read image file."));
        reader.readAsDataURL(file);
    });
}
function loadImage(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Could not load image."));
        img.src = src;
    });
}
function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve) => {
        canvas.toBlob((blob) => resolve(blob), type, quality);
    });
}
export async function compressAvatar(file, options = {}) {
    const maxSize = options.maxSize || 128;
    const maxBytes = options.maxBytes || 80000;
    if (!file)
        throw new Error("Choose an image first.");
    if (!file.type || !file.type.startsWith("image/")) {
        throw new Error("Please choose a valid image file.");
    }
    if (file.size > 5 * 1024 * 1024) {
        throw new Error("Choose an image under 5 MB.");
    }
    const originalDataUrl = await fileToDataUrl(file);
    const img = await loadImage(originalDataUrl);
    const side = Math.min(img.width, img.height);
    const sourceX = Math.floor((img.width - side) / 2);
    const sourceY = Math.floor((img.height - side) / 2);
    const canvas = document.createElement("canvas");
    canvas.width = maxSize;
    canvas.height = maxSize;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) {
        throw new Error("Your browser could not process this image.");
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sourceX, sourceY, side, side, 0, 0, maxSize, maxSize);
    let quality = 0.82;
    let blob = null;
    for (let i = 0; i < 8; i++) {
        blob = await canvasToBlob(canvas, "image/webp", quality);
        if (blob && blob.size <= maxBytes)
            break;
        quality = Math.max(0.45, quality - 0.07);
    }
    if (!blob) {
        blob = await canvasToBlob(canvas, "image/jpeg", 0.76);
    }
    if (!blob) {
        throw new Error("Could not compress this image.");
    }
    if (blob.size > maxBytes) {
        throw new Error("Image is still too large after compression. Try a simpler photo.");
    }
    return await fileToDataUrl(blob);
}
