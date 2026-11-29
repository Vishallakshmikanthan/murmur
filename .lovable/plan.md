# Murmur complete feature blueprint

## What to build
- Complete the existing mobile-first clinic intake prototype against the uploaded blueprint, keeping all session data in memory and all safety decisions deterministic and code-based.
- Finish patient voice/tap interaction: one central voice control, live captions and clear listening states, multilingual language choice and switching, natural multi-answer capture with confirmation, speaker handoff, retry/fallback ladder, and simulated voice assistance where browser speech is unavailable.
- Support the 11 JSON language packs, mixed-language inputs, number/duration normalization, ambiguity clarification, high-risk confirmations, conditional pediatric/pregnancy prompts, and unsupported-dialect pictogram mode with an interpreter-needed handoff.
- Complete read-back correction, accessible body-map input, urgent staff escalation, a clean new-patient reset, and a waiting-room QR/ABHA-style prototype entry point that clearly does not claim a live ABDM connection.
- Complete the clinician summary with provenance, pinned red flags and timestamps, translation/language switching, unclear items, live split-view synchronization, print, copy, and structured JSON/FHIR export.
- Add offline-ready app-shell support and verify behavior without storing audio or patient sessions.

## How
- Preserve language-specific content and term mappings in data-only JSON packs; run the shared safety engine only on canonical concepts.
- Extend the existing intake state and UI in focused modules, preserving existing route structure and design tokens.
- Use browser capabilities when present and explicit, usable fallbacks otherwise; do not call external AI or claim production clinical/ABDM/EMR connectivity.
- Add tests for multi-slot extraction, coded red flags, conditional questions, reset privacy, and export structure; run the relevant tests and verify the live preview end-to-end.

## Technical details
- Prototype persistence remains in memory only; use `BroadcastChannel` for same-origin split-view updates.
- FHIR export is a local structured copy/download for handoff, not a connection to an EMR.
- QR/ABHA-style onboarding is a clearly labeled local demonstration until a verified clinic integration is supplied.
- Service worker and manifest provide a static offline shell; language packs remain local project assets.