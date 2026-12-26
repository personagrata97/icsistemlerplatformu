export interface TakvimDaveti { uid: string; sira: number; iptal?: boolean; baslik: string; baslangic: string; dakika: number; yer?: string | null; aciklama?: string | null; duzenleyen: string }

const kacir = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const zaman = (t: Date) => t.toISOString().replace(/[-:]|\.\d{3}/g, '');
/** Satırlar 75 baytı geçemez; devamı boşlukla başlayan yeni satıra yazılır. */
function katla(satir: string): string {
    const parcalar: string[] = [];
    let parca = '';
    for (const h of satir) {
        if (Buffer.byteLength(parca + h) > 73) { parcalar.push(parca); parca = ''; }
        parca += h;
    }
    return [...parcalar, parca].join('\r\n ');
}

/** Outlook ve öteki takvimlerin açtığı davet. Aynı `uid` ile gelen daha yüksek `sira` öncekinin yerine geçer. */
export function takvimMetni(d: TakvimDaveti, gonderen: string, katilanlar: string[], simdi = new Date()): string {
    const bas = new Date(d.baslangic);
    return [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pharos//TR', 'CALSCALE:GREGORIAN', `METHOD:${d.iptal ? 'CANCEL' : 'REQUEST'}`, 'BEGIN:VEVENT',
        `UID:${d.uid}`, `SEQUENCE:${d.sira}`, `DTSTAMP:${zaman(simdi)}`, `DTSTART:${zaman(bas)}`, `DTEND:${zaman(new Date(bas.getTime() + d.dakika * 60000))}`,
        `SUMMARY:${kacir(d.baslik)}`, ...(d.yer ? [`LOCATION:${kacir(d.yer)}`] : []), ...(d.aciklama ? [`DESCRIPTION:${kacir(d.aciklama)}`] : []),
        `ORGANIZER;CN="${d.duzenleyen.replace(/["\r\n]/g, '')}":mailto:${gonderen}`, ...katilanlar.map(k => `ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${k}`),
        `STATUS:${d.iptal ? 'CANCELLED' : 'CONFIRMED'}`, 'TRANSP:OPAQUE', 'END:VEVENT', 'END:VCALENDAR', '',
    ].map(katla).join('\r\n');
}
