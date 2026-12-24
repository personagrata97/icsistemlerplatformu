import { Metin } from '../common/alanlar';

export class DayanakAramaDto {
    @Metin('Aranacak metin', { zorunlu: true, enFazla: 5000 }) metin: string;
}
