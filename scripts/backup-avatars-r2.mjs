// scripts/backup-avatars-r2.mjs
// Copies every object under avatars/ to avatars-backup-YYYY-MM-DD/ inside the same R2 bucket.
// Does NOT modify, delete, or touch the originals. Read-only on source, write-only to the backup prefix.
//
// Usage:
//   cd D:\Nimart\nimart-next
//   node scripts/backup-avatars-r2.mjs

import path from 'node:path';
import { S3Client, ListObjectsV2Command, CopyObjectCommand } from '@aws-sdk/client-s3';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const R2_ENDPOINT = process.env.R2_ENDPOINT;
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME;

if (!R2_ENDPOINT || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET_NAME) {
  console.error('Missing R2 env vars in .env.local / .env');
  process.exit(1);
}

const s3 = new S3Client({
  region: 'auto',
  endpoint: R2_ENDPOINT,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
  },
});

const stamp = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
const BACKUP_PREFIX = `avatars-backup-${stamp}/`;

async function main() {
  console.log(`Backing up objects under "avatars/" to "${BACKUP_PREFIX}"...`);

  let continuationToken;
  let copied = 0;
  let failed = 0;
  let seen = 0;

  do {
    const list = await s3.send(
      new ListObjectsV2Command({
        Bucket: R2_BUCKET_NAME,
        Prefix: 'avatars/',
        ContinuationToken: continuationToken,
        MaxKeys: 1000,
      })
    );

    for (const obj of list.Contents || []) {
      if (!obj.Key || obj.Key.endsWith('/')) continue; // skip folder markers
      seen++;
      const destKey = BACKUP_PREFIX + obj.Key.slice('avatars/'.length);

      try {
        await s3.send(
          new CopyObjectCommand({
            Bucket: R2_BUCKET_NAME,
            CopySource: `${R2_BUCKET_NAME}/${encodeURIComponent(obj.Key)}`,
            Key: destKey,
            MetadataDirective: 'COPY',
          })
        );
        copied++;
        if (copied <= 5 || copied % 25 === 0) {
          console.log(`  copied ${copied}  (${obj.Key} → ${destKey})`);
        }
      } catch (e) {
        failed++;
        console.error(`  FAILED ${obj.Key}:`, e.message);
      }
    }

    continuationToken = list.IsTruncated ? list.NextContinuationToken : undefined;
  } while (continuationToken);

  console.log(`\nDone. seen=${seen} copied=${copied} failed=${failed}`);
  console.log(`Backup prefix: ${BACKUP_PREFIX}`);
}

main().catch((e) => {
  console.error('Fatal:', e);
  process.exit(1);
});