import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { NextResponse, type NextRequest } from 'next/server';
import { ALLOWED_REPLAY_EXTENSIONS } from '@/integrations/storage/replay-storage';
import { getCurrentActor } from '@/lib/auth';
import { getEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';

/**
 * Emite tokens de subida directa navegador → Vercel Blob para replays (HC-SRS-AG-05),
 * evitando el límite de 4.5 MB del cuerpo de las funciones serverless.
 */
export async function POST(request: NextRequest) {
  const env = getEnv();
  if (!env.BLOB_READ_WRITE_TOKEN) return NextResponse.json({ error: 'blob_disabled' }, { status: 404 });
  const objBody = (await request.json()) as HandleUploadBody;
  try {
    const objResult = await handleUpload({
      body: objBody,
      request,
      token: env.BLOB_READ_WRITE_TOKEN,
      onBeforeGenerateToken: async (strPathname) => {
        const objActor = await getCurrentActor();
        if (!objActor || objActor.eRole !== 'STUDENT') throw new Error('unauthorized');
        const strExt = strPathname.slice(strPathname.lastIndexOf('.')).toLowerCase();
        if (!(ALLOWED_REPLAY_EXTENSIONS as readonly string[]).includes(strExt)) throw new Error('extension_not_allowed');
        return {
          maximumSizeInBytes: env.REPLAY_MAX_MB * 1024 * 1024,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ strUserId: objActor.strUserId }),
        };
      },
    });
    return NextResponse.json(objResult);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
