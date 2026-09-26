import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const pageSource = fs.readFileSync(new URL('../app/[slug]/page.js', import.meta.url), 'utf8');
const formSource = fs.readFileSync(new URL('../components/PublicForm.js', import.meta.url), 'utf8');
const adminSource = fs.readFileSync(new URL('../app/admin/page.js', import.meta.url), 'utf8');
const crmSource = fs.readFileSync(new URL('../app/admin/crm/page.js', import.meta.url), 'utf8');
const nextConfigSource = fs.readFileSync(new URL('../next.config.mjs', import.meta.url), 'utf8');

test('Event page supports LAP 19 edition, dates and logo', () => {
  assert.match(pageSource, /isLap19\s*=\s*e\.slug\s*===\s*["']lap19["']/);
  assert.match(pageSource, /19ª Edição/);
  assert.match(pageSource, /23, 24 e 25/);
  assert.match(pageSource, /de novembro de 2026/);
  assert.match(pageSource, /metodolap19\/main\/logo\.png/);
  assert.match(pageSource, /<span className="title-light">Liderar em<\/span>/);
});

test('PublicForm supports LAP 19 pricing panel and dynamic group code placeholder', () => {
  assert.match(formSource, /lap19/);
  assert.match(formSource, /LapPricingPanel/);
  assert.match(formSource, /MÉTODO LAP 19/);
});

test('Admin and CRM interfaces expose navigation to LAP 19', () => {
  assert.match(adminSource, /Ver LAP 19/);
  assert.match(crmSource, /Ver LAP 19/);
});

test('Next config includes lap19.png in photo tracing', () => {
  assert.match(nextConfigSource, /lap19\.png/);
});
