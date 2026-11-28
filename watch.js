#!/usr/bin/env node
// cruise-watch — vigia a wishlist na API do the-pirate-cruise e alerta no Telegram.
// Uso:
//   node watch.js --once   roda uma vez (bom pro cron)
//   node watch.js          fica rodando no intervalo da wishlist
// Sem dependências externas: precisa só do Node 18+ (fetch nativo).

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const ONCE = process.argv.includes('--once');

// .env mínimo sem dependência: "CHAVE=valor" por linha, # comenta
function loadEnv(path) {
  if (!existsSync(path)) return {};
  const env = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i <= 0) continue;
    env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^["']|["']$/g, '');
  }
  return env;
}

const env = { ...loadEnv(join(here, '.env')), ...process.env };

const CRUISE_API = (env.CRUISE_API || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const TG_API = (env.TELEGRAM_API_BASE || 'https://api.telegram.org').replace(/\/+$/, '');
const BOT_TOKEN = env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = env.TELEGRAM_CHAT_ID;
const WISHLIST_PATH = env.WISHLIST_PATH || join(here, 'wishlist.json');
const STATE_PATH = env.STATE_PATH || join(here, 'state.json');

if (!BOT_TOKEN || !CHAT_ID) {
  console.error('Falta TELEGRAM_BOT_TOKEN ou TELEGRAM_CHAT_ID (veja .env.example)');
  process.exit(1);
}
if (!existsSync(WISHLIST_PATH)) {
  console.error(`Wishlist não encontrada: ${WISHLIST_PATH} (copie wishlist.example.json)`);
  process.exit(1);
}

const wishlist = JSON.parse(readFileSync(WISHLIST_PATH, 'utf8'));
const minScore = wishlist.minScore ?? 70;
const state = existsSync(STATE_PATH)
  ? JSON.parse(readFileSync(STATE_PATH, 'utf8'))
  : { alerted: {} };

async function search(q, category) {
  const url = new URL('/api/search', CRUISE_API);
  url.searchParams.set('q', q);
  if (category) url.searchParams.set('cat', String(category));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`search de "${q}" falhou (HTTP ${res.status})`);
  const data = await res.json();
  return Array.isArray(data) ? data : (data.results || data.items || []);
}

async function sendTelegram(text) {
  const res = await fetch(`${TG_API}/bot${BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: CHAT_ID, text }),
  });
  if (!res.ok) throw new Error(`telegram falhou (HTTP ${res.status}): ${await res.text()}`);
}

function magnetOf(r) {
  if (r.magnet) return r.magnet;
  if (r.infoHash) return `magnet:?xt=urn:btih:${r.infoHash}`;
  return '';
}

function formatSize(bytes) {
  if (bytes === undefined || bytes === null) return '?';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let n = Number(bytes), i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(1)} ${units[i]}`;
}

// O cruise devolve o score em result.trust.score (com level e signals)
function trustOf(r) {
  const t = r.trust || {};
  return {
    score: t.score ?? r.score ?? r.confidence ?? 0,
    level: t.level || '',
    signals: Array.isArray(t.signals) ? t.signals : [],
  };
}

async function checkOnce() {
  let novos = 0;
  for (const item of wishlist.items || []) {
    let results;
    try {
      results = await search(item.q, item.category);
    } catch (e) {
      console.error(`[erro] ${e.message}`);
      continue;
    }
    for (const r of results) {
      const { score, level, signals } = trustOf(r);
      const key = r.infoHash || r.name;
      if (!key || state.alerted[key]) continue;
      if (score < minScore) continue;
      state.alerted[key] = new Date().toISOString();
      novos++;
      const label = item.label ? ` — ${item.label}` : '';
      const sig = signals.slice(0, 3)
        .map((s) => `${s.points > 0 ? '+' : ''}${s.points} ${s.label}`)
        .join(' · ');
      const text = [
        `🎯 Novo na wishlist${label}`,
        '',
        r.name,
        `Score: ${score}${level ? ` (${level})` : ''} | seeders: ${r.seeders ?? '?'} | tamanho: ${formatSize(r.size)}`,
        sig ? `Sinais: ${sig}` : '',
        magnetOf(r),
      ].filter(Boolean).join('\n');
      try {
        await sendTelegram(text);
        console.log(`[alerta] ${r.name} (score ${score})`);
      } catch (e) {
        delete state.alerted[key]; // se falhar, tenta de novo na próxima rodada
        console.error(`[erro] ${e.message}`);
      }
    }
  }
  writeFileSync(STATE_PATH, JSON.stringify(state, null, 2));
  return novos;
}

async function main() {
  const intervalMin = wishlist.intervalMinutes ?? 30;
  for (;;) {
    const n = await checkOnce();
    if (ONCE) {
      console.log(`modo --once: ${n} alerta(s) novo(s)`);
      return;
    }
    console.log(`[ok] ${new Date().toLocaleString('pt-BR')} — ${n} alerta(s) novo(s); próximos em ${intervalMin} min`);
    await new Promise((r) => setTimeout(r, intervalMin * 60 * 1000));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
