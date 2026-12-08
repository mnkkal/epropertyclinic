#!/usr/bin/env node
import readline from 'node:readline';
import { getDb, closeDb } from '../src/lib/db/client';

async function listTables(db: any) {
  const query = `
    SELECT 
      t.table_name AS "table",
      (SELECT count(*) FROM information_schema.columns c WHERE c.table_schema = 'app' AND c.table_name = t.table_name) AS "columns"
    FROM information_schema.tables t
    WHERE t.table_schema = 'app'
    ORDER BY t.table_name;
  `;
  const res = await db.execute(query);
  const rows = res.rows || [];

  // Fetch row counts for each table
  const results = [];
  for (const r of rows) {
    try {
      const countRes = await db.execute(`SELECT count(*)::int AS count FROM "app"."${r.table}"`);
      results.push({
        Table: r.table,
        Columns: Number(r.columns),
        Rows: countRes.rows?.[0]?.count ?? 0,
      });
    } catch {
      results.push({
        Table: r.table,
        Columns: Number(r.columns),
        Rows: 'N/A',
      });
    }
  }

  console.log('\n📦 VASSGO LOCAL DATABASE TABLES (Schema: app):');
  console.table(results);
}

async function selectFromTable(db: any, tableName: string, limit: number = 20) {
  const cleanName = tableName.replace(/^app\./, '').replace(/[^a-zA-Z0-9_]/g, '');
  try {
    const res = await db.execute(`SELECT * FROM "app"."${cleanName}" LIMIT ${limit};`);
    console.log(`\n📋 Previewing table "app"."${cleanName}" (Limit ${limit}):`);
    if (res.rows && res.rows.length > 0) {
      console.table(res.rows);
      console.log(`Returned ${res.rows.length} row(s).`);
    } else {
      console.log('(0 rows found)');
    }
  } catch (err: any) {
    console.error(`Error querying table "${cleanName}":`, err.message || err);
  }
}

async function executeRawQuery(db: any, sqlQuery: string) {
  try {
    const startTime = Date.now();
    const res = await db.execute(sqlQuery);
    const elapsed = Date.now() - startTime;

    if (res.rows && res.rows.length > 0) {
      console.table(res.rows);
      console.log(`\n✅ Query returned ${res.rows.length} row(s) in ${elapsed}ms.`);
    } else {
      console.log(`\n✅ Command executed successfully in ${elapsed}ms. (0 rows returned)`);
    }
  } catch (err: any) {
    console.error(`\n❌ SQL Error:`, err.message || err);
  }
}

async function startRepl(db: any) {
  console.log(`
========================================================================
🚀 VASSGO SQL COMMAND PROMPT (PostgreSQL 16 WASM Local Database)
========================================================================
Commands:
  .tables or \\dt       List all tables and row counts
  .schema <table>      Show columns for a table
  SELECT ...           Run any SQL query
  exit or \\q          Exit the shell
========================================================================
`);

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: 'vassgo-db> ',
  });

  rl.prompt();

  rl.on('line', async (line) => {
    const input = line.trim();

    if (!input) {
      rl.prompt();
      return;
    }

    if (input === 'exit' || input === 'quit' || input === '\\q' || input === '.exit') {
      rl.close();
      return;
    }

    if (input === '.tables' || input === '\\dt' || input === 'tables') {
      await listTables(db);
      rl.prompt();
      return;
    }

    if (input.startsWith('.schema ') || input.startsWith('\\d ')) {
      const parts = input.split(' ');
      const tName = (parts[1] || '').replace(/^app\./, '').replace(/[^a-zA-Z0-9_]/g, '');
      const cols = await db.execute(`
        SELECT column_name, data_type, is_nullable, column_default
        FROM information_schema.columns
        WHERE table_schema = 'app' AND table_name = '${tName}'
        ORDER BY ordinal_position;
      `);
      console.table(cols.rows || []);
      rl.prompt();
      return;
    }

    await executeRawQuery(db, input);
    rl.prompt();
  });

  rl.on('close', async () => {
    console.log('\nGoodbye!');
    await closeDb();
    process.exit(0);
  });
}

async function main() {
  const args = process.argv.slice(2);
  const db = await getDb();

  try {
    if (args.length === 0 || args[0] === 'repl' || args[0] === 'interactive') {
      await startRepl(db);
      return; // REPL handles closing
    }

    const command = args[0].toLowerCase();

    if (command === 'tables' || command === 'list' || command === '\\dt') {
      await listTables(db);
    } else if (command === 'select' || command === 'view') {
      const table = args[1] || 'properties';
      const limit = parseInt(args[2] || '20', 10);
      await selectFromTable(db, table, limit);
    } else if (command === 'query' || command === '-e') {
      const query = args.slice(1).join(' ');
      await executeRawQuery(db, query);
    } else {
      // Treat the entire argument string as a SQL query
      const fullQuery = args.join(' ');
      await executeRawQuery(db, fullQuery);
    }
  } finally {
    if (args.length > 0 && args[0] !== 'repl' && args[0] !== 'interactive') {
      await closeDb();
    }
  }
}

main().catch((err) => {
  console.error('Fatal CLI Error:', err);
  process.exit(1);
});
