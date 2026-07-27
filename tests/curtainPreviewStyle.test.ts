import { describe, expect, it } from "vitest";
import { curtainPreviewLayerClasses } from "../src/shared/curtainPreviewStyle";

describe("curtain preview style", () => {
  it("keeps the video poster clear when blurred curtain mode is selected", () => {
    const classes = curtainPreviewLayerClasses("blur");

    expect(classes.curtain).toContain("is-blurred");
    expect(classes.video).not.toContain("is-blurred");
  });
});
