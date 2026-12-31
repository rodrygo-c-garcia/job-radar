/** The sites whose name is not their address. */
const SITE_NAMES = new Map([
  ['getonbrd.com', 'Get on Board'],
  ['himalayas.app', 'Himalayas'],
]);

/** "trabajito.com.bo", or nothing when the address is not valid. */
export function hostOf(url: string): string {
  return URL.parse(url)?.hostname.replace(/^www\./, '') ?? '';
}

export function siteName(url: string): string {
  const host = hostOf(url);
  return SITE_NAMES.get(host) ?? host;
}
