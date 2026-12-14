/** Typed signatures on Search Urgency and Search Scenarios PDFs (#70). Pure: no I/O. */

/** "/S/ name", or blank when there is no name (a blank line to sign by hand). */
export function typedSignature(name: string): string {
    const t = name.trim();
    if (!t) return '';
    return /^\/s\//i.test(t) ? t : `/S/ ${t}`;
}

/**
 * The signature after "Prepared by" changes: it follows the name while it still
 * holds the automatic value, and is left alone once typed over or cleared.
 */
export function followSignature(signature: string, oldName: string, newName: string): string {
    return signature === typedSignature(oldName) ? typedSignature(newName) : signature;
}
