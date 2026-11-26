# Murmur prototype

## What to build
- Replace the placeholder home screen with a mobile-first, high-contrast clinic intake experience for patients and family helpers.
- Provide 11 selectable language packs (Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Urdu, and English), with fixed question text and coded answer concepts kept separate from UI logic.
- Implement the patient flow: role and demographics, one free-response complaint, short follow-up questions, answer confirmation, ambiguity clarification, read-back correction, and staff handover. Support speech input/output when the browser provides it, with large tap alternatives and visible captions.
- Add code-based red-flag detection and staff-facing indicators; patient-facing text only directs urgent cases to staff. Do not diagnose, prescribe, reassure, call external AI, or persist session data.
- Include the three scripted patient demos, plus a doctor summary view with English and one alternate language.

## How
- Use focused source modules for language data, coded safety rules, intake state, and the UI; keep packs data-only JSON.
- Use the existing design tokens and button components; make tap targets and type comfortable on small screens.
- Add focused tests for the coded red-flag rules and confirm the existing `/` route remains valid.

## Technical details
- Browser speech recognition/synthesis are capability-dependent; when unavailable, keep the same flow usable with tap choices and show the recognition limitation.
- Use in-memory state only. This is a prototype, not a clinical production system or verified medical device.
