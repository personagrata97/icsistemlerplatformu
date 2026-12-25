import { ORG } from '../org-config';
import { belgeKur, durumRengi, riskRengi, type Bicim } from './belge';
import { tarihYaz } from '../tarih';

/** Kurum bilgileri ekranında, seçilen yazı tipinin kaydedilmeden önce görülebilmesi için */
export async function ornekBelge(bicim: Bicim): Promise<Buffer> {
    const bugun = tarihYaz(new Date());
    const b = belgeKur({
        ad: 'Örnek Rapor', kayit: 'ŞUB-2026-01 · Örnek Şube', filigran: 'ÖRNEK', bicim,
        kapak: { konu: 'Örnek Şube', baslik: 'Şube Denetim Raporu', no: 'ŞUB-2026-01', bilgiler: [['Rapor Tarihi', bugun], ['Yazı Tipi', `${bicim.yazi}, ${bicim.punto} punto`]] },
    });
    b.baslik('Denetimin Amacı ve Kapsamı');
    b.paragraf('Bu metin, seçtiğiniz yazı tipinin, metin boyutunun ve paragraf hizasının belgede nasıl görüneceğini gösterir. Şubede açılan sözleşmeler, kasa sayım tutanakları ve üye ödemeleri örnekleme yoluyla incelendi; inceleme sırasında güncel iç düzenlemeler esas alındı.');
    b.paragraf('Türkçe harfler: Ğ ğ Ş ş I ı İ i Ç ç Ö ö Ü ü');
    b.sayilar([{ ad: 'Bulgu', deger: 3, renk: 'mavi' }, { ad: 'Kritik riskli', deger: 1, renk: 'kritik' }, { ad: 'Yüksek riskli', deger: 0, renk: 'yuksek' }]);
    b.baslik('Bulgular');
    b.tablo({
        kolonlar: ['Bulgu No', { ad: 'Bulgu', hiza: 'left' }, { ad: 'Risk', etiket: riskRengi }, { ad: 'Durum', etiket: durumRengi }, 'Tutar'],
        satirlar: [['ÖRN-2026-001', ['Kasa sayım tutanağında ikinci imza yok', 'Örnek Şube'], 'Kritik', 'Takip Ediliyor', '₺12.500,00'], ['ÖRN-2026-002', ['Sözleşme dosyasında kimlik belgesi eksik', 'Örnek Şube'], 'Orta', 'Tamamlandı', '₺950,50']],
    });
    b.imza([{ ad: 'Ad Soyad', unvan: 'Müfettiş', imza: new Date() }, { ad: 'Ad Soyad', unvan: ORG.headTitle, imza: null }]);
    return b.bitir();
}
