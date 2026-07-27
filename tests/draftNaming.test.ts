import { describe, expect, it } from "vitest";
import {
  draftFileName,
  draftLocationLabel,
  draftNameFromFileName,
  normalizeDraftName
} from "../src/shared/draftNaming";

describe("draft naming", () => {
  it("normalizes draft names for local json files", () => {
    expect(normalizeDraftName(" Interstellar Demo 01 ")).toBe("Interstellar_Demo_01");
    expect(normalizeDraftName("???")).toBe("untitled");
  });

  it("builds the saved draft filename and location label", () => {
    expect(draftFileName(" Interstellar Demo 01 ")).toBe("Interstellar_Demo_01.json");
    expect(draftLocationLabel(" Interstellar Demo 01 ")).toBe("workspace/projects/Interstellar_Demo_01.json");
    expect(draftNameFromFileName("Interstellar_Demo_01.json")).toBe("Interstellar_Demo_01");
  });
});
