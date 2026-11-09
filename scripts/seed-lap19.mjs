import { neon } from '@neondatabase/serverless';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function getDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envLocal = path.join(process.cwd(), '.env.local');
  if (fs.existsSync(envLocal)) {
    const content = fs.readFileSync(envLocal, 'utf8');
    const match = content.match(/DATABASE_URL=\x22?([^\x22\r\n]+)\x22?/);
    if (match) return match[1];
  }
  const envFile = path.join(process.cwd(), '.env');
  if (fs.existsSync(envFile)) {
    const content = fs.readFileSync(envFile, 'utf8');
    const match = content.match(/DATABASE_URL=\x22?([^\x22\r\n]+)\x22?/);
    if (match) return match[1];
  }
  throw new Error('DATABASE_URL not configured');
}

export async function ensureLap19(sqlInstance) {
  const sql = sqlInstance || neon(getDatabaseUrl());
  const existing = await sql`SELECT * FROM events WHERE slug='lap19' LIMIT 1`;
  if (existing[0]) {
    if (existing[0].name !== 'Método LAP 19 — Liderar em Alta Performance') {
      await sql`UPDATE events SET name='Método LAP 19 — Liderar em Alta Performance' WHERE slug='lap19'`;
      existing[0].name = 'Método LAP 19 — Liderar em Alta Performance';
      console.log('Updated LAP 19 name to:', existing[0].name);
    }
    console.log('LAP 19 already exists:', existing[0].id);
    return existing[0];
  }

  const lap18Rows = await sql`SELECT * FROM events WHERE slug='lap18' LIMIT 1`;
  if (!lap18Rows[0]) {
    throw new Error('Base event lap18 not found to replicate');
  }
  const lap18 = lap18Rows[0];
  const lap19Id = randomUUID();

  const [lap19] = await sql`INSERT INTO events(
    id, name, slug, description, status, start_at, end_at,
    venue_name, venue_address, city, region, country_code,
    currency_primary, amount_primary, currency_secondary, amount_secondary,
    bank_name, bank_account_type, bank_account_primary, bank_account_secondary,
    bank_holder, bank_holder_id, confirmation_message
  ) VALUES(
    ${lap19Id},
    'Método LAP 19 — Liderar em Alta Performance',
    'lap19',
    ${lap18.description},
    'published',
    '2026-12-02T22:00:00.000Z',
    '2026-12-05T02:00:00.000Z',
    ${lap18.venue_name},
    ${lap18.venue_address},
    ${lap18.city},
    ${lap18.region},
    ${lap18.country_code},
    ${lap18.currency_primary},
    ${lap18.amount_primary},
    ${lap18.currency_secondary},
    ${lap18.amount_secondary},
    'Banco Atlas',
    ${lap18.bank_account_type},
    ${lap18.bank_account_primary},
    ${lap18.bank_account_secondary},
    ${lap18.bank_holder},
    'CI 9501106',
    ${lap18.confirmation_message}
  ) RETURNING *`;

  console.log('Created event LAP 19:', lap19.id);

  const lap18Fields = await sql`SELECT * FROM event_form_fields WHERE event_id=${lap18.id} ORDER BY sort_order, id`;
  for (const f of lap18Fields) {
    const fieldId = randomUUID();
    await sql`INSERT INTO event_form_fields(
      id, event_id, field_key, label_es, label_pt, field_type, required, options, help_text_es, help_text_pt, sort_order, enabled
    ) VALUES(
      ${fieldId},
      ${lap19.id},
      ${f.field_key},
      ${f.label_es},
      ${f.label_pt},
      ${f.field_type},
      ${f.required},
      ${f.options}::jsonb,
      ${f.help_text_es},
      ${f.help_text_pt},
      ${f.sort_order},
      ${f.enabled}
    )`;
  }
  console.log(`Copied ${lap18Fields.length} form fields from LAP 18 to LAP 19.`);
  return lap19;
}

if (process.argv[1] && process.argv[1].endsWith('seed-lap19.mjs')) {
  ensureLap19()
    .then(() => {
      console.log('LAP 19 seeding finished successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Failed to seed LAP 19:', err);
      process.exit(1);
    });
}
