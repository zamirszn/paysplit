---
description: Discover a provider's real API before coding the adapter (hepaid | dojah | zeptomail)
argument-hint: <hepaid|dojah|zeptomail>
---
Provider: **$ARGUMENTS**. Follow `docs/04-PROVIDERS.md`. Fetch the live documentation (web fetch/search), answer every listed question, exercise the sandbox with real calls using credentials from env (never print them),
save sanitised fixtures under `tests/fixtures/$ARGUMENTS/`, and write `docs/provider-notes/$ARGUMENTS.md` using the template in `docs/provider-notes/README.md`.
List anything the sandbox cannot do and ask the human how to proceed. Do NOT write adapter code until the notes file is complete.
