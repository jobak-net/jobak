/**
 * Copies `text`, and says whether it worked. Never throws: on a plain-http
 * page (Jobak on a LAN in local mode) the browser has no clipboard API, and a
 * browser may refuse it; the caller then leaves the text to select by hand.
 */
export async function copyText(
  text: string,
  clipboard: Pick<Clipboard, "writeText"> | undefined = globalThis.navigator?.clipboard,
): Promise<boolean> {
  if (!clipboard) return false;
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
