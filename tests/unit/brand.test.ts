import { describe, expect, it } from "vitest";
import { contrast, inkOn, readableOn } from "@/presentation/ui/shared/brand";

describe("contraste de la marca", () => {
  it.each(["#c8452d", "#f2c14e", "#ffffff", "#000000", "#00ff00", "#808080"])("mantiene legible %s", (color) => {
    expect(contrast(color, inkOn(color))).toBeGreaterThanOrEqual(4);
    expect(contrast(readableOn(color, "#f1f4f2"), "#f1f4f2")).toBeGreaterThanOrEqual(4.5);
  });
});
