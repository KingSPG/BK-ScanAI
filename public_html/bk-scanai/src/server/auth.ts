import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { verifyAndSyncFirebaseBearerWithUser } from '../../../../src/middleware/auth.ts';
import { DEFAULT_PLATFORM_CONFIG, type ApiKeyRecord, type UserProfileRecord, type UserRole } from '../types.ts';
import { getPlatformConfig, verifyExternalApiKey } from './db.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: UserProfileRecord;
  isWorkshopBridge?: boolean;
  apiKey?: ApiKeyRecord;
}

const BRIDGE_SECRET_CACHE: { value: string | null } = { value: null };

export function getWorkshopBridgeSecret(): string {
  const fromEnv =
    process.env.WORKSHOP_ADMIN_BRIDGE_SECRET?.trim() || process.env.WS_SECRET_KEY?.trim();
  if (fromEnv) return fromEnv;
  if (BRIDGE_SECRET_CACHE.value) return BRIDGE_SECRET_CACHE.value;

  const candidatePaths = [
    path.resolve(process.cwd(), '../../ws-content/.bridge_secret'),
    path.resolve(process.cwd(), 'ws-content/.bridge_secret'),
  ];
  for (const p of candidatePaths) {
    try {
      if (fs.existsSync(p)) {
        const read = fs.readFileSync(p, 'utf8').trim();
        if (read.length >= 16) {
          BRIDGE_SECRET_CACHE.value = read;
          return read;
        }
      }
    } catch {
      // try next path
    }
  }

  const generated = crypto.randomBytes(32).toString('hex');
  for (const p of candidatePaths) {
    try {
      const dir = path.dirname(p);
      if (fs.existsSync(dir)) {
        fs.writeFileSync(p, generated, { mode: 0o600 });
        BRIDGE_SECRET_CACHE.value = generated;
        return generated;
      }
    } catch {
      // continue
    }
  }

  BRIDGE_SECRET_CACHE.value = generated;
  return generated;
}

export function createWorkshopBridgeSignature(actorEmail: string, timestampMs: number): string {
  const secret = getWorkshopBridgeSecret();
  return crypto
    .createHmac('sha256', secret)
    .update(`${actorEmail}:${timestampMs}`)
    .digest('hex');
}

function verifyWorkshopBridgeRequest(req: AuthRequest): { actorEmail: string } | null {
  const sig = req.headers['x-workshop-admin-signature'];
  const tsHeader = req.headers['x-workshop-admin-ts'];
  const actorHeader = req.headers['x-workshop-admin-user'];

  if (
    typeof sig !== 'string' ||
    typeof tsHeader !== 'string' ||
    typeof actorHeader !== 'string' ||
    !sig ||
    !tsHeader ||
    !actorHeader
  ) {
    return null;
  }

  const tsNum = Number(tsHeader);
  if (!Number.isFinite(tsNum) || Math.abs(Date.now() - tsNum) > 5 * 60 * 1000) {
    return null;
  }

  const expected = createWorkshopBridgeSignature(actorHeader, tsNum);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  return { actorEmail: actorHeader };
}

function dbRowToProfile(row: {
  uid: string;
  email: string;
  displayName: string | null;
  role: string;
  status: string;
  plan: string;
  creditsBalance: number;
  creditsUsed: number;
  monthlyDocLimit: number;
  permissionsJson: string[];
  lastLoginAt: string | null;
  createdAt: Date | string;
}): UserProfileRecord {
  return {
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    role: (row.role || 'user') as UserRole,
    status: (row.status || 'active') as UserProfileRecord['status'],
    plan: (row.plan || 'starter') as UserProfileRecord['plan'],
    creditsBalance: row.creditsBalance ?? 500,
    creditsUsed: row.creditsUsed ?? 0,
    monthlyDocLimit: row.monthlyDocLimit ?? 500,
    permissions: Array.isArray(row.permissionsJson) ? row.permissionsJson : [],
    lastLoginAt: row.lastLoginAt ?? null,
    createdAt:
      row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt ?? ''),
  };
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const apiKeyHeader = typeof req.headers['x-api-key'] === 'string' ? req.headers['x-api-key'].trim() : '';
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const candidateApiKey = apiKeyHeader || (bearerToken.startsWith('bk_live_') ? bearerToken : '');

  if (candidateApiKey) {
    try {
      const keyRec = await verifyExternalApiKey(candidateApiKey);
      if (!keyRec) {
        res.status(401).json({ error: 'Unauthorized: Invalid or revoked API key' });
        return;
      }
      const ownerUid = keyRec.createdBy || `apikey:${keyRec.id}`;
      req.apiKey = keyRec;
      req.user = { uid: ownerUid, email: `${keyRec.name.toLowerCase().replace(/[^a-z0-9]/g, '')}@api.local` } as DecodedIdToken;
      next();
      return;
    } catch (error) {
      console.error('API key authentication failed:', error);
      res.status(401).json({ error: 'Unauthorized: API key check failed' });
      return;
    }
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing token or API key' });
    return;
  }

  try {
    const { token, dbUser } = await verifyAndSyncFirebaseBearerWithUser(authHeader);
    const profile = dbRowToProfile(dbUser);
    if (profile.status === 'suspended') {
      res.status(403).json({
        error: 'Account suspended. Contact your administrator via support.',
      });
      return;
    }
    req.user = token;
    req.dbUser = profile;
    next();
  } catch (error) {
    console.error('Authentication or user sync failed:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session' });
  }
};

export function hasAdminPermission(
  profile: UserProfileRecord | undefined,
  permission?: string,
  rolesMap = DEFAULT_PLATFORM_CONFIG.roles
): boolean {
  if (!profile || profile.status === 'suspended') return false;
  if (profile.role === 'super_admin') return true;

  const adminRoles = new Set<UserRole>([
    'admin',
    'ai_service_manager',
    'doc_processing_manager',
    'user_support_manager',
    'billing_manager',
    'auditor',
  ]);
  if (!adminRoles.has(profile.role)) return false;
  if (!permission) return true;

  if (profile.permissions.includes('*') || profile.permissions.includes(permission)) return true;
  const rolePerms = rolesMap[profile.role]?.permissions ?? [];
  if (rolePerms.includes('*') || rolePerms.includes(permission)) return true;

  if (profile.role === 'admin') {
    return profile.permissions.length === 0 || permission.startsWith('admin:');
  }
  return false;
}

export const requireAdmin =
  (permission?: string) => async (req: AuthRequest, res: Response, next: NextFunction) => {
    const bridge = verifyWorkshopBridgeRequest(req);
    if (bridge) {
      req.isWorkshopBridge = true;
      req.dbUser = {
        uid: 'workshop-admin',
        email: bridge.actorEmail,
        displayName: 'Workshop Administrator',
        role: 'super_admin',
        status: 'active',
        plan: 'enterprise',
        creditsBalance: 100000,
        creditsUsed: 0,
        monthlyDocLimit: 100000,
        permissions: ['*'],
        lastLoginAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      };
      next();
      return;
    }

    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Unauthorized: Administrator credentials required' });
      return;
    }

    try {
      const [{ token, dbUser }, platformCfg] = await Promise.all([
        verifyAndSyncFirebaseBearerWithUser(authHeader),
        getPlatformConfig(),
      ]);
      const profile = dbRowToProfile(dbUser);
      if (!hasAdminPermission(profile, permission, platformCfg.roles)) {
        res.status(403).json({
          error: 'Forbidden: Administrator privileges required for this action.',
        });
        return;
      }
      req.user = token;
      req.dbUser = profile;
      next();
    } catch (error) {
      console.error('Admin auth verification failed:', error);
      res.status(401).json({ error: 'Unauthorized: Invalid or expired administrator session' });
    }
  };
