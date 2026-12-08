import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';

export async function verifyAndSyncFirebaseBearer(
  authHeader: string | undefined
): Promise<DecodedIdToken> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Unauthorized: Missing token');
  }

  const token = authHeader.split('Bearer ')[1];
  const decodedToken = await adminAuth.verifyIdToken(token);
  await getOrCreateUser(
    decodedToken.uid,
    decodedToken.email ?? `${decodedToken.uid}@firebase.local`,
    typeof decodedToken.name === 'string' ? decodedToken.name : null
  );
  return decodedToken;
}
