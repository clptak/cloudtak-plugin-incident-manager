/**
 * Loads a PDF template from its `?url` import (#62). In a runtime bundle that
 * address is a `data:` string, which CloudTAK's production content security
 * policy does not let `fetch` read, so it is decoded here instead. Normal
 * addresses are fetched as before.
 */

/** The bytes of a `data:` address, base64 or percent-encoded. */
export function decodeDataUrl(url: string): ArrayBuffer {
    const comma = url.indexOf(',');
    if (!url.startsWith('data:') || comma < 0) throw new Error('Malformed data address');
    const meta = url.slice(5, comma);
    const payload = url.slice(comma + 1);
    if (/;\s*base64\s*$/i.test(meta)) {
        const binary = atob(payload);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        return bytes.buffer;
    }
    const out: number[] = [];
    for (let i = 0; i < payload.length; i++) {
        const hex = payload[i] === '%' ? payload.slice(i + 1, i + 3) : '';
        if (/^[0-9a-f]{2}$/i.test(hex)) {
            out.push(parseInt(hex, 16));
            i += 2;
        } else {
            out.push(payload.charCodeAt(i) & 0xff);
        }
    }
    return new Uint8Array(out).buffer;
}

export async function loadTemplateBytes(url: string, label: string, init?: RequestInit): Promise<ArrayBuffer> {
    if (url.startsWith('data:')) {
        try {
            return decodeDataUrl(url);
        } catch {
            throw new Error(`Could not read ${label} template`);
        }
    }
    const res = await fetch(url, init);
    if (!res.ok) throw new Error(`Could not load ${label} template (${res.status})`);
    return res.arrayBuffer();
}
