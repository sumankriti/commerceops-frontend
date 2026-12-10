export const PERMISSIONS = {
    DASHBOARD_VIEW: 'dashboard:view',

    PRODUCT_VIEW: 'product:view',
    PRODUCT_CREATE: 'product:create',
    PRODUCT_UPDATE: 'product:update',
    PRODUCT_DELETE: 'product:delete',

    INVENTORY_VIEW: 'inventory:view',
    INVENTORY_UPDATE: 'inventory:update',

    USER_MANAGE: 'user:manage',
  } as const;

  export type Permission =
    (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

  const knownPermissions: ReadonlySet<string> =
    new Set(Object.values(PERMISSIONS));

  export function isKnownPermission(
    value: unknown
  ): value is Permission {
    return (
      typeof value === 'string' &&
      knownPermissions.has(value)
    );
  }
