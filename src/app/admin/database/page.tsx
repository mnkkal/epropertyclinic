"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Database, Table, Terminal, Play, RefreshCw, ChevronLeft, ChevronRight, Search, FileCode, CheckCircle2, AlertCircle, ArrowLeft, Download, Lock, ShieldAlert } from "lucide-react";

interface TableInfo {
  name: string;
  columns: number;
  rows: number;
}

interface ColumnInfo {
  column_name: string;
  data_type: string;
  is_nullable: string;
  column_default: string | null;
}

export default function DatabaseExplorerPage() {
  const router = useRouter();

  // Authentication states
  const [authChecking, setAuthChecking] = useState(true);
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [adminUser, setAdminUser] = useState<any | null>(null);

  // Database states
  const [tables, setTables] = useState<TableInfo[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>("properties");
  const [activeTab, setActiveTab] = useState<"browse" | "structure" | "sql">("browse");
  const [columns, setColumns] = useState<ColumnInfo[]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 25, totalRows: 0, totalPages: 1 });
  const [loading, setLoading] = useState(false);
  const [searchTable, setSearchTable] = useState("");
  const [rowSearch, setRowSearch] = useState("");
  const [selectedRow, setSelectedRow] = useState<any | null>(null);

  // SQL Runner State
  const [sqlQuery, setSqlQuery] = useState("SELECT p.listing_code, p.title, t.rent, u.name as landlord, p.status\nFROM app.properties p\nLEFT JOIN app.property_terms t ON t.property_id = p.id\nLEFT JOIN app.users u ON u.id = p.landlord_id\nLIMIT 25;");
  const [sqlResults, setSqlResults] = useState<{ rows: any[]; rowCount: number; durationMs: number } | null>(null);
  const [sqlError, setSqlError] = useState<string | null>(null);
  const [sqlRunning, setSqlRunning] = useState(false);

  // 1. Strict Authentication Guard
  useEffect(() => {
    async function verifyAuth() {
      setAuthChecking(true);
      const token = typeof window !== "undefined" ? localStorage.getItem("pc_admin_token") : null;

      try {
        const res = await fetch("/api/admin/auth", {
          headers: token ? { "x-admin-token": token } : {},
          cache: "no-store",
        });

        if (res.ok) {
          const data = await res.json();
          if (data.authenticated && data.admin?.adminStaffRole === "super_admin") {
            setIsAuthorized(true);
            setAdminUser(data.admin);
            setAuthChecking(false);
            return;
          }
        }
      } catch (err) {
        console.error("Auth verification failed:", err);
      }

      setIsAuthorized(false);
      setAuthChecking(false);
    }

    verifyAuth();
  }, []);

  const getAuthHeaders = useCallback(() => {
    const token = typeof window !== "undefined" ? localStorage.getItem("pc_admin_token") || "" : "";
    return {
      "Content-Type": "application/json",
      "x-admin-token": token,
    };
  }, []);

  // 2. Fetch table data
  const fetchTableData = useCallback(async (tableName: string, page: number = 1) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/database?table=${encodeURIComponent(tableName)}&page=${page}&limit=${pagination.limit}`, {
        headers: getAuthHeaders(),
      });
      if (res.status === 401 || res.status === 403) {
        setIsAuthorized(false);
        return;
      }
      const data = await res.json();
      if (data.success) {
        setTables(data.tables || []);
        setColumns(data.columns || []);
        setRows(data.rows || []);
        setPagination(data.pagination || { page: 1, limit: 25, totalRows: 0, totalPages: 1 });
      }
    } catch (err) {
      console.error("Failed to load database table:", err);
    } finally {
      setLoading(false);
    }
  }, [pagination.limit, getAuthHeaders]);

  useEffect(() => {
    if (isAuthorized) {
      fetchTableData(selectedTable, 1);
    }
  }, [selectedTable, isAuthorized, fetchTableData]);

  const handleRunSql = async () => {
    if (!sqlQuery.trim()) return;
    setSqlRunning(true);
    setSqlError(null);
    try {
      const res = await fetch("/api/admin/database", {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ query: sqlQuery }),
      });
      const data = await res.json();
      if (data.success) {
        setSqlResults({ rows: data.rows, rowCount: data.rowCount, durationMs: data.durationMs });
      } else {
        setSqlError(data.error || "Query failed");
        setSqlResults(null);
      }
    } catch (err: any) {
      setSqlError(err.message || "Failed to execute query");
      setSqlResults(null);
    } finally {
      setSqlRunning(false);
    }
  };

  const filteredTables = tables.filter((t) => t.name.toLowerCase().includes(searchTable.toLowerCase()));
  const filteredRows = rows.filter((r) => {
    if (!rowSearch) return true;
    return Object.values(r).some((v) => String(v).toLowerCase().includes(rowSearch.toLowerCase()));
  });

  const exportCurrentTableJson = () => {
    const blob = new Blob([JSON.stringify(rows, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${selectedTable}.json`;
    a.click();
  };

  // Loading Screen
  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-400 font-mono text-xs gap-3">
        <RefreshCw className="w-5 h-5 animate-spin text-emerald-400" />
        <span>Verifying Master Admin security credentials...</span>
      </div>
    );
  }

  // Access Denied Screen (Strict Security)
  if (!isAuthorized) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 flex flex-col items-center shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 mb-4">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-white mb-2">Master Admin Authentication Required</h2>
          <p className="text-xs text-slate-400 mb-6 leading-relaxed">
            The Property Clinic Database Studio contains direct access to the PostgreSQL database engine. Access is strictly restricted to authenticated Super Administrators.
          </p>
          <Link
            href="/admin/login"
            className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded-lg transition shadow-md flex items-center justify-center gap-2"
          >
            Log in at /admin/login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans">
      {/* Top Header */}
      <header className="bg-slate-950 border-b border-slate-800 px-6 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/admin"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-medium transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Admin
          </Link>
          <div className="h-5 w-px bg-slate-800" />
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white flex items-center gap-2">
                Property Clinic Database Studio <span className="text-[10px] uppercase tracking-wider font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">phpMyAdmin Mode</span>
              </h1>
              <p className="text-[11px] text-slate-400 font-mono">schema: app · engine: PostgreSQL 16 (PGlite WASM Local) · authenticated: {adminUser?.name || "Super Admin"}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => fetchTableData(selectedTable, pagination.page)}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs rounded-lg font-medium text-slate-300 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
          <button
            onClick={exportCurrentTableJson}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-xs rounded-lg font-medium text-white shadow-sm transition"
          >
            <Download className="w-3.5 h-3.5" /> Export Table JSON
          </button>
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar: Tables list */}
        <aside className="w-72 bg-slate-950 border-r border-slate-800 flex flex-col flex-shrink-0">
          <div className="p-3 border-b border-slate-800">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-500" />
              <input
                type="text"
                placeholder="Filter tables..."
                value={searchTable}
                onChange={(e) => setSearchTable(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-slate-900 border border-slate-800 rounded-md text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
            {filteredTables.map((t) => {
              const isSelected = selectedTable === t.name;
              return (
                <button
                  key={t.name}
                  onClick={() => {
                    setSelectedTable(t.name);
                    setActiveTab("browse");
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-md flex items-center justify-between text-xs font-mono transition ${
                    isSelected
                      ? "bg-emerald-500/10 text-emerald-400 font-semibold border border-emerald-500/30"
                      : "text-slate-300 hover:bg-slate-900 hover:text-white"
                  }`}
                >
                  <span className="truncate flex items-center gap-1.5">
                    <Table className={`w-3.5 h-3.5 ${isSelected ? "text-emerald-400" : "text-slate-500"}`} />
                    {t.name}
                  </span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${isSelected ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-800 text-slate-400"}`}>
                    {t.rows}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="p-3 border-t border-slate-800 text-[11px] text-slate-500 text-center font-mono">
            {tables.length} tables in PostgreSQL
          </div>
        </aside>

        {/* Right Main Content */}
        <main className="flex-1 flex flex-col overflow-hidden bg-slate-900">
          {/* Table Header & Tabs */}
          <div className="bg-slate-950/60 border-b border-slate-800 px-6 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 font-mono">Table:</span>
              <span className="text-sm font-bold font-mono text-emerald-400">app.{selectedTable}</span>
              <span className="text-xs text-slate-500 font-mono">({pagination.totalRows} total rows)</span>
            </div>

            <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
              <button
                onClick={() => setActiveTab("browse")}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition ${
                  activeTab === "browse" ? "bg-slate-800 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Table className="w-3.5 h-3.5" /> Browse Table
              </button>
              <button
                onClick={() => setActiveTab("structure")}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition ${
                  activeTab === "structure" ? "bg-slate-800 text-white shadow-sm" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <FileCode className="w-3.5 h-3.5" /> Structure
              </button>
              <button
                onClick={() => setActiveTab("sql")}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition ${
                  activeTab === "sql" ? "bg-slate-800 text-emerald-400 shadow-sm" : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Terminal className="w-3.5 h-3.5" /> SQL Query Console
              </button>
            </div>
          </div>

          {/* TAB 1: BROWSE TABLE */}
          {activeTab === "browse" && (
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Search & Pagination Bar */}
              <div className="px-6 py-2 border-b border-slate-800 bg-slate-950/30 flex items-center justify-between text-xs">
                <div className="relative w-64">
                  <Search className="w-3 h-3 absolute left-2.5 top-2.5 text-slate-500" />
                  <input
                    type="text"
                    placeholder="Search in loaded rows..."
                    value={rowSearch}
                    onChange={(e) => setRowSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1 bg-slate-900 border border-slate-800 rounded text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-slate-400 font-mono">
                    Page {pagination.page} of {pagination.totalPages || 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => fetchTableData(selectedTable, pagination.page - 1)}
                      disabled={pagination.page <= 1 || loading}
                      className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none text-slate-300"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => fetchTableData(selectedTable, pagination.page + 1)}
                      disabled={pagination.page >= pagination.totalPages || loading}
                      className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:pointer-events-none text-slate-300"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Data Table */}
              <div className="flex-1 overflow-auto">
                {loading ? (
                  <div className="flex items-center justify-center h-64 text-slate-500 text-xs font-mono">
                    <RefreshCw className="w-4 h-4 animate-spin mr-2" /> Loading rows from PostgreSQL...
                  </div>
                ) : filteredRows.length === 0 ? (
                  <div className="flex items-center justify-center h-64 text-slate-500 text-xs font-mono">
                    No rows found in table.
                  </div>
                ) : (
                  <table className="w-full text-left text-xs font-mono border-collapse">
                    <thead className="bg-slate-950/90 text-slate-400 sticky top-0 z-10 border-b border-slate-800">
                      <tr>
                        <th className="py-2 px-3 w-12 text-slate-600 border-r border-slate-800/60 font-semibold">#</th>
                        {columns.map((c) => (
                          <th key={c.column_name} className="py-2 px-3 border-r border-slate-800/60 font-semibold whitespace-nowrap">
                            <span className="text-slate-200">{c.column_name}</span>
                            <span className="text-[10px] text-slate-500 ml-1.5 font-normal">({c.data_type})</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 text-slate-300">
                      {filteredRows.map((row, idx) => (
                        <tr
                          key={idx}
                          onClick={() => setSelectedRow(row)}
                          className="hover:bg-slate-800/50 cursor-pointer transition-colors"
                        >
                          <td className="py-1.5 px-3 text-slate-500 bg-slate-950/40 border-r border-slate-800/60 text-[10px]">
                            {(pagination.page - 1) * pagination.limit + idx + 1}
                          </td>
                          {columns.map((c) => {
                            const val = row[c.column_name];
                            const isNull = val === null || val === undefined;
                            const isObj = typeof val === "object" && val !== null;
                            const display = isNull ? "NULL" : isObj ? JSON.stringify(val) : String(val);

                            return (
                              <td
                                key={c.column_name}
                                className={`py-1.5 px-3 border-r border-slate-800/60 max-w-xs truncate ${
                                  isNull ? "text-slate-600 italic" : ""
                                }`}
                                title={display}
                              >
                                {display}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: STRUCTURE */}
          {activeTab === "structure" && (
            <div className="flex-1 overflow-auto p-6">
              <div className="max-w-4xl mx-auto">
                <h3 className="text-sm font-bold text-white mb-3">Columns & Constraints Schema</h3>
                <div className="bg-slate-950 border border-slate-800 rounded-lg overflow-hidden">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="py-2.5 px-4">Column Name</th>
                        <th className="py-2.5 px-4">Type</th>
                        <th className="py-2.5 px-4">Nullable</th>
                        <th className="py-2.5 px-4">Default Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 text-slate-300">
                      {columns.map((c) => (
                        <tr key={c.column_name} className="hover:bg-slate-900/50">
                          <td className="py-2 px-4 font-semibold text-emerald-400">{c.column_name}</td>
                          <td className="py-2 px-4 text-sky-400">{c.data_type}</td>
                          <td className="py-2 px-4">
                            {c.is_nullable === "YES" ? (
                              <span className="text-amber-400">YES</span>
                            ) : (
                              <span className="text-slate-500">NO</span>
                            )}
                          </td>
                          <td className="py-2 px-4 text-slate-400">{c.column_default || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SQL QUERY CONSOLE */}
          {activeTab === "sql" && (
            <div className="flex-1 flex flex-col overflow-hidden p-6 gap-4">
              {/* Presets */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs text-slate-400 font-medium">Quick Presets:</span>
                <button
                  onClick={() =>
                    setSqlQuery(
                      "SELECT p.listing_code, p.title, t.rent, u.name as landlord, p.status\nFROM app.properties p\nLEFT JOIN app.property_terms t ON t.property_id = p.id\nLEFT JOIN app.users u ON u.id = p.landlord_id\nLIMIT 25;"
                    )
                  }
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded text-[11px] font-mono text-slate-300 transition"
                >
                  Properties + Landlord + Rent
                </button>
                <button
                  onClick={() =>
                    setSqlQuery(
                      "SELECT u.id, u.name, u.phone, u.email, r.role, u.account_status\nFROM app.users u\nLEFT JOIN app.user_roles r ON r.user_id = u.id\nORDER BY u.created_at DESC\nLIMIT 50;"
                    )
                  }
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded text-[11px] font-mono text-slate-300 transition"
                >
                  All Users + Roles
                </button>
                <button
                  onClick={() =>
                    setSqlQuery(
                      "SELECT l.provider, count(*) as count\nFROM app.asset_locations l\nGROUP BY l.provider;"
                    )
                  }
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded text-[11px] font-mono text-slate-300 transition"
                >
                  Media Providers Count
                </button>
                <button
                  onClick={() =>
                    setSqlQuery(
                      "SELECT e.sender_name, e.sender_phone, p.title as property_title, e.message, e.status\nFROM app.enquiries e\nLEFT JOIN app.properties p ON p.id = e.property_id;"
                    )
                  }
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded text-[11px] font-mono text-slate-300 transition"
                >
                  Active Enquiries
                </button>
              </div>

              {/* Editor */}
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 flex flex-col gap-2">
                <textarea
                  rows={5}
                  value={sqlQuery}
                  onChange={(e) => setSqlQuery(e.target.value)}
                  className="w-full bg-transparent font-mono text-xs text-emerald-400 placeholder-slate-600 focus:outline-none resize-y"
                  placeholder="Type any SQL query here..."
                />
                <div className="flex items-center justify-between border-t border-slate-800 pt-2">
                  <span className="text-[11px] text-slate-500 font-mono">Press Run SQL or Cmd/Ctrl+Enter</span>
                  <button
                    onClick={handleRunSql}
                    disabled={sqlRunning}
                    className="flex items-center gap-1.5 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold shadow transition"
                  >
                    <Play className={`w-3.5 h-3.5 ${sqlRunning ? "animate-spin" : ""}`} /> Run SQL
                  </button>
                </div>
              </div>

              {/* Results */}
              <div className="flex-1 overflow-auto bg-slate-950 border border-slate-800 rounded-lg p-3">
                {sqlError ? (
                  <div className="p-3 bg-red-950/50 border border-red-800 rounded text-red-300 text-xs font-mono flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold">SQL Execution Error</div>
                      <div className="mt-1">{sqlError}</div>
                    </div>
                  </div>
                ) : sqlResults ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-mono text-slate-400 pb-2 border-b border-slate-800">
                      <span className="text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Query executed successfully in {sqlResults.durationMs}ms
                      </span>
                      <span>{sqlResults.rowCount} rows returned</span>
                    </div>

                    {sqlResults.rows.length > 0 ? (
                      <div className="overflow-auto max-h-96">
                        <table className="w-full text-left text-xs font-mono border-collapse">
                          <thead className="bg-slate-900 sticky top-0 border-b border-slate-800 text-slate-300">
                            <tr>
                              {Object.keys(sqlResults.rows[0]).map((col) => (
                                <th key={col} className="py-2 px-3 border-r border-slate-800/60 font-semibold">
                                  {col}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800 text-slate-300">
                            {sqlResults.rows.map((r, i) => (
                              <tr key={i} className="hover:bg-slate-900/50">
                                {Object.values(r).map((v: any, j) => (
                                  <td key={j} className="py-1.5 px-3 border-r border-slate-800/60 max-w-xs truncate">
                                    {v === null ? <span className="text-slate-600 italic">NULL</span> : typeof v === "object" ? JSON.stringify(v) : String(v)}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="text-slate-500 text-xs font-mono py-4 text-center">Command executed with 0 rows returned.</div>
                    )}
                  </div>
                ) : (
                  <div className="text-slate-500 text-xs font-mono py-8 text-center">
                    Click "Run SQL" to execute the query above.
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Row Detail Modal */}
      {selectedRow && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-slate-950 border border-slate-800 rounded-xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white font-mono flex items-center gap-2">
                <Table className="w-4 h-4 text-emerald-400" /> Row Details ({selectedTable})
              </h4>
              <button
                onClick={() => setSelectedRow(null)}
                className="text-slate-400 hover:text-white text-xs px-2 py-1 rounded bg-slate-800"
              >
                Close (ESC)
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-2 flex-1">
              {Object.entries(selectedRow).map(([key, val]) => (
                <div key={key} className="bg-slate-900 border border-slate-800/80 rounded-md p-2 text-xs font-mono">
                  <div className="text-emerald-400 text-[11px] font-semibold">{key}</div>
                  <div className="mt-1 text-slate-200 break-words whitespace-pre-wrap">
                    {val === null ? <span className="text-slate-600 italic">NULL</span> : typeof val === "object" ? JSON.stringify(val, null, 2) : String(val)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
