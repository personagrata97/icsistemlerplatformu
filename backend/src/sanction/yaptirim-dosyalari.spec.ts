import { YAPTIRIM_KAYNAKLARI, dogumTarihiCoz, kaynagiBul, kayitOzeti, listeyiOku } from './yaptirim-dosyalari';

const oku = (icerik: string, ad = 'liste.xml') => { const d = Buffer.from(icerik); const k = kaynagiBul(d); return { kod: k.kod, ...listeyiOku(k, d, ad) }; };
const ofac = (sayi: number) => `<?xml version="1.0"?><sdnList xmlns="x"><publshInformation><Publish_Date>12/18/2026</Publish_Date><Record_Count>${sayi}</Record_Count></publshInformation>
<sdnEntry><uid>7</uid><firstName>Deneme</firstName><lastName>KİŞİ &amp; CO</lastName><sdnType>Individual</sdnType><programList><program>AAA</program><program>BBB</program></programList>
<idList><id><uid>1</uid><idType>Passport</idType><idNumber>U-123 456</idNumber></id><id><idType>Gender</idType><idNumber>Male12345</idNumber></id></idList>
<akaList><aka><category>weak</category><lastName>KARTAL</lastName></aka></akaList><dateOfBirthList><dateOfBirthItem><dateOfBirth>circa 1960</dateOfBirth></dateOfBirthItem></dateOfBirthList></sdnEntry>
</sdnList>`;

describe('Yaptırım listesi dosyaları', () => {
    it('BM listesi', () => {
        const l = oku(`<CONSOLIDATED_LIST dateGenerated="2026-12-24T00:00:00"><INDIVIDUALS><INDIVIDUAL><DATAID>1</DATAID><FIRST_NAME>DENEME</FIRST_NAME><SECOND_NAME>KISI</SECOND_NAME><THIRD_NAME/><REFERENCE_NUMBER>AAi.001</REFERENCE_NUMBER><LISTED_ON>2001-02-03</LISTED_ON>
<NATIONALITY><VALUE>Örnekistan</VALUE></NATIONALITY><INDIVIDUAL_ALIAS><QUALITY>Low</QUALITY><ALIAS_NAME>Kartal</ALIAS_NAME></INDIVIDUAL_ALIAS><INDIVIDUAL_ALIAS><QUALITY/><ALIAS_NAME/></INDIVIDUAL_ALIAS>
<INDIVIDUAL_DATE_OF_BIRTH><TYPE_OF_DATE>BETWEEN</TYPE_OF_DATE><FROM_YEAR>1960</FROM_YEAR><TO_YEAR>1965</TO_YEAR></INDIVIDUAL_DATE_OF_BIRTH></INDIVIDUAL></INDIVIDUALS>
<ENTITIES><ENTITY><DATAID>2</DATAID><FIRST_NAME>DENEME VAKFI</FIRST_NAME><REFERENCE_NUMBER>AAe.002</REFERENCE_NUMBER></ENTITY></ENTITIES></CONSOLIDATED_LIST>`);
        expect(l).toMatchObject({ kod: 'UN_SECURITY_COUNCIL', yayinTarihi: '2026-12-24' });
        expect(l.kayitlar[0]).toMatchObject({ kaynakNo: 'AAi.001', tur: 'GERCEK', ad: 'DENEME KISI', digerAdlar: [{ ad: 'Kartal', zayif: true }], dogumTarihleri: ['1960/1965'], uyruk: 'Örnekistan', listeyeGiris: '2001-02-03' });
        expect(l.kayitlar[1]).toMatchObject({ tur: 'TUZEL', ad: 'DENEME VAKFI' });
    });

    it('OFAC listesi; kaynağın bildirdiği sayı tutmazsa yüklenmez', () => {
        const l = oku(ofac(1));
        expect(l).toMatchObject({ kod: 'OFAC_SDN', yayinTarihi: '2026-12-18' });
        expect(l.kayitlar[0]).toMatchObject({ ad: 'Deneme KİŞİ & CO', digerAdlar: [{ ad: 'KARTAL', zayif: true }], dogumTarihleri: ['1960'], kimlikler: ['U123456'], aciklama: 'AAA, BBB' });
        expect(() => oku(ofac(2))).toThrow(/bildirdiği sayı 2/);
    });

    it('AB listesinde asıl ad güçlü ve Latin harfli olandır', () => {
        const l = oku(`<export xmlns="x" generationDate="2026-12-16T10:00:00"><sanctionEntity euReferenceNumber="EU.1.1" logicalId="9"><regulation numberTitle="2026/1" publicationDate="2026-01-02" programme="AAA"/><subjectType code="person"/>
<nameAlias wholeName="Kartal" strong="false"/><nameAlias wholeName="Дeнеме" strong="true" nameLanguage="RU"/><nameAlias wholeName="Deneme Kisi" strong="true" nameLanguage="EN"/><birthdate birthdate="1960-01-02"/><identification number="AB 12345"/><citizenship countryDescription="UNKNOWN"/></sanctionEntity></export>`);
        expect(l.kayitlar[0]).toMatchObject({ kaynakNo: 'EU.1.1', tur: 'GERCEK', ad: 'Deneme Kisi', dogumTarihleri: ['1960-01-02'], kimlikler: ['AB12345'], uyruk: null, listeyeGiris: '2026-01-02' });
        expect(l.kayitlar[0].digerAdlar).toContainEqual({ ad: 'Kartal', zayif: true });
    });

    const masakSatiri = { sira_no: 1, ad_soyad_unvan: 'Deneme\tKİŞİ', tckn_vkn: '10000000146\n1234567890', uyrugu: 'TC', yaptirim_turu: 'BMGK 5. Madde', anne_adı: 'A', baba_adı: 'B', dogum_tarihi: '03/04/1960', orgutu: 'Örgüt', karar_sayisi: '2026-01-01 / 12345', diger_adlari: 'Kartal; Şahin', diger_uyruk: '' };
    it('MASAK sorgu sonucu; sıra numarası değişse de kayıt aynı kalır', () => {
        const l = oku(JSON.stringify([{ data: [masakSatiri] }, { data: [{ ...masakSatiri, ad_soyad_unvan: 'Deneme Vakfı', tckn_vkn: '', anne_adı: '', baba_adı: '', dogum_tarihi: '' }] }]), 'masak.json');
        expect(l.kayitlar[0]).toMatchObject({ tur: 'GERCEK', ad: 'Deneme KİŞİ', kimlikler: ['10000000146', '1234567890'], kararNo: '12345', listeyeGiris: '2026-01-01', digerAdlar: [{ ad: 'Kartal' }, { ad: 'Şahin' }] });
        expect(l.kayitlar[0].dogumTarihleri.sort()).toEqual(['1960-03-04', '1960-04-03']);
        expect(l.kayitlar[1].tur).toBe('TUZEL');
        expect(oku(JSON.stringify([{ data: [{ ...masakSatiri, sira_no: 99 }] }]), 'masak.json').kayitlar[0].kaynakNo).toBe(l.kayitlar[0].kaynakNo);
    });

    it('MASAK tablosu sitedeki başlıklarla da okunur', () => {
        const l = oku('ADI SOYADI ÜNVANI;TCKN/VKN/GKN PASAPORT NO;UYRUĞU;M.V.D YAPTIRIM TÜRÜ;ANNE ADI;BABA ADI;DOĞUM TARİHİ;DOĞUM YERİ;ÖRGÜTÜ;RESMİ GAZETE TARİH VE SAYISI\nDENEME KİŞİ;10000000146;TC;İç Dondurma;A;B;03.04.1960;Ankara;Örgüt;2026-01-01 / 12345\n', 'masak.csv');
        expect(l.kayitlar[0]).toMatchObject({ ad: 'DENEME KİŞİ', kimlikler: ['10000000146'], dogumTarihleri: ['1960-04-03'], kararNo: '12345', uyruk: 'TC' });
    });

    it.each([['<html><body/></html>', /MASAK, BM, AB ya da OFAC/], ['<sdnList><sdnEntry><uid>1</uid>', /eksik inmiş/], ['{"data":[]}', /./], ['rastgele metin', /./]])('listeye ait olmayan ya da yarım dosya reddedilir: %s', (icerik, ileti) => expect(() => oku(icerik, icerik.startsWith('{') ? 'a.json' : 'a.csv')).toThrow(ileti));

    it('XML içindeki dış varlık çözülmez', () => {
        const l = oku(ofac(1).replace('<sdnList', '<!DOCTYPE sdnList [<!ENTITY gizli SYSTEM "file:///etc/passwd">]><sdnList').replace('KİŞİ &amp; CO', '&gizli;'));
        expect(l.kayitlar[0].ad).toBe('Deneme &gizli;');
    });

    it.each([['28 Apr 1937', ['1937-04-28']], ['28.04.1937', ['1937-04-28']], ['28/04/1937', ['1937-04-28']], ['1935 to 1940', ['1935/1940']], ['circa 1937', ['1937']], ['Apr 1937', ['1937']], ['', []], ['31.02.1960', ['1960']]])('doğum tarihi %s', (ham, beklenen) => expect(dogumTarihiCoz(ham)).toEqual(beklenen));

    it('özet yalnızca içerik değişince değişir', () => {
        const [k] = oku(ofac(1)).kayitlar;
        expect(kayitOzeti({ ...k })).toBe(kayitOzeti(k));
        expect(kayitOzeti({ ...k, uyruk: 'X' })).not.toBe(kayitOzeti(k));
        expect(YAPTIRIM_KAYNAKLARI.every(y => y.adres.startsWith('https://'))).toBe(true);
    });
});
