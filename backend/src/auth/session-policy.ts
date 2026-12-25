/** Oturum ve giriş kuralları */
export const OTURUM = {
    /** Bu kadar dakika işlem yapılmazsa oturum kapanır. */
    bostaKalmaDakika: 30,
    /** İşlem yapılsa da oturum en fazla bu kadar saat sürer; ertesi gün yeniden giriş yapılır. */
    enUzunSaat: 12,
    /** Bir kullanıcının aynı anda açık tutabileceği oturum. Yeni girişte en eskisi kapanır. */
    enFazlaOturum: 2,
};
export const GIRIS = {
    /** Yerel hesapta üst üste bu kadar hatalı denemede hesap kilitlenir. Dizin (AD) hesabının kilidi dizindedir. */
    hataliDeneme: 5,
    kilitDakika: 15,
};
/** Yerel hesabın şifresi. Şirket hesabının şifre kuralı dizindedir. */
export const SIFRE = {
    enAz: 12,
    /** Yöneticinin verdiği geçici şifre bu kadar saat geçerlidir; kişi ilk girişte kendi şifresini belirler. */
    geciciSaat: 72,
    ozetGucu: 12,
};
