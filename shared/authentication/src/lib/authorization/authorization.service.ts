import {
    computed,
    inject,
    Injectable,
  } from '@angular/core';

  import { AuthFacade } from '../facade/auth.facade';

  import {
    isKnownPermission,
    type Permission,
  } from './authorization.permissions';

  @Injectable({
    providedIn: 'root',
  })
  export class AuthorizationService {

    private readonly authFacade = inject(AuthFacade);

    private readonly roleSet = computed(() => {
      if (!this.authFacade.isAuthenticated()) {
        return new Set<string>();
      }

      return new Set(this.authFacade.roles());
    });

    private readonly permissionSet = computed(() => {
      if (!this.authFacade.isAuthenticated()) {
        return new Set<Permission>();
      }

      return new Set(
        this.authFacade.permissions()
          .filter(isKnownPermission)
      );
    });

    hasRole(role: string): boolean {
      return this.roleSet().has(role);
    }

    hasPermission(permission: Permission): boolean {
      return this.permissionSet().has(permission);
    }

    hasAnyPermission(
      permissions: readonly Permission[]
    ): boolean {
      return permissions.some(
        permission => this.hasPermission(permission)
      );
    }

    hasAllPermissions(
      permissions: readonly Permission[]
    ): boolean {
      return (
        permissions.length > 0 &&
        permissions.every(
          permission => this.hasPermission(permission)
        )
      );
    }
  }
