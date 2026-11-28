import { drizzle } from 'drizzle-orm/d1';
import * as schema from '../db/schema.ts';

export function makeDb(d1: D1Database) {
  return drizzle(d1, { schema });
}
export type Db = ReturnType<typeof makeDb>;
