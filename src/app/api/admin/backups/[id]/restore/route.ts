import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/server-db';
import { backupEngine } from '@/lib/backup/engine';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const token = req.headers.get('x-admin-token') || req.cookies.get('pc_admin_token')?.value;
    if (!db.verifyAdminToken(token)) {
      return NextResponse.json({ error: 'Access Denied: Admin authorization required.' }, { status: 401 });
    }

    const identity = db.getAdminIdentity(token);
    if (!identity || identity.adminStaffRole !== 'super_admin') {
      return NextResponse.json({ error: 'Super Admin privileges required to manage restores.' }, { status: 403 });
    }

    const { id: sourceRunId } = await params;
    const body = await req.json().catch(() => ({}));
    const action = body.action || 'preview'; // 'preview' or 'execute'

    if (action === 'preview') {
      const mode = body.mode || 'missing_records_only';
      const preview = await backupEngine.validateAndPreviewRestore({
        sourceRunId,
        mode,
        requestedBy: identity.id,
      });
      return NextResponse.json({ success: true, preview });
    } else if (action === 'execute') {
      const restoreRunId = body.restoreRunId;
      if (!restoreRunId) {
        return NextResponse.json({ error: 'restoreRunId is required to execute restore' }, { status: 400 });
      }

      const result = await backupEngine.executeRestore(restoreRunId);
      return NextResponse.json({ success: true, result });
    } else {
      return NextResponse.json({ error: `Unknown action ${action}` }, { status: 400 });
    }
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Restore operation failed' }, { status: 500 });
  }
}
