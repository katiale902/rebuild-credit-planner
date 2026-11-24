const test = require("node:test");
const assert = require("node:assert/strict");
const {
  MAX_DOCUMENT_BYTES,
  MAX_EXTRACTED_CHARS,
  createPdfTextExtractor,
  createOcrAdapter
} = require("../document-extraction.js");

test("PDF adapter interface preserves page-level source references", async () => {
  const extract = createPdfTextExtractor(async () => [
    { page: 1, text: "Synthetic report page one" },
    { page: 2, text: "Synthetic report page two" }
  ]);
  const pages = await extract(new Uint8Array([1, 2, 3]), "synthetic-pdf");
  assert.equal(pages.length, 2);
  assert.equal(pages[1].sourceReference.page, 2);
  assert.equal(pages[1].sourceReference.documentId, "synthetic-pdf");
  assert.equal(pages[0].sourceReference.excerpt, "Synthetic report page one");
});

test("OCR adapter is an injected future interface and does not invent scanned text", async () => {
  const ocr = createOcrAdapter(async () => [{ text: "Fictional OCR output" }]);
  const pages = await ocr(new Uint8Array([9]), "synthetic-scan");
  assert.equal(pages[0].text, "Fictional OCR output");
  assert.equal(pages[0].sourceReference.page, 1);
});

test("untrusted page content is returned as data without interpretation", async () => {
  const hostileText = '<script>window.__documentContentExecuted = true</script>';
  const extract = createPdfTextExtractor(async () => [{ text: hostileText }]);
  const pages = await extract(new Uint8Array([1]), "synthetic-hostile-content");
  assert.equal(pages[0].text, hostileText);
  assert.equal(pages[0].sourceReference.excerpt, hostileText);
});

test("extraction limits reject oversized input, page counts, and output", async () => {
  const extract = createPdfTextExtractor(async () => [{ text: "text" }]);
  await assert.rejects(
    extract(new Uint8Array(MAX_DOCUMENT_BYTES + 1), "large"),
    /10 MB processing limit/
  );
  const tooManyPages = createPdfTextExtractor(async () =>
    Array.from({ length: 51 }, () => ({ text: "page" }))
  );
  await assert.rejects(tooManyPages(new Uint8Array([1]), "pages"), /invalid page count/);
  const tooMuchText = createOcrAdapter(async () => [{ text: "x".repeat(MAX_EXTRACTED_CHARS + 1) }]);
  await assert.rejects(tooMuchText(new Uint8Array([1]), "text"), /250,000 character/);
});

test("invalid references, malformed pages, and adapter failures are surfaced", async () => {
  const invalidRef = createPdfTextExtractor(async () => [{ text: "fixture" }]);
  await assert.rejects(invalidRef(new Uint8Array([1]), "../path"), /reference is invalid/);
  const malformed = createOcrAdapter(async () => [{ page: 2, text: "wrong page" }]);
  await assert.rejects(malformed(new Uint8Array([1]), "fixture"), /invalid page record/);
  const failing = createPdfTextExtractor(async () => {
    throw new Error("Synthetic parser failure");
  });
  await assert.rejects(failing(new Uint8Array([1]), "fixture"), /Synthetic parser failure/);
});
