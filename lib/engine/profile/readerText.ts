// Cleaning for text a reader typed, before any model reads it (decision 10.5). Two jobs:
//
// 1. Remove characters a person can't see. Zero-width characters, text-direction controls,
//    Unicode "tag" characters and the extra variation selectors can carry hidden instructions
//    that a model reads but a person reviewing the text never sees (a known prompt-injection
//    trick). Ordinary emoji keep their look: the common variation selectors (U+FE00–U+FE0F)
//    stay; joined emoji (a family, a flag sequence) may come apart into their single emoji,
//    which keeps the meaning. Visible words are never changed.
// 2. Make the text safe to send: a lone half of a surrogate pair (possible in JSON, invalid as
//    text) becomes the replacement character instead of breaking the request to the model.
//
// Whitespace is left for the callers, which already fold it.
// \p{Cf}: format characters (zero-width, direction controls, tags). E0100–E01EF: the extra
// variation selectors. The rest: control characters other than tab and line breaks.
const INVISIBLE = /[\p{Cf}\u{E0100}-\u{E01EF}\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/gu;

export function cleanReaderText(s: string): string {
  return s.toWellFormed().normalize("NFC").replace(INVISIBLE, "");
}

// The legacy paragraph's ceiling (baseline review #3). The longest eval paragraph is 479
// characters; 600 leaves room without letting a request carry an essay.
export const LEGACY_PARAGRAPH_CHARS = 600;
