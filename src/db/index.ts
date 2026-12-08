import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.SQL_HOST?.trim() || process.env.DATABASE_URL?.trim());
}

function createMockPool(): Pool {
  const emptyResult = { rows: [], rowCount: 0, command: '', oid: 0, fields: [] };
  return {
    query: async () => emptyResult,
    connect: async () => ({
      query: async () => emptyResult,
      release: () => {},
    }),
    on: () => {},
    end: async () => {},
  } as unknown as Pool;
}

function createChainableNoopProxy(): unknown {
  const fn = () => createChainableNoopProxy();
  const proxy: unknown = new Proxy(fn, {
    get(_target, prop) {
      if (prop === 'then') {
        return (onFulfilled?: (v: unknown[]) => unknown) => Promise.resolve([]).then(onFulfilled);
      }
      if (prop === 'catch' || prop === 'finally') {
        return () => Promise.resolve([]);
      }
      return proxy;
    },
    apply() {
      return proxy;
    },
  });
  return proxy;
}

function createMockDb(): NodePgDatabase<typeof schema> {
  const noOpTable = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    create: async (d: { data?: unknown }) => d?.data ?? {},
    update: async (d: { data?: unknown }) => d?.data ?? {},
    delete: async () => ({}),
  };
  return new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === 'query') {
          return new Proxy({}, { get: () => noOpTable });
        }
        if (prop === 'transaction') {
          return async (cb: (tx: unknown) => Promise<unknown>) => cb(createMockDb());
        }
        if (prop === 'execute') {
          return async () => ({ rows: [], rowCount: 0 });
        }
        return () => createChainableNoopProxy();
      },
    }
  ) as unknown as NodePgDatabase<typeof schema>;
}

export const createPool = (): Pool => {
  if (!isDatabaseConfigured()) {
    return createMockPool();
  }
  if (!global._postgresPool) {
    global._postgresPool = new Pool(
      process.env.DATABASE_URL
        ? {
            connectionString: process.env.DATABASE_URL,
            max: 10,
            connectionTimeoutMillis: 15000,
          }
        : {
            host: process.env.SQL_HOST,
            user: process.env.SQL_USER,
            password: process.env.SQL_PASSWORD,
            database: process.env.SQL_DB_NAME,
            max: 10,
            connectionTimeoutMillis: 15000,
          }
    );

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

let db: NodePgDatabase<typeof schema>;
if (!isDatabaseConfigured()) {
  console.warn('[AI Studio] Database not configured — using mock');
  db = createMockDb();
} else {
  try {
    const pool = createPool();
    db = drizzle(pool, { schema });
  } catch {
    console.warn('[AI Studio] Database not connected — using mock');
    db = createMockDb();
  }
}

export { db };
