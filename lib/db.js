import { neon } from '@neondatabase/serverless';
import { randomUUID } from 'node:crypto';

export function db() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL não configurada');
  return neon(process.env.DATABASE_URL);
}

async function ensureLap19InDatabase(sql) {
  try {
    const lap18Rows = await sql`SELECT * FROM events WHERE slug='lap18' LIMIT 1`;
    if (!lap18Rows[0]) return null;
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
      '2027-01-19T22:00:00.000Z',
      '2027-01-22T02:00:00.000Z',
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
    ) ON CONFLICT (slug) DO UPDATE SET status='published', name='Método LAP 19 — Liderar em Alta Performance' RETURNING *`;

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
        ${JSON.stringify(f.options || [])}::jsonb,
        ${f.help_text_es},
        ${f.help_text_pt},
        ${f.sort_order},
        ${f.enabled}
      ) ON CONFLICT DO NOTHING`;
    }
    return lap19;
  } catch (err) {
    console.error('ensureLap19InDatabase fallback error:', err);
    return null;
  }
}

export async function getEventBySlug(slug) {
  const sql = db();
  let events = await sql`SELECT * FROM events WHERE slug=${slug} AND status='published' LIMIT 1`;
  if (!events[0] && slug === 'lap19') {
    const created = await ensureLap19InDatabase(sql);
    if (created) {
      events = [created];
    }
  }
  if (!events[0]) return null;
  const fields = await sql`SELECT * FROM event_form_fields WHERE event_id=${events[0].id} AND enabled=true ORDER BY sort_order,id`;
  return { ...events[0], fields };
}

export async function getDashboard(currentSlug='lap18') {
  const sql = db();
  let currentRows = await sql`SELECT e.*, (SELECT count(*) FROM registrations r WHERE r.event_id=e.id)::int registration_count FROM events e WHERE e.slug=${currentSlug} LIMIT 1`;
  if (!currentRows[0] && currentSlug === 'lap19') {
    const created = await ensureLap19InDatabase(sql);
    if (created) {
      currentRows = await sql`SELECT e.*, (SELECT count(*) FROM registrations r WHERE r.event_id=e.id)::int registration_count FROM events e WHERE e.slug='lap19' LIMIT 1`;
    }
  }
  const currentEvent = currentRows[0] || null;

  if (!currentEvent) {
    const previousEvents = await sql`SELECT e.*, (SELECT count(*) FROM registrations r WHERE r.event_id=e.id)::int registration_count FROM events e ORDER BY start_at DESC NULLS LAST`;
    return { currentEvent:null, stats:{contacts:0,events:0,registrations:0,confirmed_payments:0,pending_payments:0}, previousEvents, registrations:[] };
  }

  const [currentStats, previousEvents, registrations] = await Promise.all([
    sql`SELECT
      (SELECT count(DISTINCT r.contact_id) FROM registrations r WHERE r.event_id=${currentEvent.id})::int contacts,
      1::int events,
      (SELECT count(*) FROM registrations r WHERE r.event_id=${currentEvent.id})::int registrations,
      ((SELECT count(*) FROM payment_groups pg WHERE pg.event_id=${currentEvent.id} AND pg.status='confirmed') +
       (SELECT count(*) FROM payments p JOIN registrations r ON r.id=p.registration_id WHERE r.event_id=${currentEvent.id} AND p.status='confirmed'))::int confirmed_payments,
      ((SELECT count(*) FROM payment_groups pg WHERE pg.event_id=${currentEvent.id} AND pg.status='pending') +
       (SELECT count(*) FROM payments p JOIN registrations r ON r.id=p.registration_id WHERE r.event_id=${currentEvent.id} AND p.status='pending'))::int pending_payments`,
    sql`SELECT e.*, (SELECT count(*) FROM registrations r WHERE r.event_id=e.id)::int registration_count FROM events e WHERE e.id<>${currentEvent.id} ORDER BY start_at DESC NULLS LAST`,
    sql`SELECT r.id,r.status,r.created_at,c.first_name,c.last_name,c.phone,c.company,e.name event_name,e.slug,
      COALESCE(pg.status,p.status) payment_status,COALESCE(pg.amount,p.amount) amount,COALESCE(pg.currency,p.currency) currency,
      pg.payment_method,pg.code payment_code,pg.expected_participants,r.answers->>'photoUrl' photo_url,
      p.proof_url legacy_proof_url,pg.proof_url group_proof_url,pg.proof_filename
      FROM registrations r
      JOIN contacts c ON c.id=r.contact_id
      JOIN events e ON e.id=r.event_id
      LEFT JOIN payment_group_registrations pgr ON pgr.registration_id=r.id
      LEFT JOIN payment_groups pg ON pg.id=pgr.payment_group_id
      LEFT JOIN LATERAL (SELECT status,amount,currency,proof_url FROM payments p WHERE p.registration_id=r.id ORDER BY created_at DESC LIMIT 1) p ON true
      WHERE e.slug=${currentSlug}
      ORDER BY r.created_at DESC LIMIT 100`
  ]);
  return { stats: currentStats[0], currentEvent, previousEvents, registrations };
}

function normalizeCRMFilters(filters={}) {
  const eventSlug=String(filters.eventSlug||'').trim();
  const q=String(filters.q||'').trim();
  const company=String(filters.company||'').trim();
  const registrationStatus=String(filters.registrationStatus||'').trim();
  const paymentStatus=String(filters.paymentStatus||'').trim();
  const paymentMethod=String(filters.paymentMethod||'').trim();
  return {eventSlug,q,company,registrationStatus,paymentStatus,paymentMethod};
}

export async function getCRM(filters={}) {
  const sql=db();
  const normalized=normalizeCRMFilters(filters);
  const {eventSlug,q,company,registrationStatus,paymentStatus,paymentMethod}=normalized;
  const page=Math.max(1,Number.parseInt(filters.page||'1',10)||1);
  const limit=Math.min(100,Math.max(10,Number.parseInt(filters.limit||'25',10)||25));
  const offset=(page-1)*limit;
  const likeQ=`%${q}%`;
  const likeCompany=`%${company}%`;

  const [events,rows,totalRows]=await Promise.all([
    sql`SELECT id,name,slug,status,start_at,(SELECT count(*) FROM registrations r WHERE r.event_id=events.id)::int registration_count FROM events ORDER BY start_at DESC NULLS LAST,name`,
    sql`SELECT r.id,r.status,r.created_at,c.first_name,c.last_name,c.phone,c.company,c.email,e.name event_name,e.slug,
      COALESCE(pg.status,p.status) payment_status,COALESCE(pg.amount,p.amount) amount,COALESCE(pg.currency,p.currency) currency,
      pg.payment_method,pg.code payment_code,pg.expected_participants,r.answers->>'photoUrl' photo_url,
      p.proof_url legacy_proof_url,pg.proof_url group_proof_url,pg.proof_filename
      FROM registrations r
      JOIN contacts c ON c.id=r.contact_id
      JOIN events e ON e.id=r.event_id
      LEFT JOIN payment_group_registrations pgr ON pgr.registration_id=r.id
      LEFT JOIN payment_groups pg ON pg.id=pgr.payment_group_id
      LEFT JOIN LATERAL (SELECT status,amount,currency,proof_url FROM payments p WHERE p.registration_id=r.id ORDER BY created_at DESC LIMIT 1) p ON true
      WHERE (${eventSlug}='' OR e.slug=${eventSlug})
        AND (${q}='' OR concat_ws(' ',c.first_name,c.last_name) ILIKE ${likeQ} OR c.phone ILIKE ${likeQ} OR COALESCE(c.company,'') ILIKE ${likeQ} OR COALESCE(c.email,'') ILIKE ${likeQ})
        AND (${company}='' OR COALESCE(c.company,'') ILIKE ${likeCompany})
        AND (${registrationStatus}='' OR r.status=${registrationStatus})
        AND (${paymentStatus}='' OR COALESCE(pg.status,p.status,'')=${paymentStatus})
        AND (${paymentMethod}='' OR COALESCE(pg.payment_method,'')=${paymentMethod})
      ORDER BY r.created_at DESC
      LIMIT ${limit} OFFSET ${offset}`,
    sql`SELECT count(*)::int total
      FROM registrations r
      JOIN contacts c ON c.id=r.contact_id
      JOIN events e ON e.id=r.event_id
      LEFT JOIN payment_group_registrations pgr ON pgr.registration_id=r.id
      LEFT JOIN payment_groups pg ON pg.id=pgr.payment_group_id
      LEFT JOIN LATERAL (SELECT status FROM payments p WHERE p.registration_id=r.id ORDER BY created_at DESC LIMIT 1) p ON true
      WHERE (${eventSlug}='' OR e.slug=${eventSlug})
        AND (${q}='' OR concat_ws(' ',c.first_name,c.last_name) ILIKE ${likeQ} OR c.phone ILIKE ${likeQ} OR COALESCE(c.company,'') ILIKE ${likeQ} OR COALESCE(c.email,'') ILIKE ${likeQ})
        AND (${company}='' OR COALESCE(c.company,'') ILIKE ${likeCompany})
        AND (${registrationStatus}='' OR r.status=${registrationStatus})
        AND (${paymentStatus}='' OR COALESCE(pg.status,p.status,'')=${paymentStatus})
        AND (${paymentMethod}='' OR COALESCE(pg.payment_method,'')=${paymentMethod})`
  ]);

  const total=totalRows[0]?.total||0;
  return {events,rows,total,page,limit,pages:Math.max(1,Math.ceil(total/limit)),filters:normalized};
}

export async function getCRMExport(filters={}) {
  const sql=db();
  const {eventSlug,q,company,registrationStatus,paymentStatus,paymentMethod}=normalizeCRMFilters(filters);
  const likeQ=`%${q}%`;
  const likeCompany=`%${company}%`;

  return sql`SELECT r.id,r.status,r.created_at,c.first_name,c.last_name,c.phone,c.company,c.email,e.name event_name,e.slug,
    COALESCE(pg.status,p.status) payment_status,COALESCE(pg.amount,p.amount) amount,COALESCE(pg.currency,p.currency) currency,
    pg.payment_method,pg.code payment_code,pg.expected_participants,
    p.proof_url legacy_proof_url,pg.proof_url group_proof_url,pg.proof_filename
    FROM registrations r
    JOIN contacts c ON c.id=r.contact_id
    JOIN events e ON e.id=r.event_id
    LEFT JOIN payment_group_registrations pgr ON pgr.registration_id=r.id
    LEFT JOIN payment_groups pg ON pg.id=pgr.payment_group_id
    LEFT JOIN LATERAL (SELECT status,amount,currency,proof_url FROM payments p WHERE p.registration_id=r.id ORDER BY created_at DESC LIMIT 1) p ON true
    WHERE (${eventSlug}='' OR e.slug=${eventSlug})
      AND (${q}='' OR concat_ws(' ',c.first_name,c.last_name) ILIKE ${likeQ} OR c.phone ILIKE ${likeQ} OR COALESCE(c.company,'') ILIKE ${likeQ} OR COALESCE(c.email,'') ILIKE ${likeQ})
      AND (${company}='' OR COALESCE(c.company,'') ILIKE ${likeCompany})
      AND (${registrationStatus}='' OR r.status=${registrationStatus})
      AND (${paymentStatus}='' OR COALESCE(pg.status,p.status,'')=${paymentStatus})
      AND (${paymentMethod}='' OR COALESCE(pg.payment_method,'')=${paymentMethod})
    ORDER BY e.start_at DESC NULLS LAST,r.created_at DESC`;
}
