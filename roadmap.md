# Roadmap

- [x] Keep only the tap-to-speak, stop, translate, and automatic playback flow.
- [x] Show the exact Standard Bangla message and dialect choices only when needed.
- [x] Automatically play translated speech in its selected destination language and add a compact replay control.
- [x] Add a discreet support link with a manual bKash example-number dialog.
- [x] Add a reduced-motion-aware, Bengali-script introduction above the microphone.
- [x] Match the introduction profile icon to the supplied silhouette while animating only its echoes.
- [x] Keep the phrase upright during its fade transition.
- [ ] Benchmark the main voice-to-translation flow and identify measurable bottlenecks before optimizing.
- [ ] Review code for safely removable dead code without changing user-visible behavior.
- [ ] Trace previously fixed bugs and add property-based tests where the original issue defines a general invariant.
- [ ] Inventory key app invariants and test them; record any counterexamples and their impact.
- [ ] Verify live microphone transcription and playback with real speech on a device; the preview test uses a simulated microphone.