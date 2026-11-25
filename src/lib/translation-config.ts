export const DIALECT_IDS = [
  "sylheti",
  "chittagonian",
  "noakhali",
  "rangpuri",
  "barishal",
  "mymensingh",
] as const;

export type DialectId = (typeof DIALECT_IDS)[number];

export const DIALECTS: ReadonlyArray<{ id: DialectId; english: string; bangla: string }> = [
  { id: "sylheti", english: "Sylheti", bangla: "সিলেটি" },
  { id: "chittagonian", english: "Chittagonian", bangla: "চাটগাঁইয়া" },
  { id: "noakhali", english: "Noakhali", bangla: "নোয়াখালীর ভাষা" },
  { id: "rangpuri", english: "Rangpuri", bangla: "রংপুরী" },
  { id: "barishal", english: "Barishal", bangla: "বরিশালের ভাষা" },
  { id: "mymensingh", english: "Mymensingh", bangla: "ময়মনসিংহের ভাষা" },
];

export const TRANSLATION_DIRECTIONS = ["regional_to_standard", "standard_to_regional"] as const;

export type TranslationDirection = (typeof TRANSLATION_DIRECTIONS)[number];

export const MAX_TRANSLATION_CHARACTERS = 3000;
export const MAX_FEEDBACK_NOTE_CHARACTERS = 1000;
export const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
export const MAX_AUDIO_REQUEST_BYTES = MAX_AUDIO_BYTES + 64 * 1024;