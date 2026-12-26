// Letters of any language, also when their accent is a separate character. The
// name can hold an apostrophe but not start with one, so quotes stay outside.
const EMAIL =
  /[\p{L}\p{M}\p{N}_.%+-][\p{L}\p{M}\p{N}_.%+'’-]*@[\p{L}\p{M}\p{N}_-]+(?:\.[\p{L}\p{M}\p{N}_-]+)+/gu;

/** Openings are stored without the contact data some companies put in the text. */
export function removeEmails(text: string): string {
  return text.replace(EMAIL, '[email]');
}
