import postgres from 'npm:postgres@3.4.5';
import { createHandler } from './handler.js';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 3 });
const query = async (text: string, params: unknown[]) => {
  const rows = await sql.unsafe(text, params as never[]);
  return { rows: Array.from(rows), count: rows.count };
};
const env = {
  ADMIN_KEY: Deno.env.get('ADMIN_KEY'),
  RESEND_API_KEY: Deno.env.get('RESEND_API_KEY'),
  RESET_FROM: Deno.env.get('RESET_FROM'),
  SITE_ORIGIN: Deno.env.get('SITE_ORIGIN'), // ör. https://kullanici.github.io (sonunda / yok)
};
Deno.serve(createHandler(query, env));
