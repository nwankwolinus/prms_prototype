type Pair = { name: string; foreground: string; background: string; minimum: number };

function rgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? [...value].map((part) => part + part).join("") : value;
  return [0, 2, 4].map((offset) => Number.parseInt(full.slice(offset, offset + 2), 16) / 255) as [number, number, number];
}

function luminance(hex: string): number {
  const channels = rgb(hex).map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(foreground: string, background: string): number {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

const token = {
  ivory: "#fffaf6", white: "#ffffff", peach: "#fff0e7", sageWash: "#eef3ec",
  charcoal: "#292522", secondary: "#514a44", muted: "#625952", border: "#746c66",
  action: "#a83f22", brand: "#9f2d27", sageInk: "#3f6045", warningInk: "#704600",
  warningWash: "#fff3d6", dangerInk: "#84231f", infoWash: "#f2eee9",
};

const semanticPairs: Pair[] = [
  ...["ivory", "white", "peach", "sageWash"].map((surface) => ({ name: `primary text on ${surface}`, foreground: token.charcoal, background: token[surface as keyof typeof token], minimum: 4.5 })),
  ...["ivory", "white", "peach", "sageWash"].map((surface) => ({ name: `secondary text on ${surface}`, foreground: token.secondary, background: token[surface as keyof typeof token], minimum: 4.5 })),
  { name: "muted text on white", foreground: token.muted, background: token.white, minimum: 4.5 },
  { name: "action text on action fill", foreground: token.white, background: token.action, minimum: 4.5 },
  { name: "success status", foreground: token.sageInk, background: token.sageWash, minimum: 4.5 },
  { name: "warning status", foreground: token.warningInk, background: token.warningWash, minimum: 4.5 },
  { name: "danger status", foreground: token.dangerInk, background: token.peach, minimum: 4.5 },
  { name: "info status", foreground: token.secondary, background: token.infoWash, minimum: 4.5 },
  { name: "control edge on white", foreground: token.border, background: token.white, minimum: 3 },
  { name: "control edge on ivory", foreground: token.border, background: token.ivory, minimum: 3 },
  { name: "focus ring on white", foreground: token.brand, background: token.white, minimum: 3 },
  { name: "focus ring on tinted surface", foreground: token.brand, background: token.peach, minimum: 3 },
  { name: "administrator accent on role tint", foreground: "#292522", background: "#f2eee9", minimum: 3 },
  { name: "doctor accent on role tint", foreground: "#4f6c54", background: "#eef3ec", minimum: 3 },
  { name: "receptionist accent on role tint", foreground: "#d97757", background: "#fffaf6", minimum: 3 },
  { name: "pharmacist accent on role tint", foreground: "#c4512d", background: "#fbe2d6", minimum: 3 },
  { name: "laboratory technician accent on role tint", foreground: "#9f2d27", background: "#f8e8e5", minimum: 3 },
  ...["#f2eee9", "#eef3ec", "#fffaf6", "#fbe2d6", "#f8e8e5"].map((background, index) => ({
    name: `${["administrator", "doctor", "receptionist", "pharmacist", "laboratory technician"][index]} text on role tint`,
    foreground: token.charcoal,
    background,
    minimum: 4.5,
  })),
];

const warmRed = ["#fff0e7", "#fbe2d6", "#746c66", "#746c66", "#d97757", "#9f2d27", "#a83f22", "#90341e", "#572c24", "#382923", "#292522"];
const warmSage = ["#eef3ec", "#dce8dc", "#746c66", "#746c66", "#746c66", "#3f6045", "#3f6045", "#3f6045", "#334b38", "#293b2e", "#202d24"];
const warmNeutral = ["#fffaf6", "#f2eee9", "#746c66", "#746c66", "#746c66", "#746c66", "#625952", "#514a44", "#38322e", "#292522", "#1f1b19"];
const bridgePairs: Pair[] = [];
for (const [family, shades] of [["blue", warmRed], ["indigo", warmRed], ["sky", warmSage], ["cyan", warmSage], ["teal", warmSage], ["slate", warmNeutral], ["gray", warmNeutral]] as const) {
  for (const [index, shade] of shades.entries()) {
    const step = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950][index];
    if (index >= 5) {
      bridgePairs.push({ name: `${family}-${step} as text on ivory`, foreground: shade, background: token.ivory, minimum: 4.5 });
      bridgePairs.push({ name: `${family}-${step} as text on white`, foreground: shade, background: token.white, minimum: 4.5 });
    }
    if (index >= 2 && index <= 9) {
      bridgePairs.push({ name: `${family}-${step} as control edge on white`, foreground: shade, background: token.white, minimum: 3 });
    }
  }
}

const failures: string[] = [];
for (const pair of [...semanticPairs, ...bridgePairs]) {
  const ratio = contrast(pair.foreground, pair.background);
  const result = `${pair.name}: ${ratio.toFixed(2)}:1 (min ${pair.minimum}:1)`;
  console.log(`${ratio >= pair.minimum ? "PASS" : "FAIL"} ${result}`);
  if (ratio < pair.minimum) failures.push(result);
}
console.log(`Checked ${semanticPairs.length} semantic pairs and ${bridgePairs.length} bridge pairs.`);
if (failures.length) process.exitCode = 1;
