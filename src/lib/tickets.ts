import type { Env } from '../types';
import { initSupabaseAdmin } from './supabase';

export type TicketStatus = 'open' | 'in_progress' | 'waiting_user' | 'resolved' | 'closed';
export type TicketPriority = 'low' | 'normal' | 'high' | 'urgent';
export type TicketCategory = 'auth' | 'kyc' | 'payments' | 'validate' | 'code' | 'general';

export interface TicketMessage {
  id: string;
  author_email: string;
  author_name: string;
  author_role: string;
  body: string;
  internal?: boolean;
  created_at: string;
}

export interface SupportTicket {
  id: string;
  ticket_number: string;
  user_id: string | null;
  user_email: string;
  user_name: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  assigned_to: string | null;
  assigned_role: string | null;
  messages: TicketMessage[];
  created_at: string;
  updated_at: string;
}

export const KV_TICKETS_KEY = 'support_tickets_list';

function generateTicketNumber(): string {
  const num = Math.floor(10000 + Math.random() * 90000);
  return `ZUP-TKT-${num}`;
}

export async function listAllTickets(env: Env): Promise<SupportTicket[]> {
  const map = new Map<string, SupportTicket>();

  if (env.ZUUP_OAUTH) {
    try {
      const raw = await env.ZUUP_OAUTH.get(KV_TICKETS_KEY);
      if (raw) {
        for (const t of JSON.parse(raw) as SupportTicket[]) {
          map.set(t.id, t);
        }
      }
    } catch {
      // Ignore KV read issue
    }
  }

  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const admin = initSupabaseAdmin(env);
      const { data, error } = await admin
        .from('support_tickets')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(200);
      if (!error && Array.isArray(data)) {
        for (const row of data as SupportTicket[]) {
          map.set(row.id, row);
        }
      }
    } catch {
      // Table may not be migrated yet; KV holds full state
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime(),
  );
}

export async function listUserTickets(env: Env, userId: string, email: string): Promise<SupportTicket[]> {
  const all = await listAllTickets(env);
  const lower = email.trim().toLowerCase();
  return all
    .filter((t) => t.user_id === userId || t.user_email.trim().toLowerCase() === lower)
    .map((t) => ({
      ...t,
      messages: (t.messages || []).filter((m) => !m.internal),
    }));
}

async function persistTickets(env: Env, ticket: SupportTicket, all: SupportTicket[]): Promise<void> {
  if (env.ZUUP_OAUTH) {
    const next = [ticket, ...all.filter((t) => t.id !== ticket.id)].slice(0, 300);
    await env.ZUUP_OAUTH.put(KV_TICKETS_KEY, JSON.stringify(next));
  }
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const admin = initSupabaseAdmin(env);
      await admin.from('support_tickets').upsert(ticket, { onConflict: 'id' });
    } catch {
      // Optional table guard
    }
  }
}

export async function createSupportTicket(
  env: Env,
  input: {
    user_id: string | null;
    user_email: string;
    user_name: string;
    subject: string;
    category?: string;
    priority?: string;
    body: string;
    author_role?: string;
  },
): Promise<SupportTicket> {
  const all = await listAllTickets(env);
  const now = new Date().toISOString();
  const validCategories = new Set(['auth', 'kyc', 'payments', 'validate', 'code', 'general']);
  const validPriorities = new Set(['low', 'normal', 'high', 'urgent']);
  const category = (validCategories.has(String(input.category)) ? input.category : 'general') as TicketCategory;
  const priority = (validPriorities.has(String(input.priority)) ? input.priority : 'normal') as TicketPriority;

  const ticket: SupportTicket = {
    id: crypto.randomUUID(),
    ticket_number: generateTicketNumber(),
    user_id: input.user_id,
    user_email: input.user_email,
    user_name: input.user_name,
    subject: input.subject.trim().slice(0, 160),
    category,
    priority,
    status: 'open',
    assigned_to: null,
    assigned_role: category === 'code' || category === 'validate' ? 'developer' : 'support',
    messages: [
      {
        id: crypto.randomUUID(),
        author_email: input.user_email,
        author_name: input.user_name,
        author_role: input.author_role || 'member',
        body: input.body.trim().slice(0, 4000),
        created_at: now,
      },
    ],
    created_at: now,
    updated_at: now,
  };

  await persistTickets(env, ticket, all);
  return ticket;
}

export async function updateSupportTicket(
  env: Env,
  ticketId: string,
  patch: {
    status?: TicketStatus;
    priority?: TicketPriority;
    assigned_to?: string | null;
    assigned_role?: string | null;
    reply?: {
      author_email: string;
      author_name: string;
      author_role: string;
      body: string;
      internal?: boolean;
    };
  },
): Promise<SupportTicket | null> {
  const all = await listAllTickets(env);
  const existing = all.find((t) => t.id === ticketId || t.ticket_number === ticketId);
  if (!existing) return null;

  const now = new Date().toISOString();
  const updated: SupportTicket = {
    ...existing,
    ...(patch.status ? { status: patch.status } : {}),
    ...(patch.priority ? { priority: patch.priority } : {}),
    ...(patch.assigned_to !== undefined ? { assigned_to: patch.assigned_to } : {}),
    ...(patch.assigned_role !== undefined ? { assigned_role: patch.assigned_role } : {}),
    messages: patch.reply
      ? [
          ...(existing.messages || []),
          {
            id: crypto.randomUUID(),
            author_email: patch.reply.author_email,
            author_name: patch.reply.author_name,
            author_role: patch.reply.author_role,
            body: patch.reply.body.trim().slice(0, 4000),
            internal: Boolean(patch.reply.internal),
            created_at: now,
          },
        ]
      : existing.messages || [],
    updated_at: now,
  };

  await persistTickets(env, updated, all);
  return updated;
}
