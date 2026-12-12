import { NextResponse } from 'next/server';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File;
    const bucketName = formData.get('bucket') as string;
    const path = formData.get('path') as string;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // 1. Convert File to ArrayBuffer and then to a Buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // 2. Resize the image using sharp
    // This makes the image max 800px wide (covers both avatars and portfolio)
    // It converts to JPEG, reducing a 3MB photo to ~100KB.
    const optimizedBuffer = await sharp(buffer)
      .resize({ width: 800, withoutEnlargement: true }) // Don't upscale small images
      .jpeg({ quality: 80, mozjpeg: true })            // Compress heavily
      .toBuffer();

    // 3. Initialize Cloudflare R2 client
    const s3 = new S3Client({
      region: 'auto',
      endpoint: process.env.R2_ENDPOINT!,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
      },
    });

    // 4. Upload to R2. 
    // Note: If the path originally ended in .png or .heic, we change it to .jpg 
    // because sharp converted it to JPEG.
    const finalPath = path.replace(/\.[^/.]+$/, '') + '.jpg';
    const key = `${bucketName}/${finalPath}`;

    const command = new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME!,
      Key: key,
      Body: optimizedBuffer,
      ContentType: 'image/jpeg', // Always JPEG now
      CacheControl: 'public, max-age=31536000, max-age=31536000', // 1 year cache
    });

    await s3.send(command);

    // 5. Return the public URL
    const publicUrl = `${process.env.R2_PUBLIC_URL}/${key}`;

    return NextResponse.json({ url: publicUrl });
  } catch (error: any) {
    console.error('Upload error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}