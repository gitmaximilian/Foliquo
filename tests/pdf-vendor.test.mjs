import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// The browser preview ships pdf.js's legacy build. The modern build needs Map.prototype.getOrInsertComputed and
// other 2026 features, so older Safari/WKWebView (macOS desktop) and older Chromium showed no translation PDF.
test('The browser PDF preview uses the legacy pdf.js build of the installed version',async()=>{
 for(const [vendored,legacy]of [['pdf.mjs','pdf.min.mjs'],['pdf.worker.mjs','pdf.worker.min.mjs']]){
  // Git may check text files out with CRLF on Windows; compare the content, not the line endings.
  const read=async url=>(await readFile(url,'utf8')).replace(/\r\n/g,'\n');
  const shipped=await read(new URL(`../dist/vendor/pdfjs/${vendored}`,import.meta.url)),expected=await read(new URL(`../node_modules/pdfjs-dist/legacy/build/${legacy}`,import.meta.url));
  assert.ok(shipped===expected,`${vendored} must be pdfjs-dist/legacy/build/${legacy}`);
 }
});
