import { API_BASE_URL as BASE_URL } from './config';
import { istek } from './http';
import { parseApiError } from './error-utils';

export const organizationApi = {
    getTree: async () => {
        const response = await istek(`${BASE_URL}/organization/tree`);
        if (!response.ok) throw await parseApiError(response, 'Organizasyon şeması yüklenemedi.');
        return response.json();
    },

    getUnits: async () => {
        try {
            const response = await istek(`${BASE_URL}/organization/units`);
            if (!response.ok) return [];
            const data = await response.json();
            return Array.isArray(data) ? data : [];
        } catch {
            return [];
        }
    },

    createNode: async (data: { code?: string; name: string; type: string; parentId?: string; sortOrder?: number; isActive?: boolean }) => {
        const response = await istek(`${BASE_URL}/organization`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        if (!response.ok) throw await parseApiError(response, 'Organizasyon birimi oluşturulamadı.');
        return response.json();
    },

    updateNode: async (id: string, data: { code?: string; name: string; type: string; parentId?: string; sortOrder?: number; isActive?: boolean }) => {
        const response = await istek(`${BASE_URL}/organization/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        if (!response.ok) throw await parseApiError(response, 'Organizasyon birimi güncellenemedi.');
        return response.json();
    },

    deleteNode: async (id: string) => {
        const response = await istek(`${BASE_URL}/organization/${id}`, {
            method: 'DELETE',
        });
        if (!response.ok) throw await parseApiError(response, 'Organizasyon birimi silinemedi.');
        return response.json();
    },

    getTitles: async (module?: string) => {
        const url = module ? `${BASE_URL}/organization/titles?module=${module}` : `${BASE_URL}/organization/titles`;
        const response = await istek(url);
        if (!response.ok) return [];
        return response.json();
    },

    createTitle: async (data: { name: string; module: string; cadre: number; unitId?: string; isActive?: boolean }) => {
        const response = await istek(`${BASE_URL}/organization/titles`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        if (!response.ok) throw await parseApiError(response, 'Ünvan oluşturulamadı.');
        return response.json();
    },

    updateTitle: async (id: string, data: { name?: string; module?: string; cadre?: number; unitId?: string; isActive?: boolean }) => {
        const response = await istek(`${BASE_URL}/organization/titles/${id}`, {
            method: 'PUT',
            body: JSON.stringify(data)
        });
        if (!response.ok) throw await parseApiError(response, 'Ünvan güncellenemedi.');
        return response.json();
    },

    deleteTitle: async (id: string) => {
        const response = await istek(`${BASE_URL}/organization/titles/${id}`, {
            method: 'DELETE',
        });
        if (!response.ok) throw await parseApiError(response, 'Ünvan silinemedi.');
        return response.json();
    }
};
