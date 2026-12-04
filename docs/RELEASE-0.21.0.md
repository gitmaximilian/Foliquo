# Foliquo Community v0.21.0

Fewer interruptions in simple mode, an optional original check and downloads named after the document and its person.

## Questions

- Simple mode has one question round per document. Once you answer it, no new questions follow. Later steps decide on their own instead of opening a new round.
- Unclear places get an illegible note, names use the suggested or usual spelling, and conflicting saved rules, patterns or glossary entries use the first choice offered. Missing required template fields stay empty.
- Each of these decisions is marked as made without asking, so the review can point at it. Answers you gave are never replaced.
- The limit of three questions now also applies to short documents.
- Professional mode asks as before.

## Download

- Files are named after the document type in the target language and the document's main person: `Geburtsurkunde_Max-Mustermann.pdf`, `Birth-Certificate_Max-Mustermann.pdf`, `شهادة-ميلاد_Max-Mustermann.pdf`. This works for all seven target languages.
- The main person is the holder, or the child on a birth certificate, never the parents, the registrar or witnesses. Without a recognised name, only the document type is used.
- PDF, Word, ZIP and text exports use the same name, and so do the PDF and Word inside the ZIP. Umlauts and Arabic script stay in the name; older browsers get a plain ASCII name.
- Simple mode downloads at once and hides the original-check guidance.
- In professional mode, "Download this version" is available immediately. "I reviewed this version against the original" is an optional note.
- Certified translations still need the explicit confirmation before download.
- The Windows desktop app saved downloads under a temporary name such as `61cb90db-….tmp`. Desktop downloads now come from a one-time local address that carries the real name, so the save dialog offers `Geburtsurkunde_Max-Mustermann.zip`. The address works once, only in the same session, and the temporary copy is deleted afterwards.

## Practical limits

Model output, OCR, notes and reconstructed layouts still require review. Decisions made without asking are marked, not hidden. Foliquo never sets a seal or signature and does not certify.
