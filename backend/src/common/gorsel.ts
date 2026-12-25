export interface GorselBoyutu { en: number; boy: number }

export const pngMi = (b: Buffer) => b[0] === 0x89;

/** PNG ya da JPEG görselin boyutu; okunamıyorsa null */
export function gorselBoyutu(b: Buffer): GorselBoyutu | null {
    if (pngMi(b)) return b.length >= 24 ? { en: b.readUInt32BE(16), boy: b.readUInt32BE(20) } : null;
    for (let i = 2; i + 8 < b.length;) {
        const isaret = b.readUInt16BE(i);
        if (isaret === 0xffc0 || isaret === 0xffc1 || isaret === 0xffc2) return { en: b.readUInt16BE(i + 7), boy: b.readUInt16BE(i + 5) };
        i += 2 + b.readUInt16BE(i + 2);
    }
    return null;
}
