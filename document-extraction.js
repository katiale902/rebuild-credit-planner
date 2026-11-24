"use strict";

(() => {
  const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
  const MAX_PAGES = 50;
  const MAX_EXTRACTED_CHARS = 250000;

  function byteLength(documentBytes) {
    if (documentBytes instanceof ArrayBuffer) return documentBytes.byteLength;
    if (ArrayBuffer.isView(documentBytes)) return documentBytes.byteLength;
    return null;
  }

  function createExtractor(extractPages, label) {
    if (typeof extractPages !== "function") {
      throw new Error(`${label} adapter requires an extraction function.`);
    }
    return async (documentBytes, documentId) => {
      const size = byteLength(documentBytes);
      if (size === null || size === 0 || size > MAX_DOCUMENT_BYTES) {
        throw new Error("Document bytes are invalid or exceed the 10 MB processing limit.");
      }
      if (typeof documentId !== "string" || !/^[a-zA-Z0-9._-]{1,80}$/.test(documentId)) {
        throw new Error("Document reference is invalid.");
      }
      const pages = await extractPages(documentBytes);
      if (!Array.isArray(pages) || pages.length === 0 || pages.length > MAX_PAGES) {
        throw new Error("Document extraction returned an invalid page count.");
      }
      let totalChars = 0;
      return pages.map((page, index) => {
        if (!page || typeof page.text !== "string" ||
            (page.page !== undefined && page.page !== index + 1)) {
          throw new Error("Document extraction returned an invalid page record.");
        }
        totalChars += page.text.length;
        if (totalChars > MAX_EXTRACTED_CHARS) {
          throw new Error("Extracted text exceeds the 250,000 character processing limit.");
        }
        return {
          page: index + 1,
          text: page.text,
          sourceReference: {
            documentId,
            fieldPath: `$.pages[${index + 1}]`,
            page: index + 1,
            line: null,
            excerpt: page.text.slice(0, 180) || null
          }
        };
      });
    };
  }

  function createPdfTextExtractor(extractPages) {
    return createExtractor(extractPages, "PDF text");
  }

  function createOcrAdapter(recognizePages) {
    return createExtractor(recognizePages, "OCR");
  }

  const api = {
    MAX_DOCUMENT_BYTES,
    MAX_PAGES,
    MAX_EXTRACTED_CHARS,
    createPdfTextExtractor,
    createOcrAdapter
  };
  globalThis.CreditDocumentExtraction = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
