# Smart Lab Notebook

Open **My Experiments** to find saved investigations. Begin the learning cycle or change a parameter in a laboratory to start autosaving. Locking a prediction captures the baseline. Observe records engine results from the current parameters. Use **Save to notebook** to capture an explicit run; use **Save comparison** to capture both sides of a pair. Reopen the notebook record to edit observations and conclusions, select earlier evidence, or export PDF, JSON or CSV.

## Design

- `src/lib/notebook.ts` defines the versioned, Zod-validated localStorage document. Valid legacy configurations are readable without backfilling fictional history or rewriting the legacy key. Invalid records are reported rather than repaired. Saved trial data and configurations are append-only; changes from another view are checked before writing.
- `src/lib/notebookWorkflow.ts` records learning stages and complete A/B pairs; `src/lib/useNotebookDraft.ts` debounces edits and flushes pending changes on navigation. Capture uses the deterministic engine output, not animation frames. Graphs retain sampled points and gaps.
- `src/lib/notebookReflection.ts` reuses the existing Copilot when the current engine reproduces captured evidence. Historical mismatches or flagged numerical claims fall back to local guidance. Student writing is never changed by Copilot. This checkout has no learner-profile, automatic misconception detector, or semantic claim verifier; the notebook instead shows authored misconception guidance and assigns a follow-up based on the current record.
- `src/lib/notebookPdf.ts` builds paginated A4 reports with selectable text, vector plots and linear scientific equations. jsPDF is imported when the user exports a report. JSON keeps the original Unicode text; the built-in PDF font substitutes unsupported glyphs.

## Verification and limits

Run `npm test`, `npm run typecheck` and `npm run build`. Notebook suites cover migration, corruption and quota errors, append-only evidence, restoration, A/B comparisons, reflections and PDF generation. Core notebook functions do not require a live AI provider, but do require access to the application assets; this is not an offline PWA. Records are browser-local and subject to storage limits. Download reports or JSON copies before clearing browser data. Live AI writing feedback can send an excerpt to the existing configured provider.
