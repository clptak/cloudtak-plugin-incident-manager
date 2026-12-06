/**
 * A bundle carries the PDF templates as data: URLs, which CloudTAK's production
 * Content-Security-Policy does not let fetch() read. Decode them instead.
 */
export function assetFetch(url: string, init?: RequestInit): Promise<Response> {
    const match = /^data:([^;,]*);base64,(.*)$/s.exec(url);
    if (!match) return fetch(url, init);
    const bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
    return Promise.resolve(new Response(bytes, { headers: { 'Content-Type': match[1] } }));
}
