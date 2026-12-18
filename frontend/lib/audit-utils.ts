// PDF kütüphaneleri yalnızca dışa aktarma fonksiyonlarında dinamik olarak yüklenir
import { ORG } from './org-config';
import type { AuditStaff } from './audit-api';
import {
    getRiskColorHex,
    getRiskBadgeClass as _getRiskBadgeClass,
    getRiskScoreColor as _getRiskScoreColor,
    getRiskLevelFromScore as _getRiskLevelFromScore,
} from './risk-colors';
import { formatDate, formatDateTime, formatPhone, getPhotoUrl } from './format-utils';
export { formatDate, formatDateTime, formatPhone, getPhotoUrl };

/** Merkezi denetim kodu gösterimi. Ham veritabanı kimliği asla ekrana basılmaz. */
export const AUDIT_CODE_PLACEHOLDER = 'Kod Atanmamış';
export const getAuditCode = (audit: any, fallback: string = AUDIT_CODE_PLACEHOLDER): string => {
    const code = audit?.auditCode || audit?.code;
    return code && String(code).trim() && String(code) !== 'undefined' ? String(code) : fallback;
};

export const extractYear = (dateValue: any) => {
    if (!dateValue) return null;
    const d = new Date(dateValue);
    if (isNaN(d.getTime())) return null;
    return d.getFullYear().toString();
};

export const filterByYear = (items: any[], dateFieldPriorities: string[], selectedYear: string) => {
    if (selectedYear === 'Tümü') return items;
    return items.filter(item => {
        // Check fields in priority order to prevent duplicate multi-year counting
        for (const field of dateFieldPriorities) {
            if (item[field]) {
                return extractYear(item[field]) === selectedYear;
            }
        }
        return false;
    });
};

// Eski Durum Renkleri - HEX formatı (stil nitelikleri için)
export const getStatusColor = (status: string): string => {
    switch (status) {
        case 'Devam Ediyor': return '#3b82f6';
        case 'Planlandı': return '#8b5cf6';
        case 'Taslak': return '#94a3b8';
        case 'İptal Edildi': return '#ef4444';
        case 'Raporlanıyor': return '#f59e0b';
        case 'Gözden Geçirme': return '#8b5cf6';
        case 'Açık': return '#ef4444';
        case 'Kapalı': return '#10b981';
        case 'Onaylandı': return '#10b981';
        case 'Risk Kabul Edildi': return '#8b5cf6';
        case 'Onayda': return '#f59e0b';
        case 'Reddedildi': return '#ef4444';
        case 'Yeni': return '#3b82f6';
        case 'İnceleniyor': return '#f59e0b';
        case 'Etkin': return '#10b981';
        case 'Gelişime Açık': return '#f59e0b';
        case 'Yetersiz': return '#ef4444';

        // Bulgu Özel Durumları
        case 'Gözden Geçirme Bekliyor': return '#a855f7'; // Purple-500 (Supervisor Review)
        case 'Onay Bekliyor': return '#f59e0b'; // Amber
        case 'Kapalı (Mutabık Değil)': return '#ea580c'; // Dark Orange
        case 'Tebliğ Edildi': return '#8b5cf6'; // Violet (Matching StatusBadge)
        case 'Birim Yanıtladı': return '#06b6d4'; // Cyan
        case 'Takip Ediliyor': return '#3b82f6'; // Blue (Monitoring)
        case 'Doğrulama Bekliyor': return '#f97316'; // Orange
        case 'Revizyon Gerekli': return '#f59e0b'; // Amber
        case 'Risk Kabul Edildi': return '#f97316'; // Orange
        case 'Cevaplandı': return '#06b6d4'; // Cyan
        case 'Mutabık Değil': return '#f97316'; // Orange
        case 'Düzeltme İstendi': return '#f59e0b'; // Amber
        case 'Tekrar Tebliğ Onayda': return '#d946ef'; // Pink/Fuchsia
        case 'İptal': return '#ef4444'; // Red
        case 'Denetim Esnasında Giderildi': return '#14b8a6'; // Teal

        default: return '#64748b'; // Gray-500
    }
};

// Unified Status Badge Classes - SINGLE SOURCE OF TRUTH for Tailwind classes
export const getStatusBadgeClass = (status: string): string => {
    switch (status) {
        // Taslak / Başlangıç Durumları
        case 'Taslak': return 'bg-gray-100 text-gray-600';
        case 'Açık': return 'bg-red-100 text-red-600';

        // Onay Akışı
        case 'Gözden Geçirme Bekliyor': return 'bg-purple-100 text-purple-700 border-purple-200';
        case 'Onay Bekliyor': return 'bg-amber-100 text-amber-700';
        case 'Gözden Geçirme': return 'bg-purple-100 text-purple-700';
        case 'Onaylandı': return 'bg-green-100 text-green-700';
        case 'Reddedildi': return 'bg-red-100 text-red-600';
        case 'Düzeltme İstendi': return 'bg-red-100 text-red-600';

        // Tebliğ Durumları
        case 'Tebliğ Edildi': return 'bg-violet-100 text-violet-800 border-violet-200';
        case 'Birim Yanıtladı': return 'bg-cyan-100 text-cyan-800 border-cyan-200';
        case 'Cevaplandı': return 'bg-cyan-100 text-cyan-800 border-cyan-200';

        // İzleme Durumu (UDS Uyumlu)
        case 'Takip Ediliyor': return 'bg-blue-100 text-blue-800 border-blue-200';

        // Doğrulama Durumları
        case 'Doğrulama Bekliyor': return 'bg-orange-100 text-orange-800 border-orange-200';
        case 'Revizyon Gerekli': return 'bg-amber-100 text-amber-800 border-amber-200';

        // Kapalı Durumlar
        case 'Tamamlandı': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
        case 'Kapalı': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
        case 'Kapalı (Mutabık Değil)': return 'bg-emerald-50 text-emerald-700 border-emerald-100';

        // Risk / İstisna Durumları
        case 'Risk Kabul Edildi': return 'bg-orange-100 text-orange-800 border-orange-200';
        case 'Mutabık Değil': return 'bg-orange-100 text-orange-800 border-orange-200';

        // Denetim Esnasında Giderilen Bulgular
        case 'Denetim Esnasında Giderildi': return 'bg-teal-100 text-teal-800 border-teal-200';

        // Denetim Durumları
        case 'Devam Ediyor': return 'bg-blue-100 text-blue-800 border-blue-200';
        case 'Planlandı': return 'bg-indigo-100 text-indigo-800 border-indigo-200';
        case 'Raporlanıyor': return 'bg-amber-100 text-amber-800 border-amber-200';

        // İptal Durumları
        case 'İptal': return 'bg-red-100 text-red-800 border-red-200';
        case 'İptal Edildi': return 'bg-red-100 text-red-800 border-red-200';

        // Diğer
        case 'Yeni': return 'bg-blue-100 text-blue-800 border-blue-200';
        case 'İnceleniyor': return 'bg-amber-100 text-amber-800 border-amber-200';
        case 'Tekrar Tebliğ Onayda': return 'bg-fuchsia-100 text-fuchsia-700';

        default: return 'bg-gray-100 text-gray-600';
    }
};

// Risk Renkleri - Merkezi frontend/lib/risk-colors.ts Tek Kaynağına Delege Edilir
// (Düşük=Sarı, Orta=Turuncu, Yüksek=Kırmızı, Kritik=Bordo)
export const getRiskColor = getRiskColorHex;
export const getRiskBadgeClass = _getRiskBadgeClass;
export const getRiskScoreColor = _getRiskScoreColor;
export const getRiskLevelFromScore = _getRiskLevelFromScore;

export const getAuditCycleFromScore = (score: number): number => {
    if (score >= 85) return 1;
    if (score >= 65) return 2;
    if (score >= 40) return 3;
    return 5;
};

// formatDate, formatDateTime, formatPhone ve getPhotoUrl merkezi ./format-utils modülünden re-export edilir.

// ============================================================
// LOG FORMATTING & SMART TEXT (Merkezi Log Ayrıştırıcıları)
// ============================================================

export const translateLogKey = (key: string): string => {
    const dictionary: Record<string, string> = {
        // Genel & Durum
        title: 'Başlık',
        name: 'Ad',
        description: 'Açıklama',
        details: 'Detay',
        status: 'Durum',
        oldStatus: 'Önceki Durum',
        newStatus: 'Yeni Durum',
        justification: 'Gerekçe',
        reason: 'Neden',
        deleteReason: 'Silme Nedeni',
        comment: 'Yorum',
        comments: 'Yorumlar',
        notes: 'Notlar',
        note: 'Not',
        result: 'Sonuç',
        conclusion: 'Sonuç',
        summary: 'Özet',
        type: 'Tür',
        category: 'Kategori',
        level: 'Seviye',
        priority: 'Öncelik',
        severity: 'Önem Seviyesi',
        risk: 'Risk Seviyesi',
        riskLevel: 'Risk Seviyesi',
        riskScore: 'Risk Skoru',
        score: 'Puan',
        frequency: 'Frekans',
        source: 'Kaynak',
        method: 'Yöntem',
        methodology: 'Metodoloji',
        // Denetim & Bulgu
        code: 'Kod',
        auditCode: 'Denetim Kodu',
        findingCode: 'Bulgu Kodu',
        period: 'Dönem',
        year: 'Yıl',
        quarter: 'Çeyrek',
        objective: 'Amaç',
        scope: 'Kapsam',
        criteria: 'Kriterler',
        condition: 'Mevcut Durum',
        rootCause: 'Kök Neden',
        effect: 'Etki',
        impact: 'Etki',
        recommendation: 'Öneri',
        recommendedAction: 'Önerilen Aksiyon',
        actionPlan: 'Aksiyon Planı',
        opinion: 'Denetim Görüşü',
        progress: 'İlerleme',
        financialImpact: 'Finansal Etki',
        isRecurring: 'Tekrarlayan Bulgu',
        isRepeatFinding: 'Tekrarlayan Bulgu',
        rootCauseCategory: 'Kök Neden Kategorisi',
        rootCauseSubCategory: 'Kök Neden Alt Kategorisi',
        findingType: 'Bulgu Türü',
        controlEffectiveness: 'Kontrol Etkinliği',
        isConfidential: 'Gizlilik',
        isDeleted: 'Silinme Durumu',
        auditId: 'Denetim Kaydı',
        findingId: 'Bulgu Kaydı',
        workpaperId: 'Çalışma Kağıdı',
        controlId: 'Kontrol Kaydı',
        riskId: 'Risk Kaydı',
        responsiblePersonId: 'Sorumlu Kişi',
        assignedUserId: 'Atanan Kullanıcı',
        submittedById: 'Gönderen Kullanıcı',
        approvedById: 'Onaylayan Kullanıcı',
        uploadedById: 'Yükleyen Kullanıcı',
        verifierId: 'Doğrulayan Kullanıcı',
        verifierName: 'Doğrulayan Kişi',
        verificationResult: 'Doğrulama Sonucu',
        verifiedAt: 'Doğrulama Tarihi',
        selfRating: 'Öz Değerlendirme Puanı',
        samplingMethod: 'Örnekleme Yöntemi',
        populationSize: 'Ana Kütle Boyutu',
        sampleSize: 'Örneklem Boyutu',
        deviationCount: 'Sapma Adedi',
        deviationRate: 'Sapma Oranı',
        tolerableRate: 'Kabul Edilebilir Sapma',
        expectedRate: 'Beklenen Sapma',
        confidenceLevel: 'Güven Düzeyi',
        testMethod: 'Test Yöntemi',
        effectiveness: 'Etkinlik',
        deficiencyType: 'Eksiklik Türü',
        conciliationStatus: 'Mutabakat Durumu',
        unitResponse: 'Birim Yanıtı',
        unitResponseReason: 'Birim Yanıt Gerekçesi',
        managerDecision: 'Yönetici Kararı',
        supervisorDecision: 'Gözetim Kararı',
        trackingCode: 'Takip Kodu',
        isAnonymous: 'Anonim Bildirim',
        changeSummary: 'Değişiklik Özeti',
        isActive: 'Aktiflik Durumu',
        isSystem: 'Sistem Kaydı',
        isLatest: 'Güncel Sürüm',
        filePath: 'Dosya Yolu',
        storedFileName: 'Sunucu Dosya Adı',
        mimeType: 'Dosya Biçimi',
        sha256Hash: 'SHA-256 Özet Kodu',
        esik_deger: 'Eşik Değer',
        kpi_kodu: 'KPI Kodu',
        senaryo_kodu: 'Senaryo Kodu',
        risk_seviyesi: 'Risk Seviyesi',
        onayDurumu: 'Onay Durumu',
        aksiyonTanimi: 'Aksiyon Tanımı',
        sorumluBirimId: 'Sorumlu Birim',
        terminTarihi: 'Termin Tarihi',
        kapanisGerekcesi: 'Kapanış Gerekçesi',
        tamamlanmaTarihi: 'Tamamlanma Tarihi',
        // Tarihler & Süreler
        date: 'Tarih',
        startDate: 'Başlangıç Tarihi',
        endDate: 'Bitiş Tarihi',
        plannedStartDate: 'Planlanan Başlangıç',
        plannedEndDate: 'Planlanan Bitiş',
        expectedStartDate: 'Beklenen Başlangıç',
        expectedEndDate: 'Beklenen Bitiş',
        actualStartDate: 'Gerçekleşen Başlangıç',
        actualEndDate: 'Gerçekleşen Bitiş',
        oldStart: 'Önceki Başlangıç',
        newStart: 'Yeni Başlangıç',
        oldEnd: 'Önceki Bitiş',
        newEnd: 'Yeni Bitiş',
        dueDate: 'Termin Tarihi',
        nextDueDate: 'Sonraki Planlanan Tarih',
        completedAt: 'Tamamlanma Tarihi',
        meetingDate: 'Toplantı Tarihi',
        createdAt: 'Oluşturulma Tarihi',
        updatedAt: 'Güncellenme Tarihi',
        deletedAt: 'Silinme Tarihi',
        totalHours: 'Toplam Saat',
        hours: 'Süre (Saat)',
        plannedDays: 'Planlanan Gün',
        actualDays: 'Gerçekleşen Gün',
        // Kişi, Birim & Yetki
        user: 'Kullanıcı',
        username: 'Kullanıcı Adı',
        displayName: 'Ad Soyad',
        firstName: 'Ad',
        lastName: 'Soyad',
        email: 'E-Posta',
        phone: 'Telefon',
        position: 'Ünvan',
        department: 'Birim / Departman',
        unit: 'Birim',
        unitName: 'Birim Adı',
        unitId: 'İlgili Birim',
        auditableUnitId: 'Denetlenen Birim',
        responsibleUnit: 'Sorumlu Birim',
        responsible: 'Sorumlu',
        owner: 'Sahibi',
        assignedTo: 'Atanan',
        supervisor: 'Gözetim Sorumlusu',
        supervisorId: 'Gözetim Sorumlusu',
        auditors: 'Müfettişler',
        team: 'Denetim Ekibi',
        participants: 'Katılımcılar',
        approvedBy: 'Onaylayan',
        rejectedBy: 'Reddeden',
        deletedBy: 'Silen Kullanıcı',
        creatorId: 'Oluşturan',
        roles: 'Roller',
        roleIds: 'Atanan Roller',
        permissions: 'Yetkiler',
        // Dosya & İletişim
        fileName: 'Dosya Adı',
        fileType: 'Dosya Türü',
        fileSize: 'Dosya Boyutu',
        fileUrl: 'Dosya Bağlantısı',
        version: 'Versiyon',
        location: 'Konum / Bağlantı',
        subject: 'Konu',
        recipient: 'Alıcı',
        sender: 'Gönderen',
        targetType: 'Hedef Türü',
        targetId: 'Hedef Kayıt',
        targetValue: 'Hedef Değer',
        resultValue: 'Gerçekleşen Değer',
        // Türkçe snake/camel alanlar
        durum: 'Durum',
        karar: 'Karar',
        gerekce: 'Gerekçe',
        aciklama: 'Açıklama',
        hedefTarih: 'Hedef Tarih',
        yeniTermin: 'Yeni Termin',
        eskiTermin: 'Önceki Termin',
        birimYaniti: 'Birim Yanıtı',
        mufettisGorusu: 'Müfettiş Görüşü',
        kararGerekce: 'Karar Gerekçesi',
        gerceklesenGun: 'Gerçekleşen Gün',
        planlananGun: 'Planlanan Gün',
    };
    if (dictionary[key]) return dictionary[key];
    // Bilinmeyen camelCase veya snake_case anahtarları okunabilir yap
    const spaced = key
        .replace(/_/g, ' ')
        .replace(/([a-zğüşöçı])([A-ZĞÜŞÖÇİ])/g, '$1 $2')
        .trim();
    return spaced.charAt(0).toLocaleUpperCase('tr-TR') + spaced.slice(1);
};

export const formatTargetType = (type: string): string => {
    const map: Record<string, string> = {
        'AUDIT': 'Denetim',
        'Audit': 'Denetim',
        'AUDITTEAM': 'Denetim Ekibi',
        'AuditTeam': 'Denetim Ekibi',
        'FINDING': 'Bulgu',
        'Finding': 'Bulgu',
        'ACTION': 'Aksiyon',
        'Action': 'Aksiyon',
        'USER': 'Kullanıcı',
        'User': 'Kullanıcı',
        'REPORT': 'Rapor',
        'Report': 'Rapor',
        'ATTACHMENT': 'Ek',
        'PROCESS': 'Süreç',
        'RISK': 'Risk',
        'CONTROL': 'Kontrol',
        'DOCUMENT': 'Doküman',
    };
    return map[type] || map[type?.toUpperCase()] || type;
};

const AUDIT_ACTION_LABELS: Record<string, string> = {
    'YENİ KAYIT': 'Oluşturuldu',
    'YENI KAYIT': 'Oluşturuldu',
    'YENİ KAYIT EKLENDİ': 'Oluşturuldu',
    'YENI KAYIT EKLENDI': 'Oluşturuldu',
    'CREATE': 'Oluşturuldu',
    'GÜNCELLEME': 'Güncellendi',
    'UPDATE': 'Güncellendi',
    'EDIT': 'Düzenlendi',
    'SİLME': 'Silindi',
    'SİLİNME': 'Silindi',
    'DELETE': 'Silindi',
    'VIEW': 'Görüntülendi',
    'READ': 'Görüntülendi',
    'APPROVE': 'Onaylandı',
    'MANAGE': 'Yönetildi',
    'SUPERVISE': 'Gözetim İşlemi',
    'SCAN': 'Tarama Yapıldı',
    'LOGIN': 'Sisteme Giriş',
    'LOGIN_SUCCESS': 'Başarılı Giriş',
    'LOGIN_FAILED': 'Hatalı Giriş',
    'LOGOUT': 'Sistemden Çıkış',
    'STATUS_CHANGE': 'Durum Değişikliği',
    'STATUS CHANGED': 'Durum Güncellendi',
    'TEAM MEMBER REMOVED': 'Ekip Üyesi Çıkarıldı',
    'TEAM MEMBER ADDED': 'Ekip Üyesi Eklendi',
    'ASSIGNMENT': 'Görev Ataması',
    'EVIDENCE_UPLOADED': 'Kanıt Yüklendi',
    'MESSAGE_SENT': 'Mesaj Gönderildi',
    'REPORT_VIEWED': 'Rapor Görüntülendi',
    'RAPOR_İNDİRİLDİ': 'Rapor İndirildi',
    'ÇALIŞMA_KAĞIDI_İNDİRİLDİ': 'Çalışma Kâğıdı İndirildi',
    'BULGU_GOZETIM_ONAYINA_GUNDERILDI': 'Bulgu Gözetim Onayına Gönderildi',
    'BULGU_GOZETIM_ONAYINA_GONDERILDI': 'Bulgu Gözetim Onayına Gönderildi',
    'BULGU_GOZETIM_ONAYLADI': 'Bulgu Gözetim Tarafından Onaylandı',
    'BULGU_GOZETIM_IADE_ETTI': 'Bulgu Gözetim Tarafından İade Edildi',
    'BULGU_MUDUR_ONAYLADI': 'Bulgu Müdür Tarafından Onaylandı',
    'BULGU_MUDUR_IADE_ETTI': 'Bulgu Müdür Tarafından İade Edildi',
    'BULGU_SURE_UZATMA_TALEBI_OLUSTURULDU': 'Bulgu Süre Uzatma Talebi Oluşturuldu',
    'MUTABAKAT_BIRIM_YANITI_GIRILDI': 'Birim Mutabakat Yanıtı Girildi',
    'MUTABAKAT_KARARI_VERILDI': 'Mutabakat Kararı Verildi',
    'KONTROL_TANIMI_OLUSTURULDU': 'Kontrol Tanımı Oluşturuldu',
    'KONTROL_TESTI_KAYDEDILDI': 'Kontrol Testi Kaydedildi',
    'KONTROL_EKSIKLIGI_GUNCELLESTI': 'Kontrol Eksikliği Güncellendi',
    'KONTROL_EKSIKLIGI_MUTABAKATA_GONDERILDI': 'Kontrol Eksikliği Mutabakata Gönderildi',
    'KONTROL_EKSIKLIGI_RESMEN_TEBLIG_EDILDI': 'Kontrol Eksikliği Resmen Tebliğ Edildi',
    'OTOMATIK_KONTROL_EKSIKLIGI_OLUSTURULDU': 'Otomatik Kontrol Eksikliği Oluşturuldu',
    'BIRIM_OZ_DEGERLENDIRMESI_GIRILDI': 'Birim Öz Değerlendirmesi Girildi',
    'OZ_DEGERLENDIRME_DOGRULANDI': 'Öz Değerlendirme Doğrulandı',
    'TEST_KANITI_YUKLENDI': 'Test Kanıtı Yüklendi',
    'TEST_KANITI_DEGERLENDIRILDI': 'Test Kanıtı Değerlendirildi',
    'RISK_ACTION_CREATED': 'Risk Aksiyonu Oluşturuldu',
    'RISK_ACTION_STATUS_UPDATED': 'Risk Aksiyon Durumu Güncellendi',
    'RISK_ACTION_EVIDENCE_UPLOADED': 'Risk Aksiyon Kanıtı Yüklendi',
    'RISK_ACTION_EVIDENCE_APPROVED': 'Risk Aksiyon Kanıtı Onaylandı',
    'RISK_ALERT_ASSIGNED': 'Risk Uyarısı Atandı',
    'RISK_ALERT_CLOSED': 'Risk Uyarısı Kapatıldı',
    'RISK_ALERT_UNIT_RESPONSE': 'Risk Uyarısı Birim Yanıtı Girildi',
    'RISK_ERKEN_UYARI': 'Risk Erken Uyarı Üretildi',
    'ETHICS_QUERY': 'Etik Bildirim Sorgulandı',
    'ETHICS_SUBMITTED': 'Etik Bildirim Gönderildi',
    'ETHICS_VIEWED': 'Etik Bildirim Görüntülendi',
    'ETHICS_NOTE_ADDED': 'Etik Bildirime Not Eklendi',
    'ETHICS_CLOSED': 'Etik Bildirim Kapatıldı',
    'ETHICS_CONFLICT_DECLARED': 'Çıkar Çatışması Beyan Edildi',
    'ETHICS_EMAIL_RECEIVED': 'Etik E-Posta Bildirimi Alındı',
    'ETHICS_ABUSE_WARNING': 'Etik Portal Suistimal Uyarısı',
    'ETHICS_ABUSE_CRITICAL': 'Etik Portal Kritik Güvenlik Uyarısı',
    'ETHICS_IP_CLEANUP': 'Etik IP Kayıt Temizliği',
    'KVKK_BASVURU_ALINDI': 'KVKK Başvurusu Alındı',
    'KVKK_BASVURU_GUNCELLENDI': 'KVKK Başvurusu Güncellendi',
    'KVKK_POLITIKA_OLUSTURULDU': 'KVKK Politikası Oluşturuldu',
    'KVKK_POLITIKA_GUNCELLENDI': 'KVKK Politikası Güncellendi',
    'KVKK_SURE_ASIMI': 'KVKK Süre Aşımı',
    'KVKK_SURE_DOLDU': 'KVKK Süresi Doldu',
    'PERSONEL_EGITIMI_EKLENDI': 'Personel Eğitimi Eklendi',
    'PERSONEL_EGITIMI_GUNCELLESTI': 'Personel Eğitimi Güncellendi',
    'PERSONEL_EGITIMI_SILINDI': 'Personel Eğitimi Silindi',
    'PERSONEL_IZNI_EKLENDI': 'Personel İzni Eklendi',
    'PERSONEL_IZNI_GUNCELLESTI': 'Personel İzni Güncellendi',
    'PERSONEL_IZNI_SILINDI': 'Personel İzni Silindi',
    'ROL_OLUSTURULDU': 'Rol Oluşturuldu',
    'ROL_SILINDI': 'Rol Silindi',
    'ROL_GERI_YUKLENDI': 'Rol Geri Yüklendi',
    'ROL_YETKILERI_GUNCELLESTI': 'Rol Yetkileri Güncellendi',
    'KULLANICI_ROLLERINI_GUNCELLE': 'Kullanıcı Rolleri Güncellendi',
    'AYRICALIKLI_ERISIM_BYPASS': 'Yönetici Yetkili Erişim',
    'BILGI_NOTU_URETILDI': 'Bilgi Notu Üretildi',
    'ESKALASYON': 'Üst Yönetime Eskalasyon',
    'HESAP_KİLİTLENDİ': 'Hesap Kilitlendi',
    'TARİHİ_GEÇMİŞ_GÜNCELLEME': 'Tarihi Geçmiş Kayıt Güncellendi',
};

export const formatAuditActionLabel = (action: string, targetType?: string): string => {
    if (!action) return '-';
    const trimmed = String(action).trim();
    const upperKey = trimmed.toUpperCase();

    let label = AUDIT_ACTION_LABELS[upperKey] || AUDIT_ACTION_LABELS[trimmed];

    if (!label) {
        if (trimmed.includes('_')) {
            label = trimmed
                .split('_')
                .filter(Boolean)
                .map((w) => w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1).toLocaleLowerCase('tr-TR'))
                .join(' ');
        } else {
            label = trimmed;
        }
    }

    if (targetType) {
        const targetLabel = formatTargetType(targetType);
        if (
            targetLabel &&
            !label.toLocaleLowerCase('tr-TR').startsWith(targetLabel.toLocaleLowerCase('tr-TR'))
        ) {
            return `${targetLabel} — ${label}`;
        }
    }

    return label;
};

export const formatLogDetails = (details: string): string => {
    if (!details) return '';
    let formatted = details;
    formatted = formatted.replace(/Audit updated/gi, 'Denetim bilgileri güncellendi');
    formatted = formatted.replace(/Audit created/gi, 'Yeni denetim oluşturuldu');
    formatted = formatted.replace(/Meeting scheduled/gi, 'Yeni toplantı planlandı');
    formatted = formatted.replace(/Meeting updated/gi, 'Toplantı güncellendi');
    formatted = formatted.replace(/Communication added/gi, 'Yeni iletişim kaydı eklendi');
    formatted = formatted.replace(/Team member added/gi, 'Ekibe yeni üye eklendi');
    formatted = formatted.replace(/Team member removed/gi, 'Ekip üyesi çıkarıldı');
    formatted = formatted.replace(/Attachment added/gi, 'Çalışma kâğıdı eklendi');
    formatted = formatted.replace(/Target updated: (.*)/gi, '$1 güncellendi');
    formatted = formatted.replace(/Değişiklikler: (.*)/gi, (match, p1) => {
        const translatedFields = p1.split(',').map((f: string) => translateLogKey(f.trim())).join(', ');
        return `Güncellenen alanlar: ${translatedFields}`;
    });
    formatted = formatted.replace(/Sistem üzerinde (.*?) nesnesine yönelik veri (.*?) işlemi yapıldı\./gi, (match, p1, p2) => {
        return `${formatTargetType(p1.trim())} modülünde başarıyla ${p2} işlemi gerçekleştirildi.`;
    });
    formatted = formatted.replace(/undefined ekipten çıkarıldı/gi, 'Belirtilmeyen bir kişi ekipten çıkarıldı');
    formatted = formatted.replace(/undefined/gi, 'Bilinmeyen Veri');
    return formatted;
};

import React from 'react';
export const renderSmartText = (text: string): React.ReactNode[] | null => {
    if (!text) return null;
    const parts = text.split(/([\w.-]+@[\w.-]+\.\w+)|(".*?")|([A-Z]{2,4}-\d{4}-\d{3,4})|(Alıcı:|Sorumlu:|Gerekçe:|Açıklama:)/g);
    return parts.map((part, i) => {
        if (!part) return null;
        if (/^[\w.-]+@[\w.-]+\.\w+$/.test(part)) return React.createElement('a', { key: i, href: `mailto:${part}`, className: "font-bold text-indigo-600 hover:text-indigo-800 hover:underline" }, part);
        if (/^".*"$/.test(part)) return React.createElement('span', { key: i, className: "font-bold text-slate-900 bg-slate-100/50 px-1 rounded mx-0.5" }, part);
        if (/^[A-Z]{2,4}-\d{4}-\d{3,4}$/.test(part)) return React.createElement('span', { key: i, className: "inline-flex items-center px-1.5 py-0.5 bg-slate-200/70 text-slate-700 text-[11px] font-bold rounded font-mono mx-0.5 border border-slate-300/50" }, part);
        if (/^(Alıcı:|Sorumlu:|Gerekçe:|Açıklama:)$/.test(part)) return React.createElement('span', { key: i, className: "font-extrabold text-slate-800" }, part);
        return React.createElement('span', { key: i }, part);
    });
};

// Holiday Cache
let holidayCache: Record<number, string[]> = {};

// Fetch public holidays for a given year
export const fetchPublicHolidays = async (year: number): Promise<string[]> => {
    if (holidayCache[year]) return holidayCache[year];

    try {
        const response = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/TR`);
        if (!response.ok) throw new Error('Failed to fetch holidays');
        const data = await response.json();
        const holidays = data.map((d: any) => d.date); // YYYY-MM-DD format
        holidayCache[year] = holidays;
        return holidays;
    } catch (error) {
        console.warn('Holiday fetch failed, defaulting to weekend exclusion only:', error);
        return [];
    }
};

// Calculate business days between two dates
export const calculateBusinessDays = async (startDate?: string, endDate?: string): Promise<number> => {
    if (!startDate || !endDate) return 0;

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (start > end) return 0;

    const yearStart = start.getFullYear();
    const yearEnd = end.getFullYear();

    // Fetch holidays for all involved years
    let holidays: string[] = [];
    for (let y = yearStart; y <= yearEnd; y++) {
        const h = await fetchPublicHolidays(y);
        holidays = [...holidays, ...h];
    }

    let count = 0;
    const curDate = new Date(start);

    while (curDate <= end) {
        const dayOfWeek = curDate.getDay();
        const isWeekend = dayOfWeek === 0 || dayOfWeek === 6; // Sunday=0, Saturday=6
        const dateString = curDate.toISOString().split('T')[0];
        const isHoliday = holidays.includes(dateString);

        if (!isWeekend && !isHoliday) {
            count++;
        }
        curDate.setDate(curDate.getDate() + 1);
    }

    return count;
};

// Eski senkron süre hesaplama (takvim günü) - Asenkronun zor olduğu yerlerde uyumluluk için
export const calculateDuration = (startDate?: string, endDate?: string): number => {
    if (!startDate || !endDate) return 0;
    try {
        const parseDateSafe = (val: string): Date => {
            const trMatch = String(val).trim().match(/^(\d{2})\.(\d{2})\.(\d{4})/);
            if (trMatch) {
                return new Date(Number(trMatch[3]), Number(trMatch[2]) - 1, Number(trMatch[1]));
            }
            return new Date(val);
        };
        const start = parseDateSafe(startDate);
        const end = parseDateSafe(endDate);
        if (isNaN(start.getTime()) || isNaN(end.getTime())) return 0;
        const diffTime = Math.max(0, end.getTime() - start.getTime());
        return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    } catch {
        return 0;
    }
};

// ============================================================
// M16: BULGU SÜRE ÖLÇÜMLERİ VE BİRİM KARNESİ
// ============================================================

// Risk seviyesine göre maksimum cevaplanma süreleri (iş günü)
export const SLA_TANIMLARI: Record<string, { cevaplanmaSuresi: number; gidermeHedefSuresi: number }> = {
    'Kritik': { cevaplanmaSuresi: 5, gidermeHedefSuresi: 30 },
    'Yüksek': { cevaplanmaSuresi: 10, gidermeHedefSuresi: 60 },
    'Orta': { cevaplanmaSuresi: 15, gidermeHedefSuresi: 90 },
    'Düşük': { cevaplanmaSuresi: 20, gidermeHedefSuresi: 180 },
};

// Bulgu cevaplanma süresi hesaplama (tebliğ tarihi → birim yanıt tarihi)
export const hesaplaCevaplanmaSuresi = (tebligTarihi?: string, yanitTarihi?: string): number | null => {
    if (!tebligTarihi || !yanitTarihi) return null;
    return calculateDuration(tebligTarihi, yanitTarihi);
};

// Bulgu giderilme süresi hesaplama (açılma tarihi → kapatılma tarihi)
export const hesaplaGiderulmeSuresi = (acilmaTarihi?: string, kapatilmaTarihi?: string): number | null => {
    if (!acilmaTarihi || !kapatilmaTarihi) return null;
    return calculateDuration(acilmaTarihi, kapatilmaTarihi);
};

// SLA uyum kontrolü
export const slaUyumKontrolu = (riskSeviyesi: string, gercekSure: number | null, slaAlani: 'cevaplanmaSuresi' | 'gidermeHedefSuresi'): 'uyumlu' | 'uyumsuz' | 'belirsiz' => {
    if (gercekSure === null) return 'belirsiz';
    const sla = SLA_TANIMLARI[riskSeviyesi];
    if (!sla) return 'belirsiz';
    return gercekSure <= sla[slaAlani] ? 'uyumlu' : 'uyumsuz';
};

// Bulgu yaşlandırma hesaplama (kaç gündür açık)
export const hesaplaBulguYasi = (acilmaTarihi?: string, kapanmaTarihi?: string): number => {
    if (!acilmaTarihi) return 0;
    const bitisTarihi = kapanmaTarihi || new Date().toISOString();
    return calculateDuration(acilmaTarihi, bitisTarihi);
};

// Birim Karnesi hesaplama yardımcısı
export interface BirimKarnesi {
    birimAdi: string;
    toplamBulgu: number;
    acikBulgu: number;
    kapaliBulgu: number;
    tekrarlayanBulgu: number;
    ortalamaCevaplanmaSuresi: number;
    ortalamaGiderulmeSuresi: number;
    slaUyumOrani: number; // yüzde
    riskDagilimi: Record<string, number>;
}

export const hesaplaBirimKarnesi = (birimAdi: string, bulgular: any[]): BirimKarnesi => {
    const birimBulgulari = bulgular.filter(b => b.unitName === birimAdi || b.department === birimAdi);
    const acik = birimBulgulari.filter(b => !['Tamamlandı', 'Kapalı', 'Risk Kabul Edildi', 'Denetim Esnasında Giderildi'].includes(b.status));
    const kapali = birimBulgulari.filter(b => ['Tamamlandı', 'Kapalı'].includes(b.status));
    const tekrarlayan = birimBulgulari.filter(b => b.isRepeatFinding || b.isRecurring);

    // Cevaplanma süreleri
    const cevaplanmaSureleri = birimBulgulari
        .map(b => hesaplaCevaplanmaSuresi(b.notifiedAt, b.respondedAt))
        .filter((s): s is number => s !== null);
    const ortCevaplanma = cevaplanmaSureleri.length > 0
        ? Math.round(cevaplanmaSureleri.reduce((a, b) => a + b, 0) / cevaplanmaSureleri.length)
        : 0;

    // Giderilme süreleri
    const giderulmeSureleri = kapali
        .map(b => hesaplaGiderulmeSuresi(b.createdAt, b.closedAt || b.updatedAt))
        .filter((s): s is number => s !== null);
    const ortGiderulme = giderulmeSureleri.length > 0
        ? Math.round(giderulmeSureleri.reduce((a, b) => a + b, 0) / giderulmeSureleri.length)
        : 0;

    // SLA uyum
    const slaKontrolleri = birimBulgulari.map(b => {
        const sure = hesaplaCevaplanmaSuresi(b.notifiedAt, b.respondedAt);
        return slaUyumKontrolu(b.riskLevel || b.risk || 'Orta', sure, 'cevaplanmaSuresi');
    }).filter(s => s !== 'belirsiz');
    const slaUyumlu = slaKontrolleri.filter(s => s === 'uyumlu').length;
    const slaOran = slaKontrolleri.length > 0 ? Math.round((slaUyumlu / slaKontrolleri.length) * 100) : 100;

    // Risk dağılımı
    const riskDagilimi: Record<string, number> = {};
    birimBulgulari.forEach(b => {
        const risk = b.riskLevel || b.risk || 'Belirtilmemiş';
        riskDagilimi[risk] = (riskDagilimi[risk] || 0) + 1;
    });

    return {
        birimAdi,
        toplamBulgu: birimBulgulari.length,
        acikBulgu: acik.length,
        kapaliBulgu: kapali.length,
        tekrarlayanBulgu: tekrarlayan.length,
        ortalamaCevaplanmaSuresi: ortCevaplanma,
        ortalamaGiderulmeSuresi: ortGiderulme,
        slaUyumOrani: slaOran,
        riskDagilimi,
    };
};

// Eski İş Akışı Yapılandırması (Durum Makinesi)
export const findingWorkflow: Record<string, any> = {
    'Taslak': {
        transitions: [
            { to: 'Onay Bekliyor', label: 'Onaya Gönder', role: 'Müfettiş', icon: 'Send', style: 'primary' },
            { to: 'İnceleme Bekliyor', label: 'İncelemeye Gönder (Çapraz İnceleme)', role: 'Müfettiş', icon: 'UserCheck', style: 'info' }
        ]
    },
    'Revizyon Gerekli': {
        transitions: [
            { to: 'Onay Bekliyor', label: 'Tekrar Onaya Gönder', role: 'Müfettiş', icon: 'Send', style: 'primary' },
            { to: 'İnceleme Bekliyor', label: 'Tekrar İncelemeye Gönder', role: 'Müfettiş', icon: 'UserCheck', style: 'info' }
        ]
    },
    'İnceleme Bekliyor': {
        transitions: [
            { to: 'İnceleme Tamamlandı', label: 'İncelemeyi Tamamla', role: 'İncelemeci', icon: 'CheckCircle', style: 'success' },
            { to: 'Revizyon Gerekli', label: 'Revize Et (İade)', role: 'İncelemeci', icon: 'RefreshCcw', style: 'warning', requireNote: true }
        ]
    },
    'İnceleme Tamamlandı': {
        transitions: [
            { to: 'Onay Bekliyor', label: 'Onaya Gönder (Gözetim)', role: 'Müfettiş', icon: 'Send', style: 'primary' }
        ]
    },
    'Onay Bekliyor': {
        transitions: [
            { to: 'Onaylandı', label: 'Onayla', role: 'Gözetim Sorumlusu', icon: 'CheckCircle', style: 'success' },
            { to: 'Revizyon Gerekli', label: 'Revize Et', role: 'Gözetim Sorumlusu', icon: 'History', style: 'danger', requireNote: true }
        ]
    },
    'Onaylandı': {
        transitions: [
            { to: 'Tebliğ Edildi', label: 'Tebliğ Et', role: 'Müfettiş', icon: 'Send', style: 'info' }
        ]
    },
    'Tebliğ Edildi': {
        transitions: [
            { to: 'Birim Yanıtladı', label: 'Birim Yanıtı Alındı', role: 'Sistem/Birim', icon: 'MessageSquare', style: 'secondary' }
        ]
    },
    'Birim Yanıtladı': {
        transitions: [
            { to: 'Takip Ediliyor', label: 'Takibe Al', role: 'Müfettiş', icon: 'Eye', style: 'primary', condition: 'isAgreed && hasActions' },
            { to: 'Tamamlandı', label: 'Doğrula ve Kapat', role: 'Müfettiş', icon: 'CheckCircle', style: 'success', condition: 'isAgreed && !hasActions' }
        ]
    },
    'Takip Ediliyor': {
        transitions: [
            { to: 'Doğrulama Bekliyor', label: 'Kanıt Yüklendi', role: 'Birim', icon: 'Upload', style: 'info' }
        ]
    },
    'Doğrulama Bekliyor': {
        transitions: [
            { to: 'Tamamlandı', label: 'Onayla ve Kapat', role: 'Müfettiş', icon: 'CheckCircle', style: 'success' },
            { to: 'Takip Ediliyor', label: 'Reddet', role: 'Müfettiş', icon: 'XCircle', style: 'danger', requireNote: true }
        ]
    },
    'Tamamlandı': { transitions: [] },
    'Kapalı': { transitions: [] },
    'Risk Kabul Edildi': { transitions: [] }
};

// Etik Bildirim Kategorileri - Tek Kaynak Doğruluk Noktası
export const ETHICS_CATEGORIES = [
    { value: 'Yolsuzluk', label: 'Yolsuzluk ve Rüşvet' },
    { value: 'Hırsızlık', label: 'Hırsızlık, Zimmet ve Varlıkların Kötüye Kullanımı' },
    { value: 'MaliSuclar', label: 'Mali Suçlar ve Kayıt Hileleri' },
    { value: 'Cikar', label: 'Çıkar Çatışması' },
    { value: 'Mobbing', label: 'Mobbing (Psikolojik Taciz)' },
    { value: 'Taciz', label: 'Cinsel Taciz ve Şiddet' },
    { value: 'Ayrimcilik', label: 'Ayrımcılık ve Eşitsizlik' },
    { value: 'BilgiGuvenligi', label: 'Bilgi Güvenliği ve KVKK İhlali' },
    { value: 'Tedarikci', label: 'Tedarikçi ve İş Ortağı İhlalleri' },
    { value: 'Mevzuat', label: 'Mevzuat ve Kurum Politikalarına Aykırılık' },
    { value: 'ISG', label: 'Çevre, İş Sağlığı ve Güvenliği' },
    { value: 'Itibar', label: 'Kurum İtibarını Zedeleyici Eylemler' },
    { value: 'Diger', label: 'Diğer' }
];

export const DISCIPLINARY_ACTIONS = [
    { value: 'Dikkat Çekme', label: 'Dikkat Çekme', subtitle: 'Madde 6 — Yazılı ikaz (ceza sayılmaz, özlük dosyasında tutulur)' },
    { value: 'İhtar', label: 'İhtar', subtitle: 'Madde 8 — Yazılı kusur bildirimi' },
    { value: 'Kınama', label: 'Kınama', subtitle: 'Madde 9 — Terfi 1 yıl engellenir' },
    { value: 'Ağır Kınama', label: 'Ağır Kınama', subtitle: 'Madde 10 — Terfi 2 yıl engellenir' },
    { value: 'İşten Çıkarma', label: 'İşten Çıkarma', subtitle: 'Madde 11 — İhbarsız ve tazminatsız haklı fesih' },
    { value: 'İkale / Bildirimli Fesih', label: 'İkale / Bildirimli Fesih', subtitle: 'Madde 11 — Disiplin Komitesi önerisi' },
    { value: 'Görevden Uzaklaştırma', label: 'Görevden Uzaklaştırma', subtitle: 'Madde 14 — Geçici tedbir (Teftiş teklifi + GM onayı)' },
    { value: 'Şirket Kaybı Tahsilatı', label: 'Şirket Kaybı Tahsilatı', subtitle: 'Madde 18 — Mali sorumluluk / zarar tahsilatı' },
    { value: 'Savcılığa Suç Duyurusu', label: 'Savcılığa Suç Duyurusu', subtitle: 'Madde 5 / 17 / 18 — Yargı yoluna başvuru' },
];

export const INVESTIGATION_DISCIPLINARY_OPTIONS = [
    { value: 'Karar Bekleniyor', label: 'Karar Bekleniyor' },
    { value: 'Disiplin Cezası Gerekli Görülmedi', label: 'Disiplin Cezası Gerekli Görülmedi' },
    ...DISCIPLINARY_ACTIONS,
];

export const generateSamplingReport = async (plan: any) => {
    const { jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');
    const { PDF_COLORS, applyPdfTemplate, drawPdfSectionHeader, getPdfContentStartY, getPdfSafeBottom, registerCorporateArialFont, getPdfFontFamily } = await import('./pdf-theme');

    const doc = new jsPDF({ orientation: "landscape" });
    await registerCorporateArialFont(doc);
    const font = getPdfFontFamily();
    const pageWidth = doc.internal.pageSize.width;
    const reportTitle = 'Denetim Örnekleme Raporu';
    const contentStartY = getPdfContentStartY(doc);
    const safeBottom = getPdfSafeBottom(doc);

    // ----- METADATA SECTION -----
    let currentY = contentStartY;

    currentY = drawPdfSectionHeader(doc, 'Denetim Kapsamı ve Örneklem Parametreleri', currentY);

    const details = [
        ["Denetim Görevi", plan.auditName || '-'],
        ["Veri Seti (Popülasyon)", plan.title || '-'],
        ["Seçim Yöntemi", plan.method || '-'],
        ["Örneklem Durumu", plan.status || '-'],
    ];

    const metrics = [
        ["Toplam Kayıt (N)", plan.populationSize?.toLocaleString() || '-'],
        ["Örneklem Çapı (n)", plan.sampleSize?.toLocaleString() || '-'],
        ["Güven Aralığı", `%${plan.confidenceLevel || '-'}`],
        ["Hata Payı Toleransı", `%${plan.errorRate || '-'}`],
    ];

    autoTable(doc, {
        startY: currentY,
        body: details,
        theme: 'plain',
        styles: { font, fontSize: 9.5, cellPadding: 2, textColor: [75, 85, 99] },
        columnStyles: { 0: { font, fontStyle: 'bold', cellWidth: 50, textColor: PDF_COLORS.text as any } },
        margin: { left: 14 },
        tableWidth: pageWidth / 2 - 20
    });

    autoTable(doc, {
        startY: currentY,
        body: metrics,
        theme: 'plain',
        styles: { font, fontSize: 9.5, cellPadding: 2, textColor: [75, 85, 99] },
        columnStyles: { 0: { font, fontStyle: 'bold', cellWidth: 50, textColor: PDF_COLORS.text as any } },
        margin: { left: pageWidth / 2 },
        tableWidth: pageWidth / 2 - 20
    });

    currentY = Math.max((doc as any).lastAutoTable.finalY + 15, currentY + 40);

    // ----- INSPECTOR EVALUATION / TEST RESULTS -----
    currentY = drawPdfSectionHeader(doc, 'Müfettiş İnceleme Bulguları & Değerlendirmeler', currentY);

    doc.setFontSize(10);
    doc.setFont(font, "normal");
    doc.setTextColor(...PDF_COLORS.textSecondary);
    doc.text(
        "Aşağıdaki tablo, oluşturulan örneklem listesi üzerinde yapılan iç denetim testlerinin özet sonuçlarını içermektedir.",
        14, currentY, { maxWidth: pageWidth - 28, align: 'justify' }
    );

    currentY += 12;

    const results = [
        ["Kontrol Esaslarından Sapan Kayıt Sayısı", `${plan.deviationsFound?.toString() || "0"} adet işlemde standartlara aykırılık ve istisna tespit edilmiştir.`],
        ["Genel Test Sonucu ve Özeti", plan.testResult ? plan.testResult : "Detaylı test sonuçları sisteme henüz girilmemiştir."],
        ["Müfettiş Nihai Kanaati", plan.conclusions ? plan.conclusions : "İnceleme Bekliyor (Henüz değerlendirilmedi)"]
    ];

    autoTable(doc, {
        startY: currentY,
        head: [['Müfettiş Analizi / Kriter', 'Değerlendirme Özeti ve Gerekçeler']],
        body: results,
        theme: 'grid',
        headStyles: { fillColor: PDF_COLORS.primary as any, textColor: PDF_COLORS.white as any, fontStyle: 'bold' },
        styles: { fontSize: 9, cellPadding: 4, lineColor: PDF_COLORS.border as any, lineWidth: 0.3 },
        columnStyles: { 0: { cellWidth: 80, fontStyle: 'bold', textColor: PDF_COLORS.textSecondary as any } },
        alternateRowStyles: { fillColor: PDF_COLORS.bgLight as any },
    });

    currentY = (doc as any).lastAutoTable.finalY + 15;

    // ----- SAMPLE DATA TABLE -----
    if (plan.selectedItems) {
        try {
            const items = JSON.parse(plan.selectedItems);
            if (Array.isArray(items) && items.length > 0) {
                if (currentY > doc.internal.pageSize.height - safeBottom) {
                    doc.addPage();
                    currentY = contentStartY;
                }

                currentY = drawPdfSectionHeader(doc, `Detaylı Örneklem Matrisi (${items.length} Kayıt)`, currentY);

                const allHeaders = Object.keys(items[0]);
                const displayHeaders = ['Sıra No', ...allHeaders.slice(0, 6), 'Müfettiş Notu'];

                const tableRows = items.map((row: any, idx: number) => {
                    const rowData = [
                        (idx + 1).toString(),
                        ...allHeaders.slice(0, 6).map(h => {
                            let val = row[h];
                            if (val === null || val === undefined) return '-';
                            const strVal = val.toString();
                            return strVal.length > 25 ? strVal.substring(0, 22) + '...' : strVal;
                        }),
                        ""
                    ];
                    return rowData;
                });

                autoTable(doc, {
                    startY: currentY,
                    margin: { top: contentStartY, bottom: safeBottom, left: 14, right: 14 },
                    head: [displayHeaders],
                    body: tableRows,
                    theme: 'grid',
                    headStyles: { font, fillColor: PDF_COLORS.primaryDark as any, textColor: PDF_COLORS.white as any, fontStyle: 'bold' },
                    styles: { font, fontSize: 8, cellPadding: 3, overflow: 'linebreak', lineColor: PDF_COLORS.border as any, lineWidth: 0.3 },
                    alternateRowStyles: { fillColor: PDF_COLORS.bgLight as any },
                    columnStyles: { [displayHeaders.length - 1]: { cellWidth: 50 } }
                });

                currentY = (doc as any).lastAutoTable.finalY + 10;

                if (allHeaders.length > 6) {
                    doc.setFontSize(8);
                    doc.setTextColor(...PDF_COLORS.danger);
                    doc.setFont(font, "bold");
                    doc.text(`* Sisteme yüklenen veri setinde daha fazla kolon (${allHeaders.length}) mevcuttur. Tam veri için Excel raporunu kullanınız.`, 14, currentY);
                }
            }
        } catch (e) {
            console.error("PDF data table parsing error", e);
        }
    }

    // ----- SIGNATURE AREA -----
    if (currentY > doc.internal.pageSize.height - safeBottom - 20) {
        doc.addPage();
        currentY = contentStartY;
    } else {
        currentY = Math.max((doc as any).lastAutoTable?.finalY + 16 || currentY + 16, currentY);
    }

    doc.setFontSize(10);
    doc.setTextColor(...PDF_COLORS.text);
    doc.setFont(font, "bold");
    doc.text("Hazırlayan / İmza", pageWidth - 70, currentY);
    doc.setFont(font, "normal");
    doc.setFontSize(9.5);
    doc.text("Ad Soyad: ................................", pageWidth - 70, currentY + 12);
    doc.text("Tarih: ....../....../...........", pageWidth - 70, currentY + 22);
    doc.setDrawColor(...PDF_COLORS.border);
    doc.line(pageWidth - 70, currentY + 35, pageWidth - 14, currentY + 35);

    // Apply unified template
    applyPdfTemplate(doc, reportTitle);

    const safePlanTitle = String(plan.title || 'Rapor').replace(/[\\/:*?"<>|]/g, '').trim() || 'Rapor';
    doc.save(`Denetim Örnekleme Raporu - ${safePlanTitle}.pdf`);
};

export const exportSamplingPlans = async (plans: any[]) => {
    const { jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');
    const { PDF_COLORS, applyPdfTemplate, drawPdfSectionHeader, PDF_CONTENT_START_Y, registerCorporateArialFont, getPdfFontFamily } = await import('./pdf-theme');

    const doc = new jsPDF('p', 'pt', 'a4');
    await registerCorporateArialFont(doc);
    const font = getPdfFontFamily();
    const reportTitle = 'Örnekleme Planları Listesi';
    let y = PDF_CONTENT_START_Y;

    y = drawPdfSectionHeader(doc, reportTitle, y);

    const rows = plans.map(p => [
        p.auditName,
        p.title,
        p.method,
        p.populationSize,
        p.sampleSize,
        `%${p.confidenceLevel}`,
        p.status
    ]);

    autoTable(doc, {
        startY: y,
        margin: { left: 36, right: 36 },
        head: [['Denetim', 'Popülasyon', 'Yöntem', 'Pop. N', 'Örnek n', 'Güven', 'Durum']],
        body: rows,
        headStyles: { fillColor: PDF_COLORS.primary as any, textColor: PDF_COLORS.white as any, fontStyle: 'bold', font, fontSize: 10 },
        styles: { font, fontSize: 9.5, lineColor: PDF_COLORS.border as any, lineWidth: 0.3 },
        alternateRowStyles: { fillColor: PDF_COLORS.bgLight as any },
    });

    applyPdfTemplate(doc, reportTitle);
    doc.save("Örnekleme Planları Listesi.pdf");
};

export const generateEnhancedSamplingExcel = async (plan: any, rawData?: any[]) => {
    const XLSX = await import('xlsx');
    const workbook = XLSX.utils.book_new();

    // 1. SUMMARY SHEET
    const summaryData = [
        ["DENETİM ÖRNEKLEME RAPORU ÖZETİ", ""],
        ["Oluşturulma Tarihi", new Date().toLocaleString('tr-TR')],
        ["", ""],
        ["GENEL BİLGİLER", ""],
        ["Denetim / Birim", plan.auditName || "-"],
        ["Popülasyon Tanımı", plan.title || "-"],
        ["Örnekleme Yöntemi", plan.method || "-"],
        ["Durum", plan.status || "-"],
        ["", ""],
        ["İSTATİSTİKSEL PARAMETRELER", ""],
        ["Popülasyon Büyüklüğü (N)", plan.populationSize || 0],
        ["Örneklem Çapı (n)", plan.sampleSize || 0],
        ["Güven Düzeyi", `%${plan.confidenceLevel || 95}`],
        ["Kabul Edilebilir Hata Oranı", `%${plan.errorRate || 5}`],
        ["", ""],
        ["TEST SONUÇLARI VE DEĞERLENDİRME", ""],
        ["Bulunan Sapma Sayısı", plan.deviationsFound ?? "-"],
        ["Gözlemlenen Sapma Oranı", plan.observedDeviationRate !== undefined ? `%${plan.observedDeviationRate}` : "-"],
        ["Nihai Kanaat", plan.conclusions || "-"],
        ["Değerlendirme Özeti", plan.testResult || "-"],
        ["", ""],
        ["Örneklem Notları", plan.notes || "-"]
    ];

    const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
    
    // Style summary sheet (basic column width)
    summarySheet['!cols'] = [{ wch: 30 }, { wch: 80 }];

    XLSX.utils.book_append_sheet(workbook, summarySheet, "Örneklem Özeti");

    // 2. SAMPLE SHEET
    let sampleItems = [];
    if (plan.selectedItems) {
        try {
            sampleItems = typeof plan.selectedItems === 'string' ? JSON.parse(plan.selectedItems) : plan.selectedItems;
        } catch (e) {
            console.error("Örneklem verisi ayrıştırılamadı", e);
        }
    }

    if (Array.isArray(sampleItems) && sampleItems.length > 0) {
        // Flatten nested objects if any
        const flatSample = sampleItems.map(item => {
            const flat: any = {};
            Object.entries(item).forEach(([key, val]) => {
                if (typeof val === 'object' && val !== null) {
                    const str = JSON.stringify(val);
                    // Excel hard limit: 32,767 characters per cell. Limit to 32,700 for safety.
                    flat[key] = str.length > 32700 ? str.substring(0, 32700) + '... [KIRPILDI]' : str;
                } else {
                    const strVal = String(val ?? '');
                    flat[key] = strVal.length > 32700 ? strVal.substring(0, 32700) + '... [KIRPILDI]' : val;
                }
            });
            return flat;
        });

        const sampleSheet = XLSX.utils.json_to_sheet(flatSample);
        XLSX.utils.book_append_sheet(workbook, sampleSheet, "Örneklem");
    }

    // 3. RAW DATA SHEET (HAM VERİ)
    if (Array.isArray(rawData) && rawData.length > 0) {
        const rawSheet = XLSX.utils.json_to_sheet(rawData);
        XLSX.utils.book_append_sheet(workbook, rawSheet, "Ham Veri");
    }

    // Download the workbook
    const safeTitle = String(plan.title || 'Detay')
        .replace(/[\\/:*?"<>|]/g, '-')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 40) || 'Detay';
    const fileName = `Örneklem Raporu - ${safeTitle}.xlsx`;
    XLSX.writeFile(workbook, fileName);
};

// Skill Engine: Dinamik Yetkinlik Hesaplama Motoru (Auto-Scoring - Teammate/Pentana Standardı)
export const calculateDynamicSkills = (row: AuditStaff) => {
    // 1. Temel Puanlar (Yöneticinin manuel verdiği baz puanlar)
    let baseSkills: Record<string, number> = {};
    try {
        baseSkills = JSON.parse(row.skills || '{}');
    } catch (e) {
        baseSkills = {};
    }

    const hybridSkills: Record<string, { total: number, base: number, bonus: number, reasons: string[] }> = {};
    const keys = ['risk_assessment', 'it_audit', 'financial_audit', 'data_analysis', 'reporting_english'];
    
    // Eğitim (CPE) Puanı Hesaplama Algoritması İçin Veri Toplama
    let dataHours = 0;
    let itHours = 0;
    let riskHours = 0;

    const currentYear = new Date().getFullYear();

    if (row.trainings && Array.isArray(row.trainings)) {
        row.trainings.forEach(t => {
            // Yıl Sonu Devir İşlemi: Yalnızca mevcut yıla ait CPE eğitimleri Dinamik Puanı etkiler
            const tDateStr = t.date || t.startDate || t.endDate;
            let tYear = currentYear; // Tarih yoksa varsayılan olarak kabul et
            if (tDateStr) {
                const d = new Date(tDateStr);
                if (!isNaN(d.getTime())) {
                    tYear = d.getFullYear();
                }
            }

            // Geçmiş yıllara ait eğitimler arşivlenir, bu yılın Dinamik Çarpanına katılmaz
            if (tYear !== currentYear) return;

            const rawH = Number(t.duration || t.hours || t.cpeCredits || 0);
            const h = Number.isFinite(rawH) && rawH > 0 ? rawH : 0;
            const name = (t.name || t.title || '').toLocaleLowerCase('tr-TR');
            if (name.includes('veri') || name.includes('data') || name.includes('sql') || name.includes('analiz') || name.includes('analitik') || name.includes('python') || name.includes('yapay zeka') || name.includes(' ai') || name.includes('machine learning') || name.includes('powerbi') || name.includes('tableau')) dataHours += h;
            if (name.includes('siber') || name.includes('it ') || name.includes('bt ') || name.includes('bilgi') || name.includes('cyber') || name.includes('network') || name.includes('ağ') || name.includes('pentest')) itHours += h;
            if (name.includes('risk') || name.includes('kontrol') || name.includes('mevzuat') || name.includes('uyum') || name.includes('compliance') || name.includes('fraud') || name.includes('suistimal') || name.includes('denetim') || name.includes('tfş') || name.includes('bddk')) riskHours += h;
        });
    }

    keys.forEach(key => {
        const rawBase = Number(baseSkills[key] || 0);
        const base = Number.isFinite(rawBase) ? rawBase : 0;
        let bonus = 0;
        const reasons: string[] = [];

        // Kıdem / Tecrübe Katsayısı
        let titleBonus = 0;
        if (row.title?.includes('Kıdemli')) {
            titleBonus = 0.5;
            reasons.push('Kıdem Katsayısı (+0.5)');
        } else if (row.title?.includes('Başmüfettiş') || row.title?.includes('Müdür') || row.title?.includes('CAE') || row.title?.includes('Yönetici') || row.title?.includes('Başkan')) {
            titleBonus = 1.0;
            reasons.push('Yönetici Katsayısı (+1.0)');
        } else {
            reasons.push('Ünvan/Kıdem Katsayısı (+0.0)');
        }
        bonus += titleBonus;

        // Eğitim (CPE) Bazlı Otomatik Katsayı Puan (Her 15 saatte +0.5)
        let eduBonus = 0;
        let eduName = '';
        
        if (key === 'data_analysis') {
            eduBonus = Math.min(1.0, Math.floor(dataHours / 15) * 0.5);
            eduName = 'Veri Analitiği Eğitimi (CPE)';
        } else if (key === 'it_audit') {
            eduBonus = Math.min(1.0, Math.floor(itHours / 15) * 0.5);
            eduName = 'Siber Güvenlik Eğitimi (CPE)';
        } else if (key === 'risk_assessment') {
            eduBonus = Math.min(1.0, Math.floor(riskHours / 15) * 0.5);
            eduName = 'Risk/Kontrol Eğitimi (CPE)';
        } else if (key === 'financial_audit') {
            eduName = 'Finansal Denetim Eğitimi (CPE)';
        } else if (key === 'reporting_english') {
            eduName = 'Raporlama Eğitimi (CPE)';
        }

        bonus += eduBonus;
        reasons.push(`${eduName} (+${eduBonus.toFixed(1)})`);

        // Final Puanı max limiti (4.0) aşamaz
        let total = base + bonus;
        if (total > 4.0) total = 4.0;

        hybridSkills[key] = { base, bonus, total, reasons };
    });

    return hybridSkills;
};

export const exportMutabakatFormuPDF = async (finding: any, audit?: any) => {
    const { jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');
    const { PDF_COLORS, applyPdfTemplate, drawPdfSectionHeader, PDF_CONTENT_START_Y, registerCorporateArialFont, getPdfFontFamily } = await import('./pdf-theme');

    const doc = new jsPDF('p', 'pt', 'a4');
    await registerCorporateArialFont(doc);
    const font = getPdfFontFamily();
    const reportTitle = 'Bulgu Mutabakat ve Aksiyon Formu';
    let currentY = PDF_CONTENT_START_Y;

    currentY = drawPdfSectionHeader(doc, '1. Bulgu ve Denetim Künyesi', currentY);

    const summaryRows = [
        ['Bulgu Kodu', finding.code || finding.id || '-'],
        ['Bulgu Başlığı', finding.title || '-'],
        ['İlgili Denetim', audit ? `${audit.title} (${audit.auditCode})` : '-'],
        ['İlgili Birim / Sorumlu', finding.department || finding.assignedTo || '-'],
        ['Risk Seviyesi ve Durum', `${finding.risk || '-'} / ${finding.status || '-'}`],
        ['Termin Tarihi', formatDate(finding.dueDate)],
    ];

    autoTable(doc, {
        startY: currentY,
        margin: { left: 36, right: 36 },
        body: summaryRows,
        theme: 'grid',
        styles: { font, fontSize: 9.5, cellPadding: 5, lineColor: PDF_COLORS.border as any, lineWidth: 0.3 },
        columnStyles: { 0: { cellWidth: 140, fontStyle: 'bold', fillColor: PDF_COLORS.bgLight as any } },
    });

    currentY = (doc as any).lastAutoTable.finalY + 20;
    currentY = drawPdfSectionHeader(doc, '2. Bulgu Tespitleri ve Mutabakat Yanıtı', currentY);

    const detailRows = [
        ['Bulgu Açıklaması', finding.description || 'Açıklama bulunmuyor.'],
        ['Birim Yanıtı / Aksiyon Planı', finding.departmentResponse || finding.actionPlan || 'Henüz birim yanıtı girilmemiştir.'],
        ['Müfettiş Değerlendirmesi', finding.rejectionNote || 'Birim yanıtı ve aksiyon takibi kapsamında değerlendirilmektedir.'],
    ];

    autoTable(doc, {
        startY: currentY,
        margin: { left: 36, right: 36 },
        head: [['Bölüm', 'İçerik ve Değerlendirme']],
        body: detailRows,
        theme: 'grid',
        headStyles: { font, fillColor: PDF_COLORS.primary as any, textColor: PDF_COLORS.white as any, fontStyle: 'bold' },
        styles: { font, fontSize: 9.5, cellPadding: 6, lineColor: PDF_COLORS.border as any, lineWidth: 0.3 },
        columnStyles: { 0: { cellWidth: 140, fontStyle: 'bold' } },
    });

    applyPdfTemplate(doc, reportTitle);
    doc.save(`${finding.code || finding.id || 'Bulgu'} - Bulgu Mutabakat ve Aksiyon Formu.pdf`);
};
