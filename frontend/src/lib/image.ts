/**
 * Helpers for category and product images.
 *
 * Images are stored on ImageKit, which resizes them on request: adding
 * "?tr=w-348,h-240" to an image URL returns a 348×240 version. Pages ask for
 * the size an image is shown at, so thumbnails download a few kilobytes
 * instead of the full photo. ImageKit also serves WebP or AVIF to browsers
 * that support them.
 */

/** The largest image the overlays accept, matching the backend's 2 MB limit. */
export const IMAGE_MAX_BYTES = 2 * 1024 * 1024

/** The file types the overlays accept, for the file input's "accept" attribute. */
export const ACCEPTED_IMAGE_TYPES = "image/jpeg,image/png,image/webp"

/** The hint shown under each overlay's Choose file box. */
export const IMAGE_HINT = "JPG, PNG or WebP, max 2 MB"

export const IMAGE_TYPE_MESSAGE = "Image must be a JPG, PNG or WebP file"
export const IMAGE_SIZE_MESSAGE = "Image must be 2 MB or smaller"

/** The longest side, in pixels, an image is shrunk to before upload. */
const UPLOAD_MAX_SIDE = 1200

/** The WebP quality used when shrinking an image before upload. */
const UPLOAD_QUALITY = 0.85

/** The quality ImageKit encodes thumbnails at. */
const THUMBNAIL_QUALITY = 80

/**
 * Check a picked file before it's used. Returns the message to show, or
 * null when the file is fine. The size is checked on the picked file, so
 * the "max 2 MB" hint and the behavior always agree.
 */
export const validateImageFile = (file: File): string | null => {
  if (!ACCEPTED_IMAGE_TYPES.split(",").includes(file.type)) return IMAGE_TYPE_MESSAGE
  if (file.size > IMAGE_MAX_BYTES) return IMAGE_SIZE_MESSAGE
  return null
}

/**
 * How a resized image fits its box: "cover" fills it and crops the edges,
 * like object-cover; "contain" fits inside it, like object-contain.
 */
export type ImageFit = "cover" | "contain"

const isImageKitUrl = (url: string) => {
  try {
    return new URL(url).hostname === "ik.imagekit.io"
  } catch {
    return false
  }
}

/**
 * The URL of an ImageKit image resized to width × height CSS pixels.
 * Other URLs, such as blob: previews, are returned unchanged.
 */
export const imageKitUrl = (url: string, width: number, height: number, fit: ImageFit = "cover") => {
  if (!isImageKitUrl(url)) return url

  const transformation = [`w-${Math.round(width)}`, `h-${Math.round(height)}`, `q-${THUMBNAIL_QUALITY}`]
  if (fit === "contain") transformation.push("c-at_max")

  return `${url}${url.includes("?") ? "&" : "?"}tr=${transformation.join(",")}`
}

/**
 * A srcSet with 1× and 2× versions, so high-density screens get a sharp
 * image and others don't download more than they show. Undefined for URLs
 * that aren't on ImageKit.
 */
export const imageKitSrcSet = (url: string, width: number, height: number, fit: ImageFit = "cover") => {
  if (!isImageKitUrl(url)) return undefined

  return `${imageKitUrl(url, width, height, fit)} 1x, ${imageKitUrl(url, width * 2, height * 2, fit)} 2x`
}

const canvasToBlob = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))

/**
 * Shrink an image before upload: the longest side becomes at most 1200
 * pixels and it's saved as WebP. A 3–5 MB phone photo usually ends up
 * around 100–300 KB, so uploads are faster and ImageKit stores less.
 *
 * The original file is returned when the browser can't do this, when the
 * result wouldn't be WebP, or when it wouldn't be smaller.
 */
export const prepareImageForUpload = async (file: File): Promise<File> => {
  if (typeof createImageBitmap !== "function") return file

  let bitmap: ImageBitmap | null = null
  try {
    bitmap = await createImageBitmap(file)
    const scale = Math.min(1, UPLOAD_MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))

    const context = canvas.getContext("2d")
    if (!context) return file
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

    const blob = await canvasToBlob(canvas, "image/webp", UPLOAD_QUALITY)
    if (!blob || blob.type !== "image/webp" || blob.size >= file.size) return file

    const name = file.name.replace(/\.[^.]+$/, "") || "image"
    return new File([blob], `${name}.webp`, { type: "image/webp" })
  } catch {
    return file
  } finally {
    bitmap?.close()
  }
}
