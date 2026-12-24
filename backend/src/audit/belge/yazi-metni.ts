type Parca = { tur: 'kunye'; satirlar: [string, string][] } | { tur: 'baslik' | 'madde' | 'metin'; metin: string };

/** Yazı metnini belge parçalarına ayırır: "Ad: değer" satırları künye, büyük harfli satırlar bölüm başlığı, • ile başlayanlar maddedir. */
export function yaziParcalari(icerik: string): Parca[] {
    const satirlar = icerik.split(/\r?\n/).map(x => x.trim());
    const kunye = (x?: string) => x?.match(/^([^:•"]{2,40}): (.+)$/);
    const parcalar: Parca[] = [];
    for (let i = 0; i < satirlar.length; i++) {
        const satir = satirlar[i];
        if (!satir) continue;
        const [k, sonraki] = [kunye(satir), kunye(satirlar[i + 1])];
        const son = parcalar[parcalar.length - 1];
        if (k && (sonraki || (son?.tur === 'kunye' && satirlar[i - 1]))) {
            if (son?.tur === 'kunye') son.satirlar.push([k[1], k[2]]);
            else parcalar.push({ tur: 'kunye', satirlar: [[k[1], k[2]]] });
        } else if (/^[•*-]\s+/.test(satir)) {
            parcalar.push({ tur: 'madde', metin: satir.replace(/^[•*-]\s+/, '') });
        } else {
            const baslik = satir.length <= 60 && /\p{L}{3}/u.test(satir) && satir === satir.toLocaleUpperCase('tr-TR') && !/[.;:]$/.test(satir);
            parcalar.push({ tur: baslik ? 'baslik' : 'metin', metin: satir });
        }
    }
    return parcalar;
}

/** "DENETİMİN YÜRÜTÜLMESİ" → "Denetimin Yürütülmesi" */
export const baslikYazimi = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/(^|\s)(\p{L})/gu, (_, b, h) => b + h.toLocaleUpperCase('tr-TR')).replace(/ (Ve|İle|Veya) /g, x => x.toLocaleLowerCase('tr-TR'));
