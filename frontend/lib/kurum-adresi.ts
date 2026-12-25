import { API_BASE_URL } from './config';

/** Kurumun logosu, simgesi ve rengi (backend/src/common/kurum). Üçü de sunucudan okunur; ekranda sabit logo ya da kurum rengi yazılmaz. */
export const KURUM_ADRESI = { tema: `${API_BASE_URL}/kurum/tema.css`, logo: `${API_BASE_URL}/kurum/logo`, simge: `${API_BASE_URL}/kurum/simge` };
export const KURUM_TEMASI = 'kurum-temasi';
