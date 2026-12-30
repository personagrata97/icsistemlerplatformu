import { adiGecenler } from './etik-gizlilik';

const KISILER = [
    { id: 'mudur', displayName: 'Ayşe Demirel', title: 'Teftiş Kurulu Müdürü' }, { id: 'mufettis', displayName: 'Mert Yıldız', title: 'Müfettiş' },
    { id: 'mufettis2', displayName: 'Işıl Öztürk', title: 'Müfettiş' }, { id: 'uye', displayName: 'Hasan Öz', title: 'Yönetim Kurulu Üyesi' },
];
const bul = (metin: string) => adiGecenler(metin, KISILER);

describe('Bildirimde adı geçen etik yetkilileri', () => {
    it.each([
        ['tam ad, ek alsa da', 'Ayşe Demirel’in kardeşi işe alındı.', ['mudur']],
        ['Türkçe harfsiz ve büyük harfle', 'AYSE DEMIREL rusvet istedi. isil ozturk de biliyor', ['mudur', 'mufettis2']],
        ['soyadıyla', 'Yıldız Bey dosyayı kapattı.', ['mufettis']],
        ['tek kişiyi gösteren ünvanla', 'Teftiş Kurulu Müdürüne şikâyet ettim, kendisi de işin içinde.', ['mudur']],
        ['birden çok kişinin taşıdığı ünvan kimseyi göstermez', 'Bir müfettiş evrakı değiştirdi.', []],
        ['hitap satırı sayılmaz', 'Sayın Ayşe Demirel,\nKasada açık var.', []],
        ['iletilen e-postanın başlık satırları sayılmaz', 'Kimden: Ali Can\nKime: Ayşe Demirel\nKonu: İhbar\nKasada açık var.', []],
        ['başka adın parçası sayılmaz', 'Hasan Özkan ve Mertcan Yıldızlı ile görüştüm.', []],
        ['kısa soyadı tek başına aranmaz', 'Öz kaynakla ödeme yapıldı.', []],
    ])('%s', (_ad, metin, beklenen) => expect(bul(metin)).toEqual(beklenen));
});
