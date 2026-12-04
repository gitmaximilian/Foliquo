# Foliquo Community v0.21.1

Fixes from user feedback: swapped languages can be corrected, and the translation PDF shows in the review again.

## Swapped languages

- If the document is already in the chosen target language, Foliquo asks one question: "Were the languages swapped?"
- "Use suggestion" swaps the languages. You can also name the target language in your own words ("into German", "ins Deutsche", "إلى الألمانية"), or answer "No" to keep the setting.
- The answer really changes the job's source and target language. Before, the model only asked in free text, and an answer such as "translate into German" could not change the target language.
- This question does not count as the simple-mode question round, so later questions about the document still come.

## Review

- The translation PDF in the review step stayed empty or showed "This page could not be displayed" on older engines. These included older Safari/WKWebView versions used by the macOS desktop app, and older Chromium browsers. The preview now uses the compatible build of the PDF renderer, so it works there too.

## Practical limits

Model output, OCR, notes and reconstructed layouts still require review. Foliquo never sets a seal or signature and does not certify.
