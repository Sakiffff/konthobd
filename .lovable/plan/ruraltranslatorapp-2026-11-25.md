# RuralTranslatorApp

Build a launch-ready, mobile-first translator focused on everyday communication across Bangladesh's regional dialects.

## Product experience
- Replace the placeholder home screen with the translator as the first and primary screen.
- Support regional dialect → Standard Bangla and Standard Bangla → regional dialect, with a clear dialect selector, text entry, translation output, and useful loading, empty, and error states.
- Add voice recording and transcription for input plus spoken playback for translated text, with clear browser/device compatibility fallbacks.
- Collect optional helpful/not-helpful ratings and short notes after a translation.

## Safety and data
- Run actual translation and speech transcription on Lovable AI from server-side code; keep credentials and prompts out of the browser.
- Store feedback without the original phrase or translation. Allow anonymous submissions, but keep feedback unreadable to public visitors.
- Validate text, dialect, audio size, and feedback on the server, and add focused tests for the boundaries.

## Design and verification
- Define a distinctive, accessible color and type system in the global stylesheet and use the existing design-system controls.
- Add unique title, description, Open Graph, and Twitter metadata to the home route.
- Verify the public translator and feedback flows end-to-end, including mobile rendering and representative AI response handling.

## Technical details
- Use TanStack Start server functions for final-result translation and a bounded same-origin server route for multipart speech transcription.
- Use the workspace's authenticated, callable speech model and an available device speech voice for playback.
- Create the feedback table and its insert-only anonymous Row-Level Security policy through the managed migration tool.