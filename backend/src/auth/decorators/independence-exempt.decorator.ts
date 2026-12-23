import { SetMetadata } from '@nestjs/common';

export const BEYAN_ARANMAZ_KEY = 'beyanAranmaz';

/** Denetim dosyası içermeyen (kadro, eğitim, izin gibi) uçlarda yıllık bağımsızlık beyanı aranmaz. */
export const BeyanAranmaz = () => SetMetadata(BEYAN_ARANMAZ_KEY, true);
