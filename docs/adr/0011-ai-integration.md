# ADR-0011: No AI in the MVP; a later opt-in certificate pre-fill only

- Status: **accepted** (2026-12-08) — confirmed by the author at the architecture gate
- Deciders: author (at the architecture gate), idea-architect

## Context

Zdravka handles health data of minors, a special category under GDPR, and
works offline, where no model is reachable anyway. Its value does not depend
on AI. Adding AI to the core flow would send children's health data to another
processor, add cost and a new attack surface (prompt injection through
documents and parent free text), and draw closer scrutiny under App Store
guideline 1.4.1 — without helping the medic do the job at camp.

## Decision

- **No AI calls in the MVP**, no Anthropic key in this project, no AI Gateway.
- *Later*, behind an explicit per-camp opt-in that is off by default: Claude
  vision proposes allergies and medicines from a photographed health
  certificate, shown as suggestions that the medic must confirm field by field
  (never written automatically). It would run server-side (`@anthropic-ai/sdk`,
  structured outputs, a current Claude model), through AI Gateway, on
  demo data only, with the parent's free text treated as untrusted input
  (OWASP LLM01 prompt injection, LLM02 sensitive information disclosure) and a
  per-camp token budget. A new ADR and threat-model update are required before
  building it.

## Consequences

- No chat or AI features in the MVP; the backend is the API and the database.
- No AI cost, no AI data-processing disclosure in the privacy policy.

## Links

- [App Review Guidelines 1.4.1, 5.1.3](https://developer.apple.com/app-store/review/guidelines/)
