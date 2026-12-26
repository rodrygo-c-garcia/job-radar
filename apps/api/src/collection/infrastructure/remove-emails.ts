const EMAIL = /[\w.%+-]+@[\w-]+(?:\.[\w-]+)+/g;

/** Openings are stored without the contact data some companies put in the text. */
export function removeEmails(text: string): string {
  return text.replace(EMAIL, '[email]');
}
