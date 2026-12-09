import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export async function POST(req: Request) {
  try {
    const { path } = await req.json();

    // 1. Verify the user is logged in and is an admin
    // (Assuming you have a way to check admin, or just checking if they are authenticated)
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const token = authHeader.replace('Bearer ', '');

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    // Verify the token using the anon client
    const supabaseAnon = createClient(supabaseUrl, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
    const { data: { user }, error: authError } = await supabaseAnon.auth.getUser(token);
    
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 2. Use the Service Role Key to generate a signed URL
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
    
    // The path should be the file path inside the bucket (e.g., "user-id/123-id_card.jpg")
    // We need to extract it from the full URL stored in the DB
    const cleanPath = path.split('/verification-documents/')[1];

    if (!cleanPath) {
      return NextResponse.json({ error: 'Invalid document path' }, { status: 400 });
    }

    // Generate a secure link valid for 60 minutes (3600 seconds)
    const { data: signedData, error: signError } = await supabaseAdmin.storage
      .from('verification-documents')
      .createSignedUrl(cleanPath, 3600);

    if (signError) {
      throw signError;
    }

    return NextResponse.json({ signedUrl: signedData.signedUrl });

  } catch (error: any) {
    console.error('Error generating signed URL:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}