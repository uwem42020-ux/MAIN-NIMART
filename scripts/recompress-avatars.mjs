// scripts/recompress-avatars.mjs
// One-time script: re-compress existing PROVIDER avatar images in R2
// from 800px/q80 to 480px/q72 (overwrites in place, same URL).
//
// Usage:
//   cd D:\Nimart\nimart-next
//   node scripts/recompress-avatars.mjs --limit 3     # test on 3 first
//   node scripts/recompress-avatars.mjs               # full batch
//
// Safety:
//   - Reads only (profiles table). Does not touch DB or URLs.
//   - Skips non-R2 URLs (logs them).
//   - Skips PNGs (logs them) to avoid flattening transparency.
//   - Writes recompress-log-<timestamp>.json after every run.
//   - --limit N processes at most N images (for a safe test run).

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const R2_ENDPOINT = process.env.R2_ENDPOINT;
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME;
const R2_PUBLIC_URL = process.env.R2_PUBLIC_URL;

if (
  !SUPABASE_URL || !SUPABASE_SERVICE_KEY ||
  !R2_ENDPOINT || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY ||
  !R2_BUCKET_NAME || !R2_PUBLIC_URL
) {
  console.error('Missing env vars. Check .env.local / .env in nimart-next');
  process.exit(1);
}

// --limit N (optional)
const args = process.argv.slice(2);
let limit = Infinity;
const limitIdx = args.indexOf('--limit');
if (limitIdx >= 0 && args[limitIdx + 1]) {
  limit = parseInt(args[limitIdx + 1], 10);
  if (!Number.isFinite(limit) || limit <= 0) {
    console.error('Invalid --limit value');
    process.exit(1);
  }
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { persistSession: false },
});

const s3 = new S3Client({
  region: 'auto',
  endpoint: R2_ENDPOINT,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
  },
});

const publicPrefix = R2_PUBLIC_URL.replace(/\/$/, '') + '/';

function urlToKey(url) {
  if (!url.startsWith(publicPrefix)) return null;
  return url.slice(publicPrefix.length);
}

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function main() {
  console.log('Fetching PROVIDER avatars from Supabase...');

  // Only providers (is_provider = true) — not customers
  const { data, error } = await supabase
    .from('profiles')
    .select('id, avatar_url')
    .eq('is_provider', true)
    .not('avatar_url', 'is', null)
    .neq('avatar_url', '');

  if (error) {
    console.error('Supabase error:', error);
    process.exit(1);
  }

  console.log(`Found ${data.length} provider rows with avatar_url.`);

  const targets = limit < data.length ? data.slice(0, limit) : data;
  console.log(
    limit < data.length
      ? `--limit ${limit}: processing only the first ${targets.length}.`
      : `Processing all ${targets.length}.`
  );

  const results = [];
  let ok = 0;
  let skipped = 0;
  let failed = 0;

  for (let i = 0; i < targets.length; i++) {
    const row = targets[i];
    const url = row.avatar_url;
    const key = urlToKey(url);

    if (!key) {
      console.log(`[${i + 1}/${targets.length}] SKIP (not R2): ${url}`);
      skipped++;
      results.push({ id: row.id, url, status: 'skipped', reason: 'not R2 URL' });
      continue;
    }

    // Skip PNGs — converting to JPEG would flatten transparency
    const lowerKey = key.toLowerCase();
    const looksLikePng = lowerKey.endsWith('.png');

    try {
      // 1. Download original
      const getCmd = new GetObjectCommand({ Bucket: R2_BUCKET_NAME, Key: key });
      const obj = await s3.send(getCmd);
      const originalBuffer = await streamToBuffer(obj.Body);

      // 2. Detect actual format via sharp (handles misnamed files too)
      const meta = await sharp(originalBuffer).metadata();

      if (meta.format === 'png' || looksLikePng) {
        console.log(
          `[${i + 1}/${targets.length}] SKIP (PNG — would flatten transparency): ${key}`
        );
        skipped++;
        results.push({
          id: row.id, url, key, status: 'skipped',
          reason: 'PNG detected',
          format: meta.format,
        });
        continue;
      }

      // 3. Re-compress
      const optimizedBuffer = await sharp(originalBuffer)
        .resize({ width: 480, withoutEnlargement: true })
        .jpeg({ quality: 72, mozjpeg: true })
        .toBuffer();

      // 4. Upload back to the same key (overwrite)
      const putCmd = new PutObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: key,
        Body: optimizedBuffer,
        ContentType: 'image/jpeg',
        CacheControl: 'public, max-age=31536000',
      });
      await s3.send(putCmd);

      const before = originalBuffer.length;
      const after = optimizedBuffer.length;
      const pct = ((1 - after / before) * 100).toFixed(1);

      console.log(
        `[${i + 1}/${targets.length}] OK  ${key}  ${(before / 1024).toFixed(0)}KB → ${(after / 1024).toFixed(0)}KB (-${pct}%)`
      );
      ok++;
      results.push({
        id: row.id, url, key, status: 'ok',
        format: meta.format,
        beforeBytes: before, afterBytes: after,
      });
    } catch (e) {
      console.error(`[${i + 1}/${targets.length}] FAIL ${key}:`, e.message);
      failed++;
      results.push({ id: row.id, url, key, status: 'failed', error: e.message });
    }
  }

  // Save log (append a timestamp so multiple runs don't overwrite each other)
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const logPath = path.resolve(process.cwd(), `recompress-log-${stamp}.json`);
  fs.writeFileSync(logPath, JSON.stringify({ limit, results }, null, 2));

  console.log(`\nDone. ok=${ok} skipped=${skipped} failed=${failed}`);
  console.log(`Log saved to: ${logPath}`);
}

main().catch((e) => {
  console.error('Fatal error:', e);
  process.exit(1);
});