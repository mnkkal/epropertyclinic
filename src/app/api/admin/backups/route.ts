import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/server-db';
import { backupEngine } from '@/lib/backup/engine';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const token = req.headers.get('x-admin-token') || req.cookies.get('pc_admin_token')?.value;
    if (!db.verifyAdminToken(token)) {
      return NextResponse.json({ error: 'Access Denied: Admin authorization required.' }, { status: 401 });
    }

    const runs = await backupEngine.getBackupRuns(50);
    return NextResponse.json({ success: true, runs });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to list backups' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = req.headers.get('x-admin-token') || req.cookies.get('pc_admin_token')?.value;
    if (!db.verifyAdminToken(token)) {
      return NextResponse.json({ error: 'Access Denied: Admin authorization required.' }, { status: 401 });
    }

    const identity = db.getAdminIdentity(token);
    if (!identity || identity.adminStaffRole !== 'super_admin') {
      return NextResponse.json({ error: 'Super Admin privileges required to trigger backups.' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const scope = body.scope || 'database_only';

    const result = await backupEngine.createBackup({ scope });
    return NextResponse.json({ success: true, backup: result });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Backup failed' }, { status: 500 });
  }
}
