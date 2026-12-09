import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';

export interface SyncedAuthResult {
  token: DecodedIdToken;
  dbUser: Awaited<ReturnType<typeof getOrCreateUser>>;
}

export async function verifyAndSyncFirebaseBearerWithUser(
  authHeader: string | undefined
): Promise<SyncedAuthResult> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Unauthorized: Missing token');
  }

  const token = authHeader.split('Bearer ')[1];
  const decodedToken = await adminAuth.verifyIdToken(token);
  const dbUser = await getOrCreateUser(
    decodedToken.uid,
    decodedToken.email ?? `${decodedToken.uid}@firebase.local`,
    typeof decodedToken.name === 'string' ? decodedToken.name : null
  );
  return { token: decodedToken, dbUser };
}

export async function verifyAndSyncFirebaseBearer(
  authHeader: string | undefined
): Promise<DecodedIdToken> {
  const { token } = await verifyAndSyncFirebaseBearerWithUser(authHeader);
  return token;
}
