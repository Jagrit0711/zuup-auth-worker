export type ZuupRole =
  | 'owner'
  | 'superadmin'
  | 'admin'
  | 'developer'
  | 'support'
  | 'assistant'
  | 'moderator'
  | 'member';

export type ControlSection =
  | 'overview'
  | 'telemetry'
  | 'reports'
  | 'status'
  | 'tables'
  | 'sql'
  | 'users'
  | 'kyc'
  | 'oauth'
  | 'payments'
  | 'support'
  | 'logs'
  | 'toolbox'
  | 'infra';

export const ALL_CONTROL_SECTIONS: readonly ControlSection[] = [
  'overview',
  'telemetry',
  'reports',
  'status',
  'tables',
  'sql',
  'users',
  'kyc',
  'oauth',
  'payments',
  'support',
  'logs',
  'toolbox',
  'infra',
] as const;

export interface RoleDefinition {
  id: ZuupRole;
  label: string;
  level: number;
  isStaff: boolean;
  description: string;
  sections: readonly ControlSection[];
}

export const ROLE_DEFINITIONS: Record<ZuupRole, RoleDefinition> = {
  owner: {
    id: 'owner',
    label: 'Owner',
    level: 100,
    isStaff: true,
    description: 'Full ecosystem authority including RBAC governance, SQL, secrets, and billing.',
    sections: ALL_CONTROL_SECTIONS,
  },
  superadmin: {
    id: 'superadmin',
    label: 'Super Admin',
    level: 90,
    isStaff: true,
    description: 'Full operational access across infrastructure, users, billing, and telemetry.',
    sections: ALL_CONTROL_SECTIONS,
  },
  admin: {
    id: 'admin',
    label: 'Admin',
    level: 80,
    isStaff: true,
    description: 'Full control plane administration, role assignment, and platform management.',
    sections: ALL_CONTROL_SECTIONS,
  },
  developer: {
    id: 'developer',
    label: 'Developer',
    level: 60,
    isStaff: true,
    description: 'Cloudflare telemetry, Supabase database/SQL, OAuth apps, edge bindings, and status.',
    sections: [
      'overview',
      'telemetry',
      'reports',
      'status',
      'tables',
      'sql',
      'oauth',
      'logs',
      'infra',
      'support',
    ],
  },
  support: {
    id: 'support',
    label: 'Support',
    level: 50,
    isStaff: true,
    description: 'Support tickets, RaiseATicket desk, user lookups, password resets, and KYC links.',
    sections: ['overview', 'support', 'users', 'kyc', 'payments', 'status', 'logs'],
  },
  assistant: {
    id: 'assistant',
    label: 'Assistant',
    level: 40,
    isStaff: true,
    description: 'Support triage, toolbox publishing, KYC verification links, and payment links.',
    sections: ['overview', 'support', 'toolbox', 'kyc', 'payments', 'users', 'status'],
  },
  moderator: {
    id: 'moderator',
    label: 'Moderator',
    level: 30,
    isStaff: true,
    description: 'Community support queue, user directory review, toolbox moderation, and audit logs.',
    sections: ['overview', 'support', 'users', 'toolbox', 'logs', 'status'],
  },
  member: {
    id: 'member',
    label: 'Member',
    level: 10,
    isStaff: false,
    description: 'Standard Zuup member with personal ID Card, Passkeys, KYC, and Toolbox access.',
    sections: [],
  },
};

export function normalizeZuupRole(raw: unknown): ZuupRole {
  if (typeof raw !== 'string') return 'member';
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'user' || cleaned === '') return 'member';
  if (cleaned in ROLE_DEFINITIONS) return cleaned as ZuupRole;
  return 'member';
}

export function isStaffRole(role: ZuupRole): boolean {
  return ROLE_DEFINITIONS[role]?.isStaff ?? false;
}

export function resolveUserRole(
  ownerEmails: string[],
  user: { email?: string | null; app_metadata?: Record<string, unknown> } | null | undefined,
): ZuupRole {
  if (!user) return 'member';
  const email = (user.email || '').trim().toLowerCase();
  if (email === 'jagrit@zuup.dev' || ownerEmails.includes(email)) {
    return 'owner';
  }
  const metaRole = normalizeZuupRole(user.app_metadata?.role);
  return metaRole;
}

export function resolveAllowedSections(
  role: ZuupRole,
  customPermissions?: unknown,
): ControlSection[] {
  const base = new Set<ControlSection>(ROLE_DEFINITIONS[role]?.sections || []);
  if (Array.isArray(customPermissions)) {
    for (const p of customPermissions) {
      if (typeof p === 'string' && (ALL_CONTROL_SECTIONS as readonly string[]).includes(p)) {
        base.add(p as ControlSection);
      }
    }
  }
  return Array.from(base);
}

export function canManageRoles(role: ZuupRole): boolean {
  return role === 'owner' || role === 'superadmin' || role === 'admin';
}

export function canAccessSection(
  role: ZuupRole,
  section: ControlSection,
  customPermissions?: unknown,
): boolean {
  if (role === 'owner' || role === 'superadmin' || role === 'admin') return true;
  return resolveAllowedSections(role, customPermissions).includes(section);
}
