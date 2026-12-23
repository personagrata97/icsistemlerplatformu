import { SetMetadata } from '@nestjs/common';

export const BIRIME_ACIK_KEY = 'birimeAcik';
/** Birim kullanıcısı yalnızca bu işareti taşıyan uçlara erişebilir; diğer bütün uçlar ona kapalıdır. */
export const BirimeAcik = () => SetMetadata(BIRIME_ACIK_KEY, true);
