/** The server accepts five whole and four fractional digits. One last-place unit is exactly 1 m². */
export function squareMetres(text: string) {
  const latin = text.trim().replace(/[०-९]/g, c => String(c.charCodeAt(0) - 0x0966));
  if (!/^\d{1,5}(\.\d{1,4})?$/.test(latin)) return NaN;
  const [whole, fraction = ""] = latin.split(".");
  return Number(whole) * 10000 + Number(fraction.padEnd(4, "0"));
}

export function hectares(metres: number) {
  const whole = Math.trunc(metres / 10000);
  const fraction = String(metres % 10000).padStart(4, "0");
  return whole + "." + fraction.slice(0, 2) + fraction.slice(2).replace(/0+$/, "");
}

export function difference(original: string, observed: string) {
  const metres = squareMetres(observed) - squareMetres(original);
  if (!Number.isFinite(metres)) return null;
  const sign = metres > 0 ? "+" : metres < 0 ? "−" : "";
  return {
    metres,
    ha: sign + hectares(Math.abs(metres)),
    equivalent: sign + Math.abs(metres).toLocaleString("en-IN") + " m²",
  };
}
