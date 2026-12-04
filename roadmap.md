# Roadmap

- [x] Keep only the tap-to-speak, stop, translate, and automatic playback flow.
- [x] Show the exact Standard Bangla message and dialect choices only when needed.
- [x] Automatically play translated speech in its selected destination language and add a compact replay control.
- [x] Add a discreet support link with a manual bKash example-number dialog.
- [x] Add a reduced-motion-aware, Bengali-script introduction above the microphone.
- [x] Match the introduction profile icon to the supplied silhouette while animating only its echoes.
- [x] Keep the phrase upright during its fade transition.
- [ ] Validate and normalize the five requested dialect datasets, preserving source and license attribution.
- [ ] Add pgvector-backed translation examples and semantic retrieval without storing user phrases.
- [ ] Add Chakma in Bengali script across dialect selection, validation, translation, and spoken playback.
- [ ] Import aligned examples, embed them with the current workspace embedding model, and connect retrieval to translation prompts.
- [ ] Add focused tests for dataset cleaning, Chakma support, RAG retrieval, and no-example fallback.
- [ ] Verify the complete voice flow, mobile layout, and current preview diagnostics.
- [x] Measure local preview startup and WAV stop-time work; separate live-provider latency from app-controlled time.
- [x] Remove confirmed-unreferenced helpers and legacy request code; share bounded request-body reading.
- [x] Add property tests for reusable rules and regression tests for dialect playback and microphone cleanup.
- [x] Test key input, output, audio, provider-block, and recording-lifecycle invariants; fix discovered counterexamples.
- [ ] Verify live microphone transcription and playback with real speech on a device; the preview test uses a simulated microphone.