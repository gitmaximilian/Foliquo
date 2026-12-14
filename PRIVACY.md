# Foliquo Privacy Policy

Last updated: 2026-12-14. Applies to Foliquo Community (all versions, Windows, macOS, Linux, browser/CLI).

Foliquo is a local-first application published by Maximilian Auer (<https://maximilianauer.at/>). The publisher does not operate a Foliquo account service, cloud backend, or analytics service. Foliquo does not send documents, settings, or credentials to the publisher.

## 1. Summary

- Your jobs, documents, preferences, and AI provider credentials are stored **only on your own computer**, in an encrypted local workspace.
- Document content leaves your computer **only** when you start a model-backed task and have selected an AI provider (ChatGPT/OpenAI, Anthropic Claude, or DeepSeek). It is then sent directly from your computer to that provider.
- Foliquo contains **no telemetry, analytics, advertising, or crash-reporting** that reports to the publisher.
- Update checks contact GitHub only and contain no documents, settings, or credentials.

## 2. Data stored locally

Foliquo stores the following in a per-user data directory on your device (see `foliquo data-dir` and [docs/BROWSER-SETUP.md](docs/BROWSER-SETUP.md)):

- translation jobs, source documents, recognized text, translations, and review/export history;
- preferences, glossaries, personal rules, and the local search index;
- AI provider credentials (API keys or ChatGPT sign-in tokens).

This data is encrypted in the local workspace; the key is a local file (`workspace.key`) in the same per-user directory. The local service listens only on loopback (`127.0.0.1`) and is not reachable from other devices. Backups created by Foliquo omit provider credentials.

The publisher cannot access this data.

## 3. Data sent to AI providers

Foliquo supports these third-party providers. You choose which one to connect; none is used unless you connect it.

| Provider | Endpoints contacted | Sent |
| --- | --- | --- |
| ChatGPT / OpenAI | `auth.openai.com`, `api.openai.com` | Sign-in/authorization data; document content and instructions for tasks you start |
| Anthropic Claude | `api.anthropic.com` | API key; document content and instructions for tasks you start |
| DeepSeek | `api.deepseek.com` | API key; document content and instructions for tasks you start |

Document content (for example source text, page images, clarification questions, or text to revise) is transmitted to the selected provider only when you ask Foliquo to process a job, answer a clarification, or revise text. A connectivity check contacts provider endpoints without uploading documents.

These providers act as independent third parties/subprocessors under **their own** terms and privacy policies, including their retention, training, and data-location practices. The publisher has no control over, and receives no copy of, data you send to them. Check the selected provider's current terms before using real or sensitive documents. If your documents contain personal data of others, you are responsible for having a lawful basis to send it to the provider you choose.

## 4. Credential handling

API keys and sign-in tokens are stored only in the encrypted local workspace. They are never returned to the browser interface, never sent to the publisher, and are used only to authenticate requests to the provider they belong to. Removing a connection in Foliquo's **AI** dialog deletes the stored credential from the local workspace. Revoke API keys or ChatGPT authorization with the provider as well if you want them invalidated.

## 5. Updates and network requests

- **Update check:** Foliquo requests public release metadata from `api.github.com` (latest release of `gitmaximilian/Foliquo`). Desktop apps for Windows and macOS also fetch `github.com/gitmaximilian/Foliquo/releases/latest/download/latest.json` and, if you choose **Update now**, download a signed update package from GitHub. As with any web request, GitHub receives your IP address and standard request headers (including a `Foliquo-update-check` user agent) and processes them under [GitHub's privacy statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement). No documents, settings, or credentials are included.
- **Setup scripts and installers:** may download Node.js and LibreOffice from their official sources using your operating system's package manager.
- **Local logs:** diagnostics and updater logs (for example `desktop-updater.log`) are written to your device only and are not transmitted.

Foliquo makes no other outbound network requests of its own.

## 6. Retention and deletion

Because data is stored locally, you control retention. You can delete individual jobs and documents inside Foliquo. Uninstalling Foliquo does **not** erase the private data directory; to remove all documents, preferences, and credentials permanently, delete the per-user data directory (and any backups or legacy `.local` recovery copies you created) after keeping a verified backup if you need one. Data already sent to an AI provider is retained or deleted according to that provider's policy; contact the provider to exercise deletion rights.

## 7. Sharing and children

The publisher does not sell, share, or receive your data. Foliquo is not directed at children.

## 8. Your rights

Since the publisher holds no personal data from your use of Foliquo, there is nothing to access or erase on the publisher's side. For data held by AI providers or GitHub, contact them directly.

## 9. Changes

Changes to this policy are published in this file, with the "Last updated" date above and the repository history.

## 10. Contact

Questions about this policy: via <https://maximilianauer.at/> or a GitHub issue at <https://github.com/gitmaximilian/Foliquo/issues>. Do not include documents or credentials in a public issue; see [SECURITY.md](SECURITY.md) for private reporting.
