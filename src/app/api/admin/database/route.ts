import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db/client";
import { db as serverDb } from "@/lib/server-db";

export const dynamic = "force-dynamic";

function authenticateAdmin(req: NextRequest) {
  const token =
    req.headers.get("x-admin-token") || req.cookies.get("pc_admin_token")?.value;

  if (!token || !serverDb.verifyAdminToken(token)) {
    return {
      authorized: false,
      response: NextResponse.json(
        { error: "Access Denied: Master Admin authentication required. Please log in at /admin/login." },
        { status: 401 }
      ),
    };
  }

  const identity = serverDb.getAdminIdentity(token);
  if (!identity || identity.adminStaffRole !== "super_admin") {
    return {
      authorized: false,
      response: NextResponse.json(
        { error: "Access Denied: Super Admin role required to access raw database explorer." },
        { status: 403 }
      ),
    };
  }

  return { authorized: true, identity };
}

export async function GET(req: NextRequest) {
  const auth = authenticateAdmin(req);
  if (!auth.authorized) {
    return auth.response;
  }

  try {
    const db = await getDb();
    const url = new URL(req.url);
    const tableName = url.searchParams.get("table");
    const page = parseInt(url.searchParams.get("page") || "1", 10);
    const limit = Math.min(parseInt(url.searchParams.get("limit") || "50", 10), 200);
    const offset = (page - 1) * limit;

    // 1. Get all tables in schema 'app'
    const tablesQuery = `
      SELECT 
        t.table_name AS "table",
        (SELECT count(*) FROM information_schema.columns c WHERE c.table_schema = 'app' AND c.table_name = t.table_name) AS "columns"
      FROM information_schema.tables t
      WHERE t.table_schema = 'app'
      ORDER BY t.table_name;
    `;
    const tablesRes = await db.execute(tablesQuery);
    const tablesList = tablesRes.rows || [];

    const tablesWithCounts = [];
    for (const t of tablesList) {
      try {
        const countRes = await db.execute(`SELECT count(*)::int AS count FROM "app"."${t.table}"`);
        tablesWithCounts.push({
          name: t.table,
          columns: Number(t.columns),
          rows: countRes.rows?.[0]?.count ?? 0,
        });
      } catch {
        tablesWithCounts.push({
          name: t.table,
          columns: Number(t.columns),
          rows: 0,
        });
      }
    }

    if (!tableName) {
      return NextResponse.json({
        success: true,
        tables: tablesWithCounts,
      });
    }

    // 2. If a specific table was requested, get columns and rows
    const cleanTable = tableName.replace(/^app\./, '').replace(/[^a-zA-Z0-9_]/g, '');

    const columnsQuery = `
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_schema = 'app' AND table_name = '${cleanTable}'
      ORDER BY ordinal_position;
    `;
    const columnsRes = await db.execute(columnsQuery);

    const rowsQuery = `SELECT * FROM "app"."${cleanTable}" LIMIT ${limit} OFFSET ${offset};`;
    const rowsRes = await db.execute(rowsQuery);

    const countRes = await db.execute(`SELECT count(*)::int AS count FROM "app"."${cleanTable}"`);
    const totalRows = countRes.rows?.[0]?.count ?? 0;

    return NextResponse.json({
      success: true,
      table: cleanTable,
      columns: columnsRes.rows || [],
      rows: rowsRes.rows || [],
      pagination: {
        page,
        limit,
        totalRows,
        totalPages: Math.ceil(totalRows / limit),
      },
      tables: tablesWithCounts,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Database query failed" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = authenticateAdmin(req);
  if (!auth.authorized) {
    return auth.response;
  }

  try {
    const db = await getDb();
    const body = await req.json();
    const query = body.query?.trim();

    if (!query) {
      return NextResponse.json({ error: "SQL query is required" }, { status: 400 });
    }

    // Security guard: prevent dropping database or public schema
    if (/drop\s+(database|schema)/i.test(query)) {
      return NextResponse.json(
        { error: "Security violation: DROP DATABASE and DROP SCHEMA commands are disallowed." },
        { status: 403 }
      );
    }

    const startTime = Date.now();
    const res = await db.execute(query);
    const durationMs = Date.now() - startTime;

    return NextResponse.json({
      success: true,
      rows: res.rows || [],
      fields: res.fields || [],
      rowCount: res.rows?.length ?? 0,
      durationMs,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "SQL Execution Error" }, { status: 400 });
  }
}
