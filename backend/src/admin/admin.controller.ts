import { Controller, Get, Post, Body, Patch, Delete, Param, UseGuards, Request } from '@nestjs/common';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';

@Controller('admin')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AdminController {
    constructor(private readonly adminService: AdminService) { }

    @Get('roles')
    @RequirePermissions('ADMIN:ROLE_MANAGE', 'ADMIN:USER_MANAGE')
    getRoles() {
        return this.adminService.getAllRoles();
    }

    @Post('roles')
    @RequirePermissions('ADMIN:ROLE_MANAGE')
    createRole(
        @Body() data: { code: string; name: string; description?: string },
        @Request() req: any
    ) {
        return this.adminService.createRole(data, req.user);
    }

    @Get('roles/deleted')
    @RequirePermissions('ADMIN:ROLE_MANAGE')
    getDeletedRoles() {
        return this.adminService.getDeletedRoles();
    }

    @Delete('roles/:id')
    @RequirePermissions('ADMIN:ROLE_MANAGE')
    deleteRole(
        @Param('id') id: string,
        @Body() body: { reason?: string },
        @Request() req: any
    ) {
        return this.adminService.deleteRole(id, req.user, body?.reason);
    }

    @Post('roles/:id/restore')
    @RequirePermissions('ADMIN:ROLE_MANAGE')
    restoreRole(
        @Param('id') id: string,
        @Request() req: any
    ) {
        return this.adminService.restoreRole(id, req.user);
    }

    @Patch('roles/:id/permissions')
    @RequirePermissions('ADMIN:ROLE_MANAGE')
    updateRolePermissions(
        @Param('id') id: string,
        @Body() body: { permissions: { permissionId: string; scope: string }[] },
        @Request() req: any
    ) {
        return this.adminService.updateRolePermissions(id, body.permissions, req.user);
    }

    @Get('permissions')
    @RequirePermissions('ADMIN:ROLE_MANAGE')
    getPermissions() {
        return this.adminService.getAllPermissions();
    }

    @Get('users')
    @RequirePermissions('ADMIN:USER_MANAGE')
    getUsers() {
        return this.adminService.getAllUsers();
    }

    @Patch('users/:id/roles')
    @RequirePermissions('ADMIN:USER_MANAGE')
    updateUserRoles(
        @Param('id') id: string,
        @Body() body: { roleIds: string[] },
        @Request() req: any
    ) {
        return this.adminService.updateUserRoles(id, body.roleIds, req.user);
    }
}
