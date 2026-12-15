import { API_BASE_URL as BASE_URL } from './config';
import { parseApiError } from './error-utils';

const getHeaders = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
    return {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
    };
};

export const organizationApi = {
    getTree: async () => {
        const response = await fetch(`${BASE_URL}/organization/tree`, {
            headers: getHeaders()
        });
        if (!response.ok) throw await parseApiError(response, 'Organizasyon şeması yüklenemedi.');
        return response.json();
    },

    getUnits: async () => {
        try {
            const response = await fetch(`${BASE_URL}/organization/units`, {
                headers: getHeaders()
            });
            if (!response.ok) return [];
            const data = await response.json();
            return Array.isArray(data) ? data : [];
        } catch {
            return [];
        }
    },

    createNode: async (data: { code?: string; name: string; type: string; parentId?: string; sortOrder?: number; isActive?: boolean }) => {
        const response = await fetch(`${BASE_URL}/organization`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data)
        });
        if (!response.ok) throw await parseApiError(response, 'Organizasyon birimi oluşturulamadı.');
        return response.json();
    },

    updateNode: async (id: string, data: { code?: string; name: string; type: string; parentId?: string; sortOrder?: number; isActive?: boolean }) => {
        const response = await fetch(`${BASE_URL}/organization/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(data)
        });
        if (!response.ok) throw await parseApiError(response, 'Organizasyon birimi güncellenemedi.');
        return response.json();
    },

    deleteNode: async (id: string) => {
        const response = await fetch(`${BASE_URL}/organization/${id}`, {
            method: 'DELETE',
            headers: getHeaders()
        });
        if (!response.ok) throw await parseApiError(response, 'Organizasyon birimi silinemedi.');
        return response.json();
    },

    getTitles: async (module?: string) => {
        const url = module ? `${BASE_URL}/organization/titles?module=${module}` : `${BASE_URL}/organization/titles`;
        const response = await fetch(url, {
            headers: getHeaders()
        });
        if (!response.ok) return [];
        return response.json();
    },

    createTitle: async (data: { name: string; module: string; cadre: number; unitId?: string; isActive?: boolean }) => {
        const response = await fetch(`${BASE_URL}/organization/titles`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(data)
        });
        if (!response.ok) throw await parseApiError(response, 'Unvan oluşturulamadı.');
        return response.json();
    },

    updateTitle: async (id: string, data: { name?: string; module?: string; cadre?: number; unitId?: string; isActive?: boolean }) => {
        const response = await fetch(`${BASE_URL}/organization/titles/${id}`, {
            method: 'PUT',
            headers: getHeaders(),
            body: JSON.stringify(data)
        });
        if (!response.ok) throw await parseApiError(response, 'Unvan güncellenemedi.');
        return response.json();
    },

    deleteTitle: async (id: string) => {
        const response = await fetch(`${BASE_URL}/organization/titles/${id}`, {
            method: 'DELETE',
            headers: getHeaders()
        });
        if (!response.ok) throw await parseApiError(response, 'Unvan silinemedi.');
        return response.json();
    }
};
