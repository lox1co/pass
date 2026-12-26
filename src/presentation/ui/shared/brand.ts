import type { CSSProperties } from "react";

type Rgb = readonly [number, number, number];

const INK = "#17201c";
const PAPER = "#ffffff";
const AA_CONTRAST = 4.5;

const parse = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;

const luminance = (hex: string): number => {
  const [r, g, b] = parse(hex).map((value) => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrast = (a: string, b: string): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
};

export const inkOn = (background: string): string =>
  contrast(background, PAPER) >= contrast(background, INK) ? PAPER : INK;

export const readableOn = (color: string, background: string): string => {
  let candidate = color;
  for (let step = 0; step < 20 && contrast(candidate, background) < AA_CONTRAST; step += 1) {
    candidate = `#${parse(candidate)
      .map((value) => Math.round(value * 0.88).toString(16).padStart(2, "0"))
      .join("")}`;
  }
  return candidate;
};

export const brandStyle = (color: string): CSSProperties =>
  ({
    "--brand": color,
    "--on-brand": inkOn(color),
    "--brand-text": readableOn(color, "#f1f4f2"),
  }) as CSSProperties;
