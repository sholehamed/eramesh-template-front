export interface MenuReorderCommand {
  categoryId: string;
  items: MenuOrderItem[];
}

export interface MenuOrderItem {
  id: string;
  parentId?: string | null;
  order: number;
  expectedVersion?: string;
}
export interface MenuCategoryDto {
  id: string;
  rowVersion?: string;
  hasMenus?: boolean;
  title: string;
  order: number;
  isActive: boolean;
}

export interface MenuDto {
  id: string;
  rowVersion?: string;
  categoryId: string;
  parentId?: string | null;
  title: string;
  icon?: string | null;
  order: number;
  route?: string | null;
  externalUrl?: string | null;
  permissionId?: string | null;
  isActive: boolean;
  isHidden: boolean;
  children?: MenuDto[];
}

export interface MenuCreateCommand {
  expectedVersion?: string;
  categoryId: string;
  parentId?: string | null;
  isActive: boolean;
  isHidden: boolean;
  title: string;
  icon?: string | null;
  order: number;
  route?: string | null;
  externalUrl?: string | null;
  permissionId?: string | null;
}

export interface MenuCategoryCreateCommand {
  expectedVersion?: string;
  title: string;
  order: number;
  isActive: boolean;
}

// Both providers expose the same opaque eight-byte token as canonical base64.
export function validMenuVersion(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9+/]{10}[AEIMQUYcgkosw048]=$/.test(value);
}
