# Local Web Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the confirmed local Web improvements: faster export controls, brighter readable highlight, drag-and-drop import, automatic measure-box recognition for clean scanned scores, curtain effect preview, clearer export viewing, and score import fit-to-page behavior.

**Architecture:** Keep the current React + Express structure. Add pure shared modules for layout, score recognition, and file classification so behavior can be tested without browser automation. Wire those modules into the existing single-page UI and backend export path.

**Tech Stack:** React, Vite, TypeScript, Express, FFmpeg, Vitest.

---

### Task 1: Export Width Presets

**Files:**
- Modify: `src/shared/exportSettings.ts`
- Modify: `src/shared/types.ts`
- Modify: `server/exportFilter.ts`
- Test: `tests/exportSettings.test.ts`
- Test: `tests/exportFilter.test.ts`

- [ ] Add `exportWidth` values `720`, `1080`, and `1440`, with default `1080`.
- [ ] Ensure FFmpeg layout uses the selected width instead of original score image width.
- [ ] Add tests proving default width is `1080` and filter output changes for `720` and `1440`.

### Task 2: Curtain Effect Preview Model

**Files:**
- Create: `src/shared/exportPreview.ts`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Test: `tests/exportPreview.test.ts`

- [ ] Add a pure layout function that returns score/video/curtain rectangles for a preview thumbnail.
- [ ] Render a small “幕布效果预览” under the curtain picker.
- [ ] Keep the real exported mp4 viewer near the export button and label it “查看成片”.

### Task 3: Drag-and-Drop Import

**Files:**
- Create: `src/shared/importFiles.ts`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Test: `tests/importFiles.test.ts`

- [ ] Classify dropped files into score images, mp4 video, and unsupported files.
- [ ] Support multi-image drop and one mp4 drop.
- [ ] Show a clear unsupported-file message.

### Task 4: Score Import Fit-To-Page

**Files:**
- Create: `src/shared/scoreViewport.ts`
- Modify: `src/App.tsx`
- Test: `tests/scoreViewport.test.ts`

- [ ] Compute initial zoom once when score pages are imported.
- [ ] Fit the full current page into the score editor viewport and center it.
- [ ] Preserve user zoom when switching pages.

### Task 5: Automatic Measure Recognition

**Files:**
- Create: `src/shared/measureRecognition.ts`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Test: `tests/measureRecognition.test.ts`

- [ ] Analyze clean scanned score image pixels.
- [ ] Detect staff/system vertical range.
- [ ] Detect vertical barlines.
- [ ] Generate formal measure boxes directly from adjacent barlines.
- [ ] If current page already has boxes, ask whether to replace; yes replaces only current page, no changes nothing.

### Task 6: Highlight Styling

**Files:**
- Modify: `src/styles.css`
- Modify: `server/exportFilter.ts`
- Test: `tests/exportFilter.test.ts`

- [ ] Use a brighter shallow yellow highlighter style.
- [ ] Keep border and fill in the same yellow family.
- [ ] Avoid dark overlays that cover score text.

### Task 7: Verification

**Files:**
- Verify all touched files.

- [ ] Run `npm test`.
- [ ] Run `npm run build`.
- [ ] Start local server.
- [ ] Verify `http://127.0.0.1:4177/api/health`.
