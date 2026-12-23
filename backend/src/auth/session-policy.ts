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
