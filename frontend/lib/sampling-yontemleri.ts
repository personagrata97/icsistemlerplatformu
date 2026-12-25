/** Örnekleme yöntemleri. backend/src/audit/sampling/yontemler.ts bu dosyanın aynısıdır (yontemler.spec.ts karşılaştırır). */
export const YONTEMLER = {
    Rastgele: {
        ad: 'Basit Rastgele', genellenir: true,
        nasil: 'Kayıtlar kurayla seçilir, her kaydın şansı eşittir.',
        neZaman: 'Kayıtlar birbirine benziyorsa ve belirli bir grubu öne çıkarmak gerekmiyorsa',
        sonuc: 'Sonuç bütün kayıtlar için geçerlidir.',
    },
    Sistematik: {
        ad: 'Sistematik', genellenir: true,
        nasil: 'İlk kayıt kurayla belirlenir, sonrakiler listeden eşit aralıkla alınır.',
        neZaman: 'Seçimin bütün döneme yayılması isteniyorsa. Listede düzenli bir tekrar varsa kullanmayın',
        sonuc: 'Sonuç bütün kayıtlar için geçerlidir.',
    },
    Tabakalı: {
        ad: 'Tabakalı', genellenir: true,
        nasil: 'Kayıtlar seçtiğiniz sütuna göre gruplanır, her gruptan payı kadar kayıt alınır.',
        neZaman: 'Şube, ürün ya da ödeme türü gibi gruplar birbirinden farklıysa',
        sonuc: 'Sonuç bütün kayıtlar için geçerlidir.',
    },
    'Parasal Birim': {
        ad: 'Parasal Birim', genellenir: true,
        nasil: 'Tutarı büyük kaydın seçilme şansı da büyüktür, en büyükler doğrudan alınır.',
        neZaman: 'Tutarların doğruluğu sınanacaksa',
        sonuc: 'Toplamdaki hatanın en çok kaç TL olabileceği hesaplanır.',
    },
    Küme: {
        ad: 'Küme', genellenir: false,
        nasil: 'Şube ya da ay gibi gruplardan birkaçı kurayla seçilir, bütün kayıtları alınır.',
        neZaman: 'Belgeler farklı yerlerdeyse ve birkaç yere gidip hepsini incelemek kolaysa',
        sonuc: 'Sonuç yalnız seçilen gruplar için geçerlidir.',
    },
    Yargısal: {
        ad: 'Yargısal', genellenir: false,
        nasil: 'Kayıtları sizin filtre ve sıralamanız belirler.',
        neZaman: 'Riskli gördüğünüz kayıtları incelemek istiyorsanız ya da kayıt sayısı azsa',
        sonuc: 'Sonuç yalnız incelenen kayıtlar için geçerlidir.',
    },
} as const;
export type OrneklemeYontemi = keyof typeof YONTEMLER;
