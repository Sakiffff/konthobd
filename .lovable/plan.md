# Performance, Cleanup, and Correctness Audit

## Goal

Improve measurable performance and confidence in the existing translator without changing its user-facing flow or deleting code based on an arbitrary percentage.

## Work

1. **Measure the critical flow.** Capture page-load and voice-to-result timing, separating browser work from transcription, translation, and speech generation where the existing signals allow. Optimize only measured bottlenecks and report the before/after numbers. A 100× improvement cannot be promised before establishing a baseline; external model and microphone latency are not fully controllable.
2. **Clean up safely.** Trace imports, route references, and package usage. Remove only project-owned code proven unreachable, then run the checks that could catch broken imports or behavior. Do not remove generated files, framework plumbing, or code merely to reach “half.”
3. **Recover bug history.** Review available project commits and accessible conversation history. Add focused regression tests for reproducible fixes, and property-based tests for general rules over pure functions where varying inputs can expose counterexamples. Do not claim to cover unavailable history or turn visual/provider-specific incidents into misleading properties.
4. **Review invariants.** Inventory concrete contracts such as input limits, supported dialect IDs, the Standard Bangla choice-before-audio flow, and selected-language speech output. Test the properties and report counterexamples. Use formal proof only where a precise specification and suitable method exist; browser, device, and external-provider behavior cannot be exhaustively proven from this codebase.
5. **Verify.** Run affected tests, the full existing test suite if practical, the preview build, and the translator flow in a browser. Keep live microphone/provider checks clearly labeled if they cannot be exercised in this environment.

## Technical details

- Keep the existing Vitest setup; add a property-testing dependency only if the audit identifies useful general properties that cannot be expressed clearly with existing tools.
- Preserve the voice-first screen, audio privacy boundaries, and generated-code protections.
- “100× faster” and “delete half” are not acceptance targets without a measured baseline and a safe dependency/use graph; the deliverable is measured improvement and verified, behavior-preserving cleanup.