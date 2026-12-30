import {
    ArrowDown, ArrowUp, Ban, CalendarPlus, CheckCircle, ClipboardCheck, Copy, Download, Edit2, Eye, FileDown, FilePlus, FileText, FileUp, Gavel, History, LucideIcon,
    KeyRound, Link2, Unlock, LogOut, Maximize2, MessageSquare, MinusCircle, PauseCircle, PenTool, PlayCircle, Plus, RefreshCw, RotateCcw, Send, ShieldCheck, SlidersHorizontal, Trash2, Undo2, Upload, UserCheck, UserCog, Users, XCircle,
} from 'lucide-react';

export type IslemTonu = 'default' | 'success' | 'warning' | 'danger';

interface IslemTanimi { ad: string; simge: LucideIcon; ton: IslemTonu }
const i = (ad: string, simge: LucideIcon, ton: IslemTonu = 'default'): IslemTanimi => ({ ad, simge, ton });

/**
 * Bir kaydın üzerinde yapılabilen işlemlerin sözlüğü. Aynı işlem bütün modüllerde aynı ad, simge ve renkle görünür;
 * menüdeki sıra da buradaki sıradır. Yeni işlem gerekiyorsa önce anlamı karşılayan var mı diye bakılır, yoksa buraya eklenir.
 */
export const ISLEMLER = {
    // Görme
    incele: i('İncele', Eye), // kaydın ayrıntısını açar
    goruntule: i('Görüntüle', FileText), // dosyanın kendisini açar
    tamSayfa: i('Tam Sayfada Aç', Maximize2),
    gecmis: i('Geçmiş', History),
    surumler: i('Sürümler', History),
    revizyonNotlari: i('Revizyon Notları', MessageSquare),
    // Karar
    degerlendir: i('Değerlendir', ClipboardCheck),
    katilimBildir: i('Katılımı Bildir', FileUp),
    katilimKaydet: i('Katılımı Kaydet', UserCheck),
    kararVer: i('Karar Ver', Gavel),
    dogrula: i('Doğrula', ShieldCheck),
    gozdenGecir: i('Gözden Geçir', ClipboardCheck),
    onayaGonder: i('Onaya Gönder', Send),
    imzala: i('İmzala', PenTool),
    imzayaGonder: i('İmzaya Gönder', Send),
    onayla: i('Onayla', CheckCircle, 'success'),
    revizyonIste: i('Revizyon İste', Undo2, 'warning'),
    reddet: i('Reddet', XCircle, 'danger'),
    // Değiştirme
    duzenle: i('Düzenle', Edit2),
    limitDuzenle: i('Limitleri Düzenle', SlidersHorizontal),
    ata: i('Birime Ata', UserCheck),
    devret: i('Görevi Devret', Users), // tek denetim görevi
    isleriDevret: i('İşleri Devret', Users), // kişinin modüldeki bütün açık işleri
    rolDegistir: i('Rolleri Değiştir', UserCog),
    adDegistir: i('Kullanıcı Adını Değiştir', Edit2),
    sifreSifirla: i('Şifre Sıfırla', KeyRound),
    kilitAc: i('Kilidi Aç', Unlock),
    sirketeBagla: i('Şirket Hesabına Bağla', Link2),
    kopyala: i('Örnek Alarak Yeni Rol', Copy),
    denetimAc: i('Denetimi Aç', CalendarPlus),
    incelemeAc: i('İnceleme Aç', FilePlus),
    planaEkle: i('Plana Ekle', CalendarPlus),
    denetimPlanla: i('Denetim Planla', CalendarPlus),
    kanitYukle: i('Kanıt Yükle', Upload),
    surumYukle: i('Yeni Sürüm Yükle', FileUp),
    guncelle: i('Güncelle', RefreshCw),
    komiteyeGonder: i('Komiteye Gönder', Send),
    altBirimEkle: i('Alt Birim Ekle', Plus),
    birimeBagla: i('Birime Bağla', Link2),
    kadroyaBagla: i('Ünvana Bağla', Link2),
    secenegeBagla: i('Seçeneğe Bağla', Link2),
    listeyeEkle: i('Listeye Ekle', Plus),
    yukariAl: i('Yukarı Al', ArrowUp),
    asagiAl: i('Aşağı Al', ArrowDown),
    // Dışarı alma
    indir: i('İndir', Download),
    pdfIndir: i('PDF İndir', Download),
    wordIndir: i('Word İndir', FileDown),
    // Geri alma ve kaldırma; menüde bir çizgiyle ayrılır
    geriYukle: i('Geri Yükle', RotateCcw),
    yenidenGonder: i('Yeniden Gönder', Send),
    yenidenIncele: i('Yeniden İncele', RotateCcw, 'warning'),
    oturumKapat: i('Oturumları Kapat', LogOut, 'warning'),
    etkinlestir: i('Etkinleştir', PlayCircle, 'success'),
    pasifeAl: i('Pasife Al', PauseCircle, 'danger'),
    geriCek: i('Geri Çek', Undo2, 'danger'),
    iptalEt: i('İptal Et', Ban, 'danger'),
    cikar: i('Çıkar', MinusCircle, 'danger'),
    sil: i('Sil', Trash2, 'danger'),
    kaliciSil: i('Kalıcı Sil', Trash2, 'danger'),
} as const satisfies Record<string, IslemTanimi>;

export type IslemKodu = keyof typeof ISLEMLER;

const SIRA = new Map(Object.keys(ISLEMLER).map((kod, sira) => [kod, sira]));
export const islemSirasi = (kod: IslemKodu) => SIRA.get(kod) ?? 0;
