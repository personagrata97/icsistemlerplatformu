# Faz 3 — Tasarım Dili, Yerleşim ve Metin

Kısaltma: **D**. Faz 2'den sonra başlar. Amaç: platformun her ekranının tek elden çıkmış gibi görünmesi ve her metnin `00-uygulama-kurallari.md` bölüm 3'e uyması.

Mevcut durum (ekran gezintisinden): beş ayrı yan menü bileşeni (`AuditSidebar`, `ControlSidebar`, `RiskSidebar`, `SanctionSidebar`, `PortalSidebar`), dört ayrı modül düzeni (`AuditLayout`, `RiskLayout`, `PortalLayout`, control/sanction/settings `layout.tsx` içinde ayrı ayrı), modül başına ayrı başlık bağlamı (`SanctionTitleContext` vb.). MASAK modülünün başlığında diğer modüllerde bulunan dişli menüsü (Bilgi Bankası, İz Kayıtları, Geri Dönüşüm Kutusu) yok; MASAK yan menüsünün ilk bölümü "Genel Bakış", diğerlerinde "Yönetim & Analiz". Ayarlar sayfalarında yan menü hiç yok.

---

## D-01 — Tek modül kabuğu ve menü tanımı

- **Öncelik:** YÜKSEK
- **Yer:** `frontend/components/audit/AuditLayout.tsx`, `components/risk/RiskLayout.tsx`, `components/portal/PortalLayout.tsx`, `app/control/layout.tsx`, `app/sanction/layout.tsx`, `app/settings/layout.tsx`, `app/audit/layout.tsx`, `app/risk/layout.tsx`, `app/portal/layout.tsx`, beş sidebar bileşeni, `components/shared/ModuleHeader.tsx`, `context/*TitleContext.tsx`
- **Yapılacak:**
  1. `frontend/components/shell/ModuleShell.tsx` oluştur. Parametreleri: `modul: 'teftis' | 'ic-kontrol' | 'risk' | 'masak' | 'etik' | 'portal' | 'ayarlar'`. Kabuk; yan menüyü, üst başlığı (`ModuleHeader`), içerik alanını ve bildirim kutusunu içerir. Yan menü daraltılabilir; daraltma durumu `localStorage` anahtarı `pharos-menu-dar` ile hatırlanır (tek anahtar, tüm modüller).
  2. `frontend/lib/navigation.ts` oluştur. Her modülün menüsü burada veri olarak tanımlanır:
     ```ts
     export interface MenuItem { ad: string; yol: string; ikon: LucideIcon; yetki?: [string, string]; }
     export interface MenuSection { baslik: string; ogeler: MenuItem[]; }
     export const MENULER: Record<Modul, MenuSection[]>;
     ```
     Her öğe yalnızca `yetki` alanındaki yetkiye sahip kullanıcıya görünür (G-05 `hasPermission`). Bölümde görünür öğe kalmazsa bölüm başlığı da gizlenir.
  3. Menüler tam olarak şöyledir (bölüm başlığı → öğe adı `yol` [yetki]):
     - **Teftiş**
       - Yönetim → Teftiş Paneli `/audit` [AUDIT:VIEW] · Yönetici Paneli `/audit/executive` [AUDIT:PLAN_APPROVE] · Çalışma Alanım `/audit/profile` [AUDIT:VIEW] · Teftiş Kadrosu `/audit/staff` [AUDIT:STAFF_MANAGE]
       - Planlama → Denetim Evreni `/audit/universe` [AUDIT:VIEW] · Yıllık Denetim Planı `/audit/plan` [AUDIT:VIEW] · Örnekleme `/audit/sampling` [AUDIT:CREATE]
       - Denetim İşlemleri → Denetimler `/audit/audits` [AUDIT:VIEW] · Bulgular ve Aksiyonlar `/audit/findings` [AUDIT:VIEW]
       - Raporlama ve Kalite → Raporlar `/audit/reports` [AUDIT:VIEW] · Kalite Güvence `/audit/quality` [AUDIT:QUALITY_MANAGE] · Resmi Raporlama `/audit/official-reporting` [AUDIT:EXPORT]
     - **İç Kontrol**
       - Yönetim → İç Kontrol Paneli `/control` [CONTROL:VIEW] · Yönetici Paneli `/control/executive` [CONTROL:PARAM_APPROVE] · Çalışma Alanım `/control/profile` [CONTROL:VIEW] · İç Kontrol Kadrosu `/control/staff` [CONTROL:PARAM_APPROVE]
       - Kontrol Çerçevesi → Süreç ve Kontrol Envanteri `/control/inventory` · Birim Öz Değerlendirmeleri `/control/rcsa` · Kontrol Testleri `/control/testing` [CONTROL:TEST_EXECUTE]
       - Eksiklik ve Raporlama → Eksiklik Takibi `/control/deficiencies` · Mutabakat ve Tebliğ `/control/conciliation` · Raporlar `/control/reports`
       - Kadro ve Gelişim → Yetkinlik Matrisi `/control/skills` · Eğitim ve Gelişim `/control/training`
     - **Risk Yönetimi**
       - Yönetim → Risk Paneli `/risk` [RISK:VIEW] · Çalışma Alanım `/risk/profile` · Risk Yönetimi Kadrosu `/risk/staff` [RISK:LIMIT_APPROVE]
       - Risk Çerçevesi → Risk Göstergeleri ve Limitler `/risk/inventory` · Sözleşme ve Portföy Analizi `/risk/contracts` · Likidite Yeterlilik Oranı `/risk/liquidity` · Senaryo ve Stres Testi `/risk/scenarios` · Resmi Raporlar `/risk/reports` [RISK:EXPORT] (R-08 ile eklenir)
       - Uyarı ve Aksiyonlar → Risk Uyarıları `/risk/alerts` · Aksiyon Takibi `/risk/actions`
     - **MASAK Uyum**
       - Yönetim → MASAK Uyum Paneli `/sanction` [SANCTION:VIEW] · Çalışma Alanım `/sanction/profile`
       - Tarama → Müşteri Tarama `/sanction/scan` [SANCTION:SCREEN] · Eşleşmeler `/sanction/results` · Sıkılaştırılmış Tedbirler `/sanction/edd` (ad MS-12 cevabına göre)
       - Listeler → MASAK Dondurma Listeleri `/sanction/lists/masak` · OFAC Listesi `/sanction/lists/ofac` · BM Güvenlik Konseyi Listesi `/sanction/lists/un` · AB Konsolide Listesi `/sanction/lists/eu` · Kurum İçi Liste `/sanction/lists/custom`
       - Raporlama ve Ayarlar → Raporlar `/sanction/reports` · Tarama Geçmişi `/sanction/history` · Tarama Ayarları `/sanction/settings` [SANCTION:PARAM_EDIT]
       - **Uygulandı (31.12.2026):** MASAK Uyum menüsü Tarama ve İncelemeler olarak ayrıldı. Tarama ayarları Ayarlar modülünde "Uyum Kuralları" (`/settings/compliance`) oldu. Risk Yönetimi ve MASAK Uyum'a Yönetici Paneli, MASAK Uyum'a Bilgi Bankası eklendi. Dört modülün Yönetici Paneli `components/panel/YoneticiPaneli.tsx` ile aynı sırada açılır: ilgilenilecek işler, ekibin izinleri, birimler, ekibin iş yükü.
     - **Etik Hat** (E-05 ile yeni modül; yollar `/etik/...`)
       - Bildirimler → Gelen Bildirimler `/etik` [ETHICS:VIEW_ASSIGNED] · Raporlar `/etik/raporlar` [ETHICS:VIEW_ALL] · Etik Hat Ayarları `/etik/ayarlar` [ETHICS:PARAM_EDIT]
     - **Birim Portalı** (D-06)
       - Portal → Ana Sayfa `/portal` · Bulgular `/portal/bulgular` [AUDIT:UNIT_RESPOND] · Kontrol Eksiklikleri `/portal/kontrol-eksiklikleri` [CONTROL:UNIT_RESPOND] · Risk Uyarıları `/portal/risk-uyarilari` [RISK:UNIT_RESPOND] · Çalışma Alanım `/portal/profile`
     - **Ayarlar**
       - Erişim → Kullanıcılar ve Roller `/settings` [ADMIN:USER_MANAGE] · Onay Bekleyenler `/settings/onaylar` [herhangi bir `*_APPROVE` yetkisi]
       - Kurum → Kurum Kimliği `/settings/kurum` · Teşkilat Yapısı `/settings/organization` · Ünvanlar `/settings/titles` [ADMIN:ORG_MANAGE]
       - Kurallar → Parametreler `/settings/parametreler` · İş Akışları `/settings/is-akislari` · Teftiş Ayarları `/settings/teftis` [AUDIT:GOVERNANCE_EDIT]
       - Sistem → Zamanlanmış İşler `/settings/zamanlanmis-isler` · Veri Aktarımı `/settings/veri-aktarimi` · Sistem İz Kayıtları `/settings/iz-kayitlari` [ADMIN:LOG_VIEW]
  4. Üst başlıktaki dişli menüsü her modülde aynı öğeleri içerir: `Bilgi Bankası`, `İz Kayıtları`, `Geri Dönüşüm Kutusu`. MASAK modülüne eklenir. Ayarlar modülünde dişli menüsü yoktur.
  5. Ana sayfaya dönüş (ev ikonu), tema değiştirme, bildirim zili ve çıkış butonu her modülde aynı sırada: ev, bildirim, tema, dişli, çıkış. Etiketsiz ikonların hepsinde `aria-label` ve fareyle üzerine gelince görünen açıklama bulunur (`Ana sayfa`, `Bildirimler`, `Koyu tema` / `Açık tema`, `Modül araçları`, `Çıkış yap`).
  6. Sayfa başlığı ve alt başlığı tek bağlamdan gelir: `frontend/context/PageTitleContext.tsx` (`usePageTitle(baslik, altBaslik)`). Modül başına title context dosyaları silinir.
  7. Eski düzen ve sidebar bileşenleri silinir; `app/*/layout.tsx` dosyaları yalnızca `<ModuleShell modul="...">{children}</ModuleShell>` döndürür.
- **Kabul ölçütü:** `components/` altında `*Sidebar.tsx` ve `*Layout.tsx` (ModuleShell dışında) kalmaz. Yedi modülün ekran görüntüsü yan yana konduğunda yan menü genişliği, bölüm başlığı yazı boyutu, başlık yüksekliği ve ikon sırası birebir aynıdır.
- **Bağımlılık:** G-05

## D-02 — Sayfa iskeleti

- **Öncelik:** YÜKSEK
- **Yer:** `frontend/app/**/page.tsx` (115 dosya)
- **Yapılacak:** Her liste sayfası şu sırayla kurulur ve başka düzen kullanılmaz:
  1. `PageHeader` (başlık ve alt başlık `usePageTitle` ile; sağda en fazla bir birincil eylem butonu, `Button variant="primary"`)
  2. İstatistik kartları (varsa) — `StatCard`, satırda en fazla 4 kart, kartlar eşit genişlikte; kart değeri her zaman sayı ya da biçimlendirilmiş değerdir (metin değil; bkz. D-05 madde "Risk Göstergeleri Envanteri")
  3. Sekmeler (varsa) — `SegmentedTabs`
  4. Araç çubuğu — `PageToolbar`: solda `SearchInput`, sağda sırasıyla `FilterDropdown` ("Filtrele"), "Dışa Aktar" (`Button variant="secondary"`, yalnızca EXPORT yetkisiyle), `RefreshButton`
  5. Tablo — `DataTable` + `Pagination`; satır eylemleri `TableActions` (göz ikonu + "İncele"; birden fazla eylem varsa üç nokta menüsü)
  6. Boş durum — `EmptyState` (D-04)
- **Kabul ölçütü:** `grep -rn "<table" frontend/app` sonuç vermez (tüm tablolar `DataTable`). Her liste sayfasında yukarıdaki sıra korunur (99 ekran gezilerek doğrulanır).
- **Bağımlılık:** D-01

## D-03 — Renk, yazı tipi ve ölçüler

- **Öncelik:** ORTA
- **Yer:** `frontend/app/globals.css`, `app/dark-mode.css`, `tailwind.config.js`, `frontend/lib/risk-colors.ts`, backend `common/brand-colors.ts`
- **Yapılacak:**
  1. Renk paleti tek kaynakta: `tailwind.config.js` `theme.extend.colors` içinde `kurum` (ana renk `#0A7A4B`, `brand-colors.ts` ile aynı), `durum-gri`, `durum-mavi`, `durum-sari`, `durum-turuncu`, `durum-kirmizi`, `durum-yesil`, `durum-mor` (A-01 renk adları). `risk-colors.ts` bu adları kullanır.
  2. Sayfalarda doğrudan onaltılık renk kodu (`#xxxxxx`) ve `bg-[#...]` gibi keyfi Tailwind değerleri kullanılmaz; `grep -rnE "#[0-9a-fA-F]{6}|\[#" frontend/app frontend/components` ile bulunan her kullanım paletten bir ada çevrilir.
  3. Yazı boyutları: sayfa başlığı `text-lg font-semibold`, alt başlık `text-xs text-gray-500`, kart başlığı `text-sm font-medium`, tablo başlığı `text-xs font-semibold`, tablo hücresi `text-sm`, menü bölüm başlığı `text-[11px] font-bold uppercase tracking-wide` (tüm modüllerde aynı).
  4. Durum ve risk rozetleri yalnızca `StatusBadge` ile; uyarı kartları (sarı/kırmızı kutular) yalnızca `Alert` ile.
  5. Koyu tema: yalnızca `dark-mode.css` içindeki değişkenler; bileşenlerde `dark:` sınıfı elle yazılmaz.
- **Kabul ölçütü:** Madde 2'deki `grep` sonuç vermez (palet dosyaları hariç).
- **Bağımlılık:** A-01

## D-04 — Boş durum, yükleniyor ve hata durumları

- **Öncelik:** ORTA
- **Yer:** Tüm liste sayfaları
- **Sorun:** Arama yapılmamışken de "Sonuç bulunamadı — Arama kriterlerinize uygun kayıt bulunamadı" yazıyor. Sayfa açılışında "Veriler başarıyla yüklendi" bildirimi çıkıyor.
- **Yapılacak:**
  1. `EmptyState` iki türde kullanılır: `tur="kayit-yok"` → başlık `Henüz kayıt yok`, açıklama sayfaya özgü (örnek: `Tanımlanmış kontrol testi bulunmuyor.`), yetki varsa birincil eylem butonu; `tur="arama-sonucu-yok"` → başlık `Sonuç bulunamadı`, açıklama `Arama ve filtre ölçütlerinize uygun kayıt yok.`, buton `Filtreleri Temizle`. Arama/filtre etkin değilse ikinci tür gösterilmez.
  2. Sayfa açılışında başarı bildirimi gösteren tüm çağrılar silinir (`grep -rn "başarıyla yüklendi" frontend`).
  3. Yükleniyor durumu: `LoadingState` (tablo iskeleti). Hata durumu: `Alert tur="hata"` + `Tekrar Dene` butonu.
- **Kabul ölçütü:** `grep -rn "başarıyla yüklendi" frontend` sonuç vermez. Boş tablolu her ekranda arama yokken "kayıt yok" türü görünür.
- **Bağımlılık:** D-02

## D-05 — Ekran ekran metin ve görünüm düzeltmeleri

- **Öncelik:** YÜKSEK
- **Yer ve yapılacak:** (Ekran gezintisinde görülen; her satır ayrı kontrol edilir.)

  | Ekran (yol) | Görülen | Yapılacak |
  |---|---|---|
  | `/` (giriş sonrası modül seçimi) | "Pharos Audit / Control / Risk / Sanction / Admin" | Modül adları: Teftiş, İç Kontrol, Risk Yönetimi, MASAK Uyum, Etik Hat, Ayarlar. Açıklamalar `frontend/lib/terminology.ts` içindeki `*ModuleDescription` metinleri; "Pharos" yalnızca ürün adı olarak üst başlıkta kalır. |
  | `/login` | "Pharos / İç Sistemler Platformu", "Etik İhbar Hattı — Portala Git" | Logo ve kurum ünvanı Ayarlar > Kurum Kimliği'nden. Etik kutusunun butonu `Etik Hatta Git`. Alt bilgi `© <YIL> <kurum tescilli ünvanı>`. |
  | `/audit/quality` | "IIA GIAS 2024 (5 Alan / 15 İlke)", "Global Internal Audit Standards (2024)", "QAIP", "QAIP Yeterlilik Oranı", "IIA GIAS 2024 kontrol listesi güncellendi/yüklenemedi" | Atıflar kaldırılır. Başlık `Kalite Güvence ve Geliştirme Programı`; kontrol listesi adı `Kalite Değerlendirme Kontrol Listesi`; oran adı `Kalite Değerlendirme Uyum Oranı`. Kontrol listesi maddelerinin içeriği T-15'e göre. |
  | `/audit/universe` (Birleşik Güvence paneli) | "Salt-Okunur • IIA 2024 Standard 9.5" | `Salt okunur — diğer güvence birimlerinden gelen bilgi` |
  | `/audit/staff`, `/audit/profile` vb. | "Eğitim & CPE", "Mesleki Eğitim (CPE)", "CPE / Eğitim Saati", "CPE Raporu", "CPE Saati" | `Eğitim ve Gelişim`, `Mesleki Gelişim Eğitimi`, `Eğitim Saati`, `Eğitim Saati Raporu` |
  | `/audit/staff/[id]/cv` | Başlık "Genel Bakış" | Yol silinir (A-09); `ozgecmis` sayfasının başlığı `<Ad Soyad> — Özgeçmiş` |
  | `/audit/staff` takvim sekmesi | İlerleme çubuğu kısaltılmış metinle çakışıyor | Çubuk metnin altına, ayrı satıra alınır; metin `TruncatedText` ile ve fareyle üzerine gelince tam görünür |
  | `/audit/fast-track` | Uygulama kabuğunda "Genel Bakış" başlığıyla | G-11 ile sade sayfaya taşınır |
  | `/audit/ethics/*` | "Disiplin İşlemi %0 Başarı" | Etik modülüne taşınır (E-05); gösterge adı `Disiplin süreci başlatılan bildirim oranı` |
  | Teftiş listeleri | Denetim kodları farklı biçimde, bulgu kodu ham kimlik/boş | A-10 |
  | `/audit/findings`, `/portal/findings` | Kapalı bulguda termin ve sorumlu boş | T-08 |
  | `/control/inventory` | "6361 SK TFŞ Kontrol Kütüphanesi Yükle" butonu, "COSO / KCI" sütunu, "KCI: 0 / 0 Adet" | Buton canlıda gösterilmez (K-09). Sütun adı `COSO Bileşeni / Kontrol Göstergesi`; hücre `Gösterge: 0 / 0` |
  | `/control/rcsa` | Başlık "Birim Öz Değerlendirmeleri (RCSA) & COSO 2013", sekme "Öz Değerlendirmeler (RCSA)", "KCI & ToD / ToE İzleme" | Başlık `Birim Öz Değerlendirmeleri`; sekmeler `Öz Değerlendirmeler`, `5×5 Isı Haritası`, `Kontrol Göstergeleri ve Test İzleme` |
  | `/control/staff*` | Sekme "Denetçi Kadrosu & BKS", sicil sütununda kullanıcı adı (`compliance_user`), "Zaman Çizelgesi (Timesheet)" | Sekme `Kadro`; sicil sütununda `User.sicilNo` (boşsa `—`); başlık `Zaman Çizelgesi` |
  | `/control/*`, `/risk/*`, `/sanction/*` profil | Sistem yöneticisine "Başmüfettiş" rozeti | Rozet kullanıcının ünvan kaydından (Y-06); ünvan yoksa rozet gösterilmez |
  | `/risk` ve `/risk/cockpit` | İki ayrı "Risk Paneli" | R-09 |
  | `/risk` panel tablosu | Değer "-" iken seviye "Düşük"; gösterge kodları büyük harf alt çizgili (`CEKILISLI_GRUP_DOLULUK_ORANI`) | Değer yoksa seviye `Veri Yok` (A-01 `risk-seviye.VERI_YOK`). Kod sütunu kaldırılır, gösterge adı gösterilir; kod yalnızca detayda küçük gri metin |
  | `/risk/inventory` | Açıklama sütununda "Risk göstergesi açıklaması" yer tutucusu; "İzleme Dönemi" kartında değer yerine metin | Açıklama boşsa `—`. Kart: `Son Hesaplama` başlığı, değer son hesaplama tarihi |
  | `/risk/cockpit` | "9 farklı risk göstergesi" (envanterde 16) | Sayı sabit yazılmaz; gösterge sayısı API'den okunur |
  | `/risk/*` | "KPI Kodu", "KPI kodu veya adı ara...", "KPI Risk Seviyesi" | `Gösterge`, `Gösterge adı ile ara`, `Seviye` |
  | `/risk/liquidity` | "Likidite (LYO) & TFŞ Raporlama", "28.11.2025 RG 33091" | Başlık `Likidite Yeterlilik Oranı`; mevzuat dayanağı metni MS-05 cevabından sonra Ayarlar'daki mevzuat kaydından okunur (R-04) |
  | `/sanction` | "Yaptırım Taraması ve MASAK Uyum Paneli", "MASAK (5549/6415/7262), Resmi Gazete, OFAC ve BM Listeleri Canlı Uyum Takibi" | Başlık `MASAK Uyum Paneli`; alt başlık `Yaptırım listeleri ve müşteri tarama sonuçları` |
  | `/sanction/lists` | Tarihler "2026-12-18 18:53", "Senkronize Et" butonu iki satıra taşıyor, liste kodları ham (`MASAK_6415_7262`, `OFAC_SDN`), "US Treasury XML", "EU Financial Sanctions XML" | Tarih `GG.AA.YYYY SS:DD`; buton `Listeyi Güncelle` (tek satır, `whitespace-nowrap`); kod sütunu kaldırılır; kaynak sütunu terim sözlüğüne göre |
  | `/sanction/lists/masak` | "Resmi Gazete API Güncelle" | M-05 |
  | `/sanction/results` | Sekmeler "MASAK ŞİB Kuyruğu", "Beyaz Liste (Whitelist)" | `Şüpheli İşlem Bildirimi Kuyruğu`, `Beyaz Liste` |
  | `/sanction/edd` | Menüde yok; "EDD / KYK Uyum Kartı", "Müşteri KYC/AML Risk Skorlama" | Menüye eklenir (D-01); metinler terim sözlüğüne göre (MS-12) |
  | `/sanction/settings` | "Pharos Sanction - Dinamik Eşik ve Parametre Yönetimi", kod sütununda camelCase (`eslesmeKesinEsigi`), "500000 TL", "7 GÜN" | Başlık `Tarama Ayarları`; kod sütunu kaldırılır; değerler `500.000 TL`, `7 gün`, `95 puan` |
  | `/settings` | Yan menü yok; yetki adları "ADMIN modülünde APPROVE yetkisi", "ALL modülünde ALL yetkisi" | D-01 kabuğu; yetki adları G-05 kataloğundan; ALL kaldırılır |
  | `/settings/titles` | "Kadro ve Ünvan Yönetimi", "Yeni Ünvan / Kadro Ekle", "Ünvan Adı", "Seviye #1" | `Kadro ve Ünvan Yönetimi`, `Yeni Ünvan Ekle`, `Ünvan Adı`, `Kademe 1` |
  | `/settings/organization` | "Kök Birim Ekle", "Ayarlara Dön" | `Üst Birim Ekle`; "Ayarlara Dön" kaldırılır (yan menü var) |
  | `/ethics` | "Teftiş Kurulu Etik İhbar Hattı" | E-06 |
  | Tüm modüller, İz Kayıtları | "YÖNETİCİ YETKİLİ ERİŞİM" kayıtları | G-01 |

- **Kabul ölçütü:** Tablodaki her satır için ekran açılıp düzeltme görülür; `uygulama-notlari.md`'ye satır satır "yapıldı" işaretlenir.
- **Bağımlılık:** D-01 … D-04, A-01, A-03, G-05

## D-06 — Tek birim portalı

- **Öncelik:** YÜKSEK
- **Yer:** `/portal` (şu an `/audit/unit`'e yönlendiriyor), `/audit/unit/*`, `/control/unit/*`, `/risk/unit/*`, `components/portal/*`
- **Sorun:** Denetlenen birim kullanıcısı teftiş bulgusunu, iç kontrol eksikliğini ve risk uyarısını üç ayrı modülde, üç farklı ekran düzeninde görüyor. Portal adresi teftiş birim sayfasına yönlendiriyor; yönetici kullanıcıyla açıldığında teftişin tam yan menüsü görünüyor.
- **Yapılacak:**
  1. `/portal` modülü D-01'deki menüyle kurulur. Ana sayfa: dört kart (`Yanıt Bekleyen`, `Kanıt Bekleyen`, `Termini 7 Gün İçinde Dolan`, `Tarihi Geçmiş`), altında tek birleşik liste: kaynak (Teftiş / İç Kontrol / Risk), kod, başlık, durum, termin, eylem.
  2. `/portal/bulgular`, `/portal/kontrol-eksiklikleri`, `/portal/risk-uyarilari` sayfaları var olan `/audit/unit/findings`, `/control/unit/deficiencies`, `/risk/unit/alerts` sayfalarının içeriğini taşır; yanıt verme, aksiyon planı girme, kanıt yükleme ve süre uzatma talebi pencereleri üç kaynakta aynı ortak bileşenleri kullanır (`components/portal/YanitPenceresi.tsx`, `AksiyonPlaniPenceresi.tsx`, `KanitYuklemePenceresi.tsx`, `SureUzatmaPenceresi.tsx`).
  3. Eski birim sayfaları silinir; eski yollar `next.config.js` `redirects()` ile yeni yollara kalıcı yönlendirilir.
  4. Yalnızca `UNIT_RESPOND` yetkisine sahip ve başka modül yetkisi olmayan kullanıcı girişte doğrudan `/portal`'a yönlendirilir.
- **Kabul ölçütü:** `BIRIM_KULLANICISI` rolündeki kullanıcı girişte portal ana sayfasını görür ve üç kaynağın kaydını tek listede görür. `app/audit/unit`, `app/control/unit`, `app/risk/unit` klasörleri kalmaz.
- **Bağımlılık:** D-01, A-06e, A-06f, A-06g

## D-07 — Türkçe metin taraması

- **Öncelik:** YÜKSEK
- **Yer:** `frontend/app`, `frontend/components`, `frontend/lib`, `backend/src` (kullanıcıya dönen metinler, bildirim ve e-posta şablonları, PDF/Word metinleri)
- **Yapılacak:**
  1. Aşağıdaki aramaların her biri çalıştırılır; bulunan her sonuç `00-uygulama-kurallari.md` bölüm 3.1 sözlüğüne göre düzeltilir ya da (kod içi ad, yorum, konsol metni ise) olduğu gibi bırakılıp `uygulama-notlari.md`'de "metin değil" diye işaretlenir:
     ```bash
     grep -rnE "IIA|GIAS|ISO ?[0-9]|QAIP|SOX|Standart [0-9]|Standard [0-9]" frontend backend/src --include=*.ts --include=*.tsx
     grep -rnE "\b(CPE|SLA|KPI|KRI|KCI|RCSA|ToD|ToE|EDD|KYC|AML|PEP|SDN|CAE|BKS)\b" frontend/app frontend/components frontend/lib backend/src --include=*.ts --include=*.tsx
     grep -rnE "[Üü]nvan" frontend backend/src --include=*.ts --include=*.tsx
     grep -rn "A\.Ş\." frontend backend --include=*.ts --include=*.tsx --include=*.md --include=.env.example
     grep -rnE "kağıd|kağıt" frontend backend/src --include=*.ts --include=*.tsx
     grep -rnE "Dashboard|Cockpit|Overview|Timesheet|Whitelist|Blacklist|God Mode|Elite|Smart|Live\b|Approved|Rejected|Pending" frontend/app frontend/components backend/src --include=*.ts --include=*.tsx
     grep -rnE "akıllı|elit|kusursuz|devrim|tertemiz|mükemmel" -i frontend/app frontend/components backend/src --include=*.ts --include=*.tsx
     grep -rnE "Pharos (Audit|Control|Risk|Sanction|Admin)" frontend backend/src
     ```
  2. `frontend/lib/terminology.ts` içindeki `TERMS` ve `MODULE_TERMS` sabitleri: birim adları ve ünvanlar (`Teftiş Kurulu Müdürlüğü`, `Müfettiş Yardımcısı`, `Denetçi Yardımcısı` vb.) Ayarlar > Teşkilat ve Ünvanlar'dan okunacak şekilde değiştirilir (Y-05, Y-06); dosyada yalnızca kurumdan bağımsız terimler kalır (`tespitAdi: 'Bulgu'` gibi). `auditModule: 'Pharos Audit'` gibi satırlar madde D-05 ilk satırına göre değiştirilir.
- **Kabul ölçütü:** Madde 1'deki aramaların kalan sonuçlarının tamamı `uygulama-notlari.md`'de "metin değil" diye gerekçelendirilmiştir.
- **Bağımlılık:** D-05
