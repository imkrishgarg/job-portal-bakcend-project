// Extracts plain text from a stored resume (PDF or DOCX) so it can be analysed.
const mammoth = require('mammoth');
const { PDFParse } = require('pdf-parse');

const MAX_CHARS = 12000; // keeps the AI request small and cheap

const clean = (t) => String(t || '').replace(/\u0000/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();

const extractText = async (buffer, mime) => {
  let text = '';
  if (mime === 'application/pdf') {
    const parser = new PDFParse({ data: new Uint8Array(buffer) });
    try {
      text = (await parser.getText()).text;
    } finally {
      await parser.destroy().catch(() => {});
    }
  } else {
    text = (await mammoth.extractRawText({ buffer })).value;
  }
  return clean(text).slice(0, MAX_CHARS);
};
module.exports = { extractText, MAX_CHARS };
