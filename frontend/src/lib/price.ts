// Plain digits, or digits grouped in threes by dots
const WHOLE_NUMBER_PATTERN = /^\d{1,3}(\.\d{3})*$|^\d+$/;

/**
 * Parse a price entered in Indonesian number format.
 * Dots are thousands separators and commas are decimal separators.
 */
export const parsePrice = (text: string): number | null => {
  const normalized = text
    .trim()
    .replace(/^rp\.?\s*/i, "")
    .replace(/\s/g, "");

  if (!normalized) return null;

  let numericString: string;

  if (normalized.includes(",")) {
    const lastCommaIndex = normalized.lastIndexOf(",");
    const wholePart = normalized.slice(0, lastCommaIndex);
    const decimalPart = normalized.slice(lastCommaIndex + 1);

    if (!WHOLE_NUMBER_PATTERN.test(wholePart) || !/^\d{1,2}$/.test(decimalPart)) {
      return null;
    }

    numericString = `${wholePart.replace(/\./g, "")}.${decimalPart}`;
  } else {
    if (!WHOLE_NUMBER_PATTERN.test(normalized)) {
      return null;
    }

    numericString = normalized.replace(/\./g, "");
  }

  const result = Number(numericString);

  return Number.isFinite(result) && result > 0 ? result : null;
};

/**
 * Format a numeric price for an Indonesian-format input field.
 */
export const formatPriceInput = (value: number): string =>
  value.toLocaleString("id-ID", { maximumFractionDigits: 2 });