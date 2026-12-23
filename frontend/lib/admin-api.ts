import { API_BASE_URL } from './config';
import { istek } from './http';
import { parseApiError } from './error-utils';

export const adminApi = {
    async getRoles() {
        const res = await istek(`${API_BASE_URL}/admin/roles`);
        if (!res.ok) throw await parseApiError(res, 'Roller yüklenemedi.');
        return res.json();
    },

    async createRole(data: { code: string; name: string; description?: string }) {
        const res = await istek(`${API_BASE_URL}/admin/roles`, {
            method: 'POST',
            body: JSON.stringify(data),
        });
        if (!res.ok) throw await parseApiError(res, 'Rol oluşturulamadı.');
        return res.json();
    },

    updateRolePermissions: async (roleId: string, permissions: { permissionId: string; scope: string }[]) => {
        const response = await istek(`${API_BASE_URL}/admin/roles/${roleId}/permissions`, {
            method: 'PATCH',
            body: JSON.stringify({ permissions }),
        });
        if (!response.ok) throw await parseApiError(response, 'Rol yetkileri güncellenemedi.');
        return response.json();
    },

    async getPermissions() {
        const res = await istek(`${API_BASE_URL}/admin/permissions`);
        if (!res.ok) throw await parseApiError(res, 'Yetki listesi yüklenemedi.');
        return res.json();
    },

    async getUsers() {
        const res = await istek(`${API_BASE_URL}/admin/users`);
        if (!res.ok) throw await parseApiError(res, 'Kullanıcı listesi yüklenemedi.');
        return res.json();
    },

    async updateUserRoles(userId: string, roleIds: string[]) {
        const res = await istek(`${API_BASE_URL}/admin/users/${userId}/roles`, {
            method: 'PATCH',
            body: JSON.stringify({ roleIds }),
        });
        if (!res.ok) throw await parseApiError(res, 'Kullanıcı rolleri güncellenemedi.');
        return res.json();
    },

    async getDeletedRoles() {
        const res = await istek(`${API_BASE_URL}/admin/roles/deleted`);
        if (!res.ok) throw await parseApiError(res, 'Silinen roller yüklenemedi.');
        return res.json();
    },

    async deleteRole(roleId: string, reason?: string) {
        const res = await istek(`${API_BASE_URL}/admin/roles/${roleId}`, {
            method: 'DELETE',
            body: JSON.stringify({ reason }),
        });
        if (!res.ok) throw await parseApiError(res, 'Rol silinemedi.');
        return res.json();
    },

    async restoreRole(roleId: string) {
        const res = await istek(`${API_BASE_URL}/admin/roles/${roleId}/restore`, {
            method: 'POST',
        });
        if (!res.ok) throw await parseApiError(res, 'Rol geri yüklenemedi.');
        return res.json();
    }
};
