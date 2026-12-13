import type { Env } from '../types';
import { initSupabaseAdmin } from './supabase';

export interface UserPhoto {
  id: string;
  user_id: string;
  email: string;
  photo_url: string;
  source: 'google' | 'github' | 'manual' | 'upload';
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

const PHOTO_SOURCE_PRIORITY: Record<UserPhoto['source'], number> = {
  google: 1,
  github: 1,
  manual: 2,
  upload: 2,
};

/** Read the canonical primary photo before falling back to provider metadata. */
async function getPrimaryPhoto(env: Env, userId: string): Promise<UserPhoto | null> {
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const admin = initSupabaseAdmin(env);
      const { data } = await admin
        .from('user_photos')
        .select('id, user_id, email, photo_url, source, is_primary, created_at, updated_at')
        .eq('user_id', userId)
        .order('is_primary', { ascending: false })
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data?.photo_url) return data as UserPhoto;
    } catch {
      // The table may not exist in older deployments; use the KV fallback below.
    }
  }

  if (env.ZUUP_OAUTH) {
    try {
      const raw = await env.ZUUP_OAUTH.get(`user_photos_${userId}`);
      const list = (raw ? JSON.parse(raw) : []) as UserPhoto[];
      return (
        list
          .filter((photo) => photo.user_id === userId && photo.is_primary && photo.photo_url)
          .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0] || null
      );
    } catch {
      // Ignore an unavailable optional KV binding.
    }
  }
  return null;
}

/** Resolve the best photo for a user: primary row in user_photos, else Supabase user_metadata avatar_url/picture, else null. */
export async function resolveUserPhoto(
  env: Env,
  userId: string,
  email: string,
  userMetadata?: Record<string, unknown> | null,
): Promise<string | null> {
  const primary = await getPrimaryPhoto(env, userId);
  if (primary?.photo_url) return String(primary.photo_url);

  const meta = userMetadata || {};
  const fromMeta =
    String(meta.photo_url || meta.avatar_url || meta.picture || meta.avatar || '').trim() || null;
  return fromMeta;
}

/** Upsert the primary photo for a user (called after OAuth login or manual upload). */
export async function setPrimaryPhoto(
  env: Env,
  userId: string,
  email: string,
  photoUrl: string,
  source: UserPhoto['source'] = 'manual',
): Promise<void> {
  if (!photoUrl) return;

  const current = await getPrimaryPhoto(env, userId);
  if (current && PHOTO_SOURCE_PRIORITY[current.source] > PHOTO_SOURCE_PRIORITY[source]) {
    // A provider refresh must never replace a photo the user explicitly selected.
    return;
  }

  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const admin = initSupabaseAdmin(env);
      // Demote any existing primary for this user
      await admin.from('user_photos').update({ is_primary: false }).eq('user_id', userId).eq('is_primary', true);
      await admin.from('user_photos').upsert(
        {
          user_id: userId,
          email: email.trim().toLowerCase(),
          photo_url: photoUrl.trim(),
          source,
          is_primary: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id, email, source' },
      );
      return;
    } catch {
      // Fall through to KV
    }
  }

  if (env.ZUUP_OAUTH) {
    try {
      const raw = await env.ZUUP_OAUTH.get(`user_photos_${userId}`);
      const list: UserPhoto[] = raw ? JSON.parse(raw) : [];
      list.forEach((p) => { if (p.user_id === userId) p.is_primary = false; });
      list.push({
        id: `up_${crypto.randomUUID().slice(0, 8)}`,
        user_id: userId,
        email: email.trim().toLowerCase(),
        photo_url: photoUrl.trim(),
        source,
        is_primary: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      await env.ZUUP_OAUTH.put(`user_photos_${userId}`, JSON.stringify(list.slice(0, 50)));
    } catch {
      // Ignore transient KV error
    }
  }
}

/** Public photo lookup (no auth) — used by other Zuup sites to embed a user's avatar. */
export async function getPublicPhoto(env: Env, userId: string): Promise<string | null> {
  return resolveUserPhoto(env, userId, '', undefined);
}
