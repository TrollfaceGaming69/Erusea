import { Package } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { imageKitSrcSet, imageKitUrl, type ImageFit } from "../lib/image";

type InventoryImageProps = {
  /** The image URL, or "" when the category or product has none. */
  src: string;
  alt: string;
  /** The size the image is shown at, in CSS pixels; ImageKit sends this size. */
  width: number;
  height: number;
  /** "cover" crops to fill the box, "contain" shows the whole image. */
  fit?: ImageFit;
  /** The box's size and look, such as "w-14 h-14 border". */
  className?: string;
  /** The size of the Package icon shown without an image. */
  iconSize?: number;
};

/**
 * A category or product image that loads quickly:
 *
 * - ImageKit sends it at the size it's shown, with a 2x version for sharp
 *   screens, instead of the full upload.
 * - It loads lazily, only when it's about to scroll into view.
 * - A pulsing skeleton fills the box until the image has loaded, and the
 *   box keeps its size, so the page doesn't jump.
 * - Without an image, or if it fails to load, a Package icon is shown.
 */
const InventoryImage = ({
  src,
  alt,
  width,
  height,
  fit = "cover",
  className = "",
  iconSize = 24,
}: InventoryImageProps) => {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  // An image from the browser cache can finish before React listens for "load"
  useEffect(() => {
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth > 0) setLoadedSrc(src);
  }, [src]);

  if (!src || failedSrc === src) {
    return (
      <div
        aria-hidden="true"
        className={`${className} flex items-center justify-center bg-bg text-stroke`}
      >
        <Package size={iconSize} />
      </div>
    );
  }

  const isLoaded = loadedSrc === src;

  return (
    <div className={`${className} relative overflow-hidden`}>
      {!isLoaded && (
        <div
          aria-hidden="true"
          data-testid="image-skeleton"
          className="absolute inset-0 animate-pulse bg-bg"
        />
      )}
      <img
        ref={imageRef}
        src={imageKitUrl(src, width, height, fit)}
        srcSet={imageKitSrcSet(src, width, height, fit)}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoadedSrc(src)}
        onError={() => setFailedSrc(src)}
        className={`h-full w-full ${fit === "contain" ? "object-contain" : "object-cover"} transition-opacity duration-300 ${
          isLoaded ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
};

export default InventoryImage;
