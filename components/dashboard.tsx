"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Activity, ArrowDownRight, ArrowUpRight, Bell, BriefcaseBusiness, CalendarDays,
  Check, ChevronDown, CircleDollarSign, Clock3, Download, FileText, Gauge,
  LayoutDashboard, Lightbulb, LogOut, Menu, Moon, MoreHorizontal, Pencil,
  Plus, Search, Settings, ShieldAlert, SlidersHorizontal, Sparkles, Sun,
  Trash2, Upload, Wallet, X, ChevronLeft, ChevronRight, CheckSquare,
  Square, Globe, type LucideIcon,
} from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ComposedChart, Legend,
  Line, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Button, CardTitle, Field, inputClass } from "@/components/ui";
import dynamic from "next/dynamic";
import { WorkspaceQuestion, ProfileForm } from "@/components/workspace-question";
const LandingPage = dynamic(() => import("./landing-page").then(module => module.LandingPage));
import { DashboardCharts } from "@/components/dashboard-charts";
const InvoicesManager = dynamic(() => import("./invoices-manager").then(module => module.InvoicesManager));

const API = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || (process.env.NODE_ENV !== "production" ? "http://localhost:8000" : "");
const demoEnabled = process.env.NEXT_PUBLIC_DEMO_ENABLED === "true" ||
  (process.env.NEXT_PUBLIC_DEMO_ENABLED === undefined && process.env.NODE_ENV !== "production");
const categories = [
  "Sales Revenue", "Service Revenue", "Interest Income", "Investment Income", "Other Income",
  "Salaries", "Rent", "Utilities", "Marketing", "Inventory", "Transportation",
  "Software Subscriptions", "Taxes", "Loan Repayments", "Maintenance", "Other Expenses",
  "Inter-account Transfer"
];
const navSections: { title: string; items: { id: string; label: string; icon: LucideIcon }[] }[] = [
  { title: "WORKSPACE", items: [{ id: "overview", label: "Overview", icon: LayoutDashboard }, { id: "transactions", label: "Transactions", icon: CircleDollarSign }, { id: "revenue", label: "Revenue analytics", icon: Activity }, { id: "expenses", label: "Expense analytics", icon: SlidersHorizontal }, { id: "cashflow", label: "Cash flow", icon: Wallet }] },
  { title: "INTELLIGENCE", items: [{ id: "forecast", label: "AI forecasting", icon: Sparkles }, { id: "risk", label: "Risk analysis", icon: ShieldAlert }, { id: "simulator", label: "What-if simulator", icon: Gauge }, { id: "insights", label: "Business insights", icon: Lightbulb }] },
  { title: "MANAGE", items: [{ id: "accounts", label: "Accounts & invoices", icon: FileText }, { id: "recurring", label: "Recurring items", icon: CalendarDays }, { id: "reports", label: "Reports", icon: FileText }, { id: "notifications", label: "Notifications", icon: Bell }, { id: "settings", label: "Settings", icon: Settings }] },
];

type Business = { id: number; name: string; currency: string; opening_cash: string; minimum_reserve: string; is_demo: boolean };
type User = { id: number; name: string; email: string };
type Transaction = {
  id: number;
  kind: "income" | "expense" | "transfer";
  category: string;
  amount: number;
  date: string;
  description: string;
  payment_method: string;
  status: string;
  reference?: string;
  account_id?: number | null;
  to_account_id?: number | null;
};
type Overview = {
  business: { id: number; name: string; currency: string; is_demo: boolean; opening_cash: string; minimum_reserve: string };
  period: { months: number; start: string; end: string };
  kpis: Record<string, number | null>;
  monthly: { month: string; revenue: number; expenses: number; net_cash_flow: number }[];
  expense_categories: { category: string; amount: number; share_pct: number }[];
  revenue_categories?: { category: string; amount: number; share_pct: number }[];
  recent_transactions: Transaction[];
  upcoming_obligations: Transaction[];
  insights: Insight[];
};
type Insight = { title: string; description: string; supporting_figures: Record<string, unknown>; period: string; severity: string; recommended_action: string; reference: string };
type Forecast = { validation_folds?: number; selected_model: string; status?: string; training_start: string | null; training_end: string | null; metrics: { model: string; mae: number; rmse: number; mape: number | null; wape: number | null; selected: boolean }[]; predictions: { date: string; value: number; lower: number; upper: number }[] };
type CashDay = { date: string; inflows: number; outflows: number; balance: number; lower_balance: number; upper_balance: number };
type Cashflow = { opening_balance: number; minimum_reserve: number; minimum_expected_balance: number; shortfall: { date: string; amount_below_reserve: number } | null; days: CashDay[]; revenue_model: string; expense_model: string; confirmed_obligations: number; recurring_occurrences: number };
type Scenario = { id?: number; name: string; assumptions?: Record<string, number>; monthly_revenue?: number; monthly_expenses?: number; monthly_net_cash_flow?: number; closing_cash?: number; cash_runway_days?: number | null; risk?: string; horizon_months?: number };
type ImportField = "date" | "amount" | "kind" | "category" | "description";
type ImportPreview = { mapping_required?: boolean; rows: Record<string, unknown>[]; errors: { line: number; error: string }[]; valid_count: number; invalid_count: number; columns: string[]; mapping: Partial<Record<ImportField, string | null>> };
type ImportResult = { imported: number; duplicates: number; errors: { row: number; error: string }[] };
type RiskSnapshot = { score: number | null; category: string; indicators: { cash_coverage_months: number | null; cash_margin_pct: number | null; reserve_breach: { date: string; amount_below_reserve: number } | null; monthly_revenue_growth_pct: number | null }; deductions: Record<string, number>; methodology: string };
type Recurring = { id: number; kind: "income" | "expense"; category: string; amount: number; frequency: "weekly" | "monthly" | "quarterly"; next_date: string; end_date: string | null; description: string; payment_method: string; enabled: boolean };
type ScenarioInput = { revenue_change_pct: number; expense_change_pct: number; one_time_cost: number; new_monthly_revenue: number; marketing_reduction_pct: number; salary_increase_pct: number; inventory_increase_pct: number; new_hire_monthly_cost: number; campaign_monthly_cost: number; additional_loan_payment: number; loan_proceeds: number; capital_investment: number; horizon_months: number };
type ReportRecord = { id: number; report_type: string; format: string; period_months: number; file_name: string; generated_at: string | null };
type Account = { id: number; name: string; account_type: string; currency: string; opening_balance: number; current_balance: number; is_active: boolean };
type Invoice = { id: number; direction: "receivable" | "payable"; invoice_number: string; counterparty: string; issue_date: string; due_date: string; amount: number; amount_paid: number; amount_due: number; currency: string; category: string; account_id: number | null; status: string; description: string };
type WorkspaceMember = { id: number; user_id: number; name: string; email: string; role: "owner" | "admin" | "accountant" | "viewer" };

const transactionSchema = z.object({
  kind: z.enum(["income", "expense", "transfer"]),
  category: z.string().min(2, "Choose a category"),
  amount: z.coerce.number().positive("Enter an amount greater than zero"),
  date: z.string().min(1),
  description: z.string().max(240),
  payment_method: z.string().min(1),
  status: z.enum(["completed", "pending", "scheduled"]),
  account_id: z.coerce.number().optional().nullable(),
  to_account_id: z.coerce.number().optional().nullable(),
});
type TransactionForm = z.infer<typeof transactionSchema>;

function currency(value: number | null | undefined, code = "INR", compact = false) {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: code,
    maximumFractionDigits: compact ? 0 : 2,
    notation: compact && Math.abs(amount) >= 100000 ? "compact" : "standard"
  }).format(Number.isFinite(amount) ? amount : 0);
}
function fmtDate(value?: string) {
  return value ? new Date(value + (value.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
}
function monthLabel(value: string) {
  return new Date(value + "-01T00:00:00").toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
}
function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}

class ApiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

async function readResponse(response: Response) {
  if (!response.ok) {
    let message = `Request failed (${response.status}). Please try again.`;
    try {
      const { detail } = await response.json();
      if (typeof detail === "string") message = detail;
      else if (Array.isArray(detail)) message = detail.map(issue => issue.msg).filter(Boolean).join("; ") || message;
    } catch { /* Keep the HTTP status for non-JSON errors. */ }
    throw new ApiError(response.status, message);
  }
  return response.status === 204 ? null : response.json();
}

type Session = { token: string; businessId: number | null; notice?: string };
const signedOut: Session = { token: "", businessId: null };

export default function Dashboard() {
  const [session, setSession] = useState<Session>(signedOut);
  const current = useRef(session);
  useEffect(() => {
    const restore = () => {
      const token = localStorage.getItem("finsight-token") || "";
      const businessId = token ? Number(localStorage.getItem("finsight-business")) || null : null;
      if (current.current.token === token && current.current.businessId === businessId) return;
      current.current = { token, businessId };
      setSession(current.current);
    };
    const timer = window.setTimeout(restore, 0);
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === "finsight-token" || event.key === "finsight-business") restore();
    };
    window.addEventListener("storage", onStorage);
    return () => { window.clearTimeout(timer); window.removeEventListener("storage", onStorage); };
  }, []);
  const changeSession = useCallback((next: Session) => {
    // Ignore callbacks from a workspace that has since been unmounted.
    if (current.current !== session) return;
    current.current = next;
    if (next.token) localStorage.setItem("finsight-token", next.token);
    else localStorage.removeItem("finsight-token");
    if (next.businessId) localStorage.setItem("finsight-business", String(next.businessId));
    else localStorage.removeItem("finsight-business");
    setSession(next);
  }, [session]);
  // Remount all tenant-scoped state, including drafts and in-flight render updates.
  return <Workspace key={`${session.token}:${session.businessId}`} {...session} changeSession={changeSession} />;
}

function Workspace({ token, businessId, notice, changeSession }: Session & { changeSession: (next: Session) => void }) {
  const [user, setUser] = useState<User | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [active, setActive] = useState("overview");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [transactionTotal, setTransactionTotal] = useState(0);
  const [transactionPage, setTransactionPage] = useState(1);
  const [transactionPages, setTransactionPages] = useState(1);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");
  const [sort, setSort] = useState("date");
  const [direction, setDirection] = useState("desc");
  const [recurringItems, setRecurringItems] = useState<Recurring[]>([]);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [expenseForecasts, setExpenseForecasts] = useState<{ category: string; forecast_total: number; model: string }[]>([]);
  const [cashflow, setCashflow] = useState<Cashflow | null>(null);
  const [riskSnapshot, setRiskSnapshot] = useState<RiskSnapshot | null>(null);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [insights, setInsights] = useState<Insight[]>([]);
  const [notifications, setNotifications] = useState<{ id: number; title: string; message: string; severity: string; is_read: boolean; created_at: string }[]>([]);
  const [revenueSeries, setRevenueSeries] = useState<{ month: string; revenue: number }[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState(6);
  const [presetFilter, setPresetFilter] = useState("all");
  const [horizon, setHorizon] = useState(90);
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [theme, setTheme] = useState("dark");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [scenarioInput, setScenarioInput] = useState<ScenarioInput>({ revenue_change_pct: 10, expense_change_pct: 0, one_time_cost: 0, new_monthly_revenue: 0, marketing_reduction_pct: 0, salary_increase_pct: 0, inventory_increase_pct: 0, new_hire_monthly_cost: 0, campaign_monthly_cost: 0, additional_loan_payment: 0, loan_proceeds: 0, capital_investment: 0, horizon_months: 6 });
  const [scenarioResult, setScenarioResult] = useState<Scenario | null>(null);
  const [settingsForm, setSettingsForm] = useState({ name: "", currency: "INR", minimum_reserve: "", opening_cash: "" });
  const [showLanding, setShowLanding] = useState(false);
  useEffect(() => {
    if (!mobileMenu) return;
    const dismiss = (event: KeyboardEvent) => { if (event.key === "Escape") setMobileMenu(false); };
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [mobileMenu]);
  const [syncStatus, setSyncStatus] = useState<number | null>(null);

  const business = businesses.find((item) => item.id === businessId) ?? businesses[0];
  const code = business?.currency ?? "INR";
  const unread = notifications.filter((item) => !item.is_read).length;

  const request = useCallback(async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (businessId) headers.set("X-Business-Id", String(businessId));
    if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
    const timeout = AbortSignal.timeout(path.startsWith("/api/forecasts") || path.startsWith("/api/reports") ? 120_000 : 60_000);
    const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    const response = await fetch(`${API}${path}`, { ...init, signal, headers, cache: "no-store" });
    if (response.status === 401 && token) changeSession(signedOut);
    return response;
  }, [token, businessId, changeSession]);
  const api = useCallback(async (path: string, init?: RequestInit) => readResponse(await request(path, init)), [request]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const savedTheme = localStorage.getItem("finsight-theme") ?? "dark";
      setTheme(savedTheme);
      document.documentElement.classList.toggle("dark", savedTheme === "dark");
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (!token) return;
    setLoading(true); setError("");
    try {
      const [me, workspaces] = await Promise.all([api("/api/auth/me"), api("/api/businesses")]);
      const records = workspaces as Business[];
      setUser(me as User); setBusinesses(records);
      const selected = records.find((item) => item.id === businessId) ?? records[0];
      if (selected && selected.id !== businessId) changeSession({ token, businessId: selected.id });
      if (!selected) { setError("Your account does not have a business workspace yet."); return; }
    } catch (e) {
      setError(messageFrom(e));
    }
    finally { setLoading(false); }
  }, [api, businessId, token, changeSession]);

  useEffect(() => { const timer = window.setTimeout(() => { void loadWorkspace(); }, 0); return () => window.clearTimeout(timer); }, [loadWorkspace]);

  const loadAccounts = useCallback(async () => {
    if (!token || !businessId) return;
    try {
      const accts = await api("/api/accounts") as Account[];
      setAccounts(accts);
    } catch (e) { setError(messageFrom(e)); }
  }, [api, businessId, token]);

  const loadSyncStatus = useCallback(async () => {
    if (!token || !businessId) return;
    try {
      const st = await api("/api/sync/status") as { latest_seq: number };
      setSyncStatus(Number.isInteger(st.latest_seq) ? st.latest_seq : null);
    } catch {
      setSyncStatus(null);
    }
  }, [api, businessId, token]);

  const overviewRequest = useRef<AbortController | null>(null);
  const loadOverview = useCallback(async () => {
    if (!token || !businessId) return;
    overviewRequest.current?.abort();
    const controller = new AbortController();
    overviewRequest.current = controller;
    setLoading(true); setError("");
    try {
      let url = `/api/analytics/overview?months=${period}`;
      if (presetFilter && presetFilter !== "all") {
        url += `&preset=${presetFilter}`;
      }
      const result = await api(url, { signal: controller.signal }) as Overview;
      if (controller.signal.aborted) return;
      setOverview(result);
      setInsights(result.insights ?? []);
      setSettingsForm({ name: result.business.name, currency: result.business.currency, minimum_reserve: result.business.minimum_reserve, opening_cash: result.business.opening_cash });
      void loadSyncStatus();
      void loadAccounts();
    } catch (e) { if (!controller.signal.aborted) setError(messageFrom(e)); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }, [api, businessId, period, presetFilter, token, loadSyncStatus, loadAccounts]);

  useEffect(() => { const timer = window.setTimeout(() => { void loadOverview(); }, 0); return () => { window.clearTimeout(timer); overviewRequest.current?.abort(); }; }, [loadOverview]);

  const filters = new URLSearchParams({ sort, direction });
  if (search.trim()) filters.set("search", search.trim());
  if (kindFilter) filters.set("kind", kindFilter);
  if (categoryFilter) filters.set("category", categoryFilter);
  if (dateStart) filters.set("start", dateStart);
  if (dateEnd) filters.set("end", dateEnd);
  const filterQuery = filters.toString();

  const loadTransactions = useCallback(async (signal?: AbortSignal) => {
    if (!token || !businessId) return;
    const params = new URLSearchParams(filterQuery);
    params.set("page", String(transactionPage));
    params.set("limit", "100");
    try {
      const result = await api(`/api/transactions?${params}`, { signal }) as { items: Transaction[]; total: number; pages: number };
      if (!signal?.aborted) { setTransactions(result.items); setTransactionTotal(result.total); setTransactionPages(result.pages); }
    } catch (e) { if (!signal?.aborted) setError(messageFrom(e)); }
  }, [api, businessId, filterQuery, token, transactionPage]);

  useEffect(() => {
    if (active !== "transactions") return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => { void loadTransactions(controller.signal); }, search.trim() ? 180 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [active, loadTransactions, search]);

  const loadCashflow = useCallback(async () => {
    try { setCashflow(await api(`/api/analytics/cash-flow?horizon=${horizon}`) as Cashflow); }
    catch (e) { setCashflow(null); setError(messageFrom(e)); }
  }, [api, horizon]);

  const loadNotifications = useCallback(async () => {
    if (!token || !businessId) return;
    try { setNotifications(await api("/api/notifications") as typeof notifications); } catch (e) { setError(messageFrom(e)); }
  }, [api, businessId, token]);

  useEffect(() => {
    if (!token || !businessId) return;
    const load = async () => {
      try {
        if (active === "notifications") await loadNotifications();
        if (active === "recurring") setRecurringItems(await api("/api/recurring") as Recurring[]);
        if (active === "insights") setInsights(await api("/api/insights") as Insight[]);
        if (active === "revenue") {
          const [series, prediction] = await Promise.all([api("/api/analytics/revenue?months=12"), api(`/api/forecasts/revenue?horizon=${horizon}`)]);
          setRevenueSeries((series as { series: { month: string; revenue: number }[] }).series); setForecast(prediction as Forecast);
        }
        if (active === "expenses") {
          const forecastResult = await api(`/api/forecasts/expenses/categories?horizon=${horizon}`) as { categories: { category: string; forecast_total: number; model: string }[] };
          setExpenseForecasts(forecastResult.categories);
        }
        if (active === "cashflow") await loadCashflow();
        if (active === "risk") setRiskSnapshot(await api("/api/risk") as RiskSnapshot);
        if (active === "simulator") {
          const result = await api("/api/scenarios/compare") as { scenarios: Scenario[] }; setScenarios(result.scenarios);
        }
        if (active === "accounts") {
          await loadAccounts();
        }
      } catch (e) { setError(messageFrom(e)); }
    };
    void load();
  }, [active, api, businessId, horizon, loadNotifications, token, loadAccounts, loadCashflow]);

  const handleLogin = async (email: string, password: string) => {
    setLoading(true); setError("");
    try {
      const result = await readResponse(await fetch(`${API}/api/auth/login`, { method: "POST", signal: AbortSignal.timeout(20_000), headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) })) as { access_token: string; user: User; businesses: Business[] };
      changeSession({ token: result.access_token, businessId: result.businesses[0]?.id ?? null });
    } catch (e) { setError(messageFrom(e)); }
    finally { setLoading(false); }
  };

  const handleRegister = async (name: string, email: string, password: string, businessName: string, currencyCode: string) => {
    setLoading(true); setError("");
    try {
      const response = await readResponse(await fetch(`${API}/api/auth/register`, { method: "POST", signal: AbortSignal.timeout(20_000), headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, email, password, business_name: businessName, currency: currencyCode }) })) as { access_token: string; user: User; business: Business };
      changeSession({ token: response.access_token, businessId: response.business.id });
    } catch (e) { setError(messageFrom(e)); }
    finally { setLoading(false); }
  };

  const logout = async () => {
    try {
      await api("/api/auth/logout", { method: "POST", signal: AbortSignal.timeout(3500) });
      changeSession(signedOut);
    } catch {
      changeSession({ ...signedOut, notice: "Signed out on this device. The server could not confirm revocation of the expiring session." });
    }
  };
  const selectBusiness = (id: number) => changeSession({ token, businessId: id });
  const toggleTheme = () => { const value = theme === "light" ? "dark" : "light"; setTheme(value); localStorage.setItem("finsight-theme", value); document.documentElement.classList.toggle("dark", value === "dark"); };
  const refreshAll = async () => { await loadOverview(); await loadTransactions(); };
  const exportTransactions = async () => {
    const response = await request(`/api/transactions/export.csv?${filterQuery}`);
    if (!response.ok) await readResponse(response);
    return response.blob();
  };
  const startAdd = () => { setEditing(null); setModalOpen(true); };
  const startEdit = (row: Transaction) => { setEditing(row.id); setModalOpen(true); };
  const deleteTransaction = async (id: number) => {
    if (!window.confirm("Delete this transaction? Its amount will be removed from your financial totals.")) return;
    try { await api(`/api/transactions/${id}`, { method: "DELETE" }); await refreshAll(); }
    catch (e) { setError(messageFrom(e)); }
  };

  const activeTitle = navSections.flatMap((section) => section.items).find((item) => item.id === active)?.label ?? "Overview";

  if (showLanding) {
    return (
      <LandingPage
        onLaunchApp={() => setShowLanding(false)}
        onExploreDemo={demoEnabled && !token ? () => {
          setShowLanding(false);
          void handleLogin("demo@finsight.ai", "Demo1234!");
        } : undefined}
        onOpenLogin={() => setShowLanding(false)}
      />
    );
  }

  if (!token) {
    return (
      <LoginScreen
        onLogin={handleLogin}
        onRegister={handleRegister}
        onShowLanding={() => setShowLanding(true)}
        loading={loading}
        error={error || notice || ""}
      />
    );
  }

  return <div className={`min-h-screen bg-[var(--background)] text-[var(--foreground)] ${theme === "dark" ? "dark" : ""}`}>
    {mobileMenu && <button aria-label="Close navigation" onClick={() => setMobileMenu(false)} className="fixed inset-0 z-30 bg-black/30 lg:hidden" />}
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-[258px] flex-col border-r border-[var(--line)] bg-[var(--surface)] transition-transform lg:visible lg:translate-x-0 ${mobileMenu ? "visible translate-x-0" : "invisible -translate-x-full"}`}>
      <div className="flex h-[76px] items-center gap-3 border-b border-[var(--line)] px-6">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e8f4ed] text-[#147354]"><Activity size={19} strokeWidth={2.5} /></div>
        <div><div className="text-[15px] font-bold tracking-[-.04em]">FinSight<span className="text-[#187a57]"> AI</span></div><div className="text-[10px] font-medium uppercase tracking-[.16em] text-[var(--muted)]">Financial intelligence</div></div>
        <button className="ml-auto text-[var(--muted)] lg:hidden" onClick={() => setMobileMenu(false)} aria-label="Close menu"><X size={18} /></button>
      </div>
      <div className="border-b border-[var(--line)] p-4">
        <label className="mb-2 block px-2 text-[10px] font-semibold tracking-[.14em] text-[var(--muted)]">WORKSPACE</label>
        <div className="relative">
          <BriefcaseBusiness size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
          <select aria-label="Active workspace" value={business?.id ?? ""} onChange={(e) => selectBusiness(Number(e.target.value))} className="w-full appearance-none rounded-lg border border-[var(--line)] bg-[var(--background)] py-2.5 pl-9 pr-8 text-xs font-semibold outline-none focus:border-[#66a787]">
            {businesses.map((item) => <option key={item.id} value={item.id}>{item.name}{item.is_demo ? " · Demo" : ""}</option>)}
          </select><ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
        </div>
      </div>
      <nav className="thin-scrollbar flex-1 overflow-y-auto px-3 py-5">
        {navSections.map((section) => <div key={section.title} className="mb-7">
          <div className="mb-2 px-3 text-[10px] font-bold tracking-[.14em] text-[#9aa79f]">{section.title}</div>
          <div className="grid gap-1">{section.items.map((item) => { const Icon = item.icon; const selected = item.id === active; return <button key={item.id} aria-current={selected ? "page" : undefined} onClick={() => { setActive(item.id); setMobileMenu(false); setError(""); }} className={`flex h-10 items-center gap-3 rounded-lg px-3 text-left text-[13px] font-medium transition ${selected ? "bg-[#edf6f0] text-[#146747] dark:bg-[#233b2e] dark:text-[#a5d3b5]" : "text-[var(--muted)] hover:bg-[var(--background)] hover:text-[var(--foreground)]"}`}><Icon size={17} strokeWidth={selected ? 2.2 : 1.8} />{item.label}{item.id === "notifications" && unread > 0 && <span className="ml-auto rounded-full bg-[#e95145] px-1.5 py-0.5 text-[10px] font-bold text-white">{unread}</span>}</button>; })}</div>
        </div>)}

        <div className="mb-3 px-3">
          <button
            onClick={() => setShowLanding(true)}
            className="flex h-9 w-full items-center gap-2 rounded-lg border border-dashed border-[#a3c9b4] bg-[#f4faf6] px-3 text-left text-xs font-semibold text-[#167654] transition hover:bg-[#eaf4ee] dark:bg-[#1f362a] dark:text-[#88d2a8]"
          >
            <Globe size={14} /> Product Showcase
          </button>
        </div>
      </nav>
      {business?.is_demo && <div className="mx-4 mb-3 rounded-xl border border-[#dbece1] bg-[#f3faf5] p-3 dark:bg-[#1e3227]"><div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#347456]"><Sparkles size={13} /> Sample workspace</div><p className="mt-1.5 text-[10px] leading-4 text-[#6d8175]">Synthetic demo activity. Your own records stay separate in your workspace.</p></div>}
      <div className="border-t border-[var(--line)] p-4">
        <div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e9edf9] text-xs font-bold text-[#5265a4]">{(user?.name ?? "U").split(" ").map((v) => v[0]).join("").slice(0, 2).toUpperCase()}</div><div className="min-w-0 flex-1"><div className="truncate text-xs font-semibold">{user?.name}</div><div className="truncate text-[10px] text-[var(--muted)]">{user?.email}</div></div><button onClick={logout} title="Sign out" className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--background)]"><LogOut size={15} /></button></div>
      </div>
    </aside>

    <div className="min-h-screen lg:pl-[258px]">
      <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-[var(--line)] bg-[var(--surface)]/95 px-4 backdrop-blur sm:px-7 lg:px-9">
        <div className="flex items-center gap-3"><button onClick={() => setMobileMenu(true)} className="rounded-md p-1.5 text-[var(--muted)] lg:hidden" aria-label="Open navigation" aria-expanded={mobileMenu}><Menu size={19} /></button><div><div className="text-[15px] font-semibold tracking-[-.02em]">{activeTitle}</div><div className="mt-0.5 text-[11px] text-[var(--muted)]">{business?.name ?? "Your workspace"} <span className="px-1">·</span>{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</div></div></div>
        <div className="flex items-center gap-2 sm:gap-3">
          <span title={syncStatus === null ? "No confirmed sync status" : `Last reported workspace revision: ${syncStatus}`}
            className="hidden rounded-full border border-[var(--line)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted)] xl:inline">
            {syncStatus === null ? "Sync status unavailable" : `Workspace revision ${syncStatus}`}
          </span>

          <button onClick={toggleTheme} title="Toggle theme" className="rounded-lg border border-[var(--line)] p-2 text-[var(--muted)] hover:bg-[var(--background)]">{theme === "light" ? <Moon size={16} /> : <Sun size={16} />}</button>
          <button onClick={() => setActive("notifications")} aria-label="Notifications" className="relative rounded-lg border border-[var(--line)] p-2 text-[var(--muted)] hover:bg-[var(--background)]"><Bell size={16} />{unread > 0 && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-[var(--surface)] bg-[#e95145]" />}</button>
          <Button onClick={startAdd} className="hidden sm:inline-flex"><Plus size={15} />Add transaction</Button>
        </div>
      </header>

      <main className="mx-auto max-w-[1510px] px-4 py-6 sm:px-7 sm:py-8 lg:px-9">
          {active === "overview" && (
            <div className="mb-4 flex flex-wrap items-center justify-end gap-2">
              <select
                value={presetFilter}
                onChange={(e) => setPresetFilter(e.target.value)}
                aria-label="Preset date filter"
                className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2 text-xs font-medium"
              >
                <option value="all">Reporting period</option>
                <option value="today">Today</option>
                <option value="last_7_days">Last 7 days</option>
                <option value="last_30_days">Last 30 days</option>
                <option value="this_month">This month</option>
                <option value="last_month">Last month</option>
                <option value="this_quarter">This quarter</option>
                <option value="this_year">This year</option>
              </select>
              <select
                value={period}
                onChange={(e) => setPeriod(Number(e.target.value))}
                aria-label="Reporting period"
                className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-2 text-xs font-medium"
              >
                <option value={3}>3 mo</option>
                <option value={6}>6 mo</option>
                <option value={12}>12 mo</option>
                <option value={24}>24 mo</option>
              </select>
            </div>
          )}
        {error && <div role="alert" className="mb-5 flex items-start gap-2 rounded-lg border border-[#f3ccc7] bg-[#fff3f1] px-4 py-3 text-[13px] text-[#a44237]"><ShieldAlert size={16} className="mt-0.5 shrink-0" />{error}<button className="ml-auto" onClick={() => setError("")} aria-label="Dismiss error"><X size={15} /></button></div>}
        {loading && !overview && <div className="mb-5 flex items-center gap-2 text-xs text-[var(--muted)]"><span className="h-2 w-2 animate-pulse rounded-full bg-[#147354]" />Loading your financial workspace…</div>}
        {active === "overview" && <OverviewPage overview={overview} loading={loading} transactions={overview?.recent_transactions.slice(0, 5) ?? []} code={code} onNavigate={setActive} onAdd={startAdd} cashflow={cashflow} onRequestCashflow={loadCashflow} />}
        {active === "transactions" && <TransactionsPage onExport={exportTransactions} rows={transactions} total={transactionTotal} page={transactionPage} pages={transactionPages} setPage={setTransactionPage} search={search} setSearch={(v) => { setSearch(v); setTransactionPage(1); }} kindFilter={kindFilter} setKindFilter={(v) => { setKindFilter(v); setTransactionPage(1); }} categoryFilter={categoryFilter} setCategoryFilter={(v) => { setCategoryFilter(v); setTransactionPage(1); }} dateStart={dateStart} setDateStart={(v) => { setDateStart(v); setTransactionPage(1); }} dateEnd={dateEnd} setDateEnd={(v) => { setDateEnd(v); setTransactionPage(1); }} sort={sort} setSort={(v) => { setSort(v); setTransactionPage(1); }} direction={direction} setDirection={(v) => { setDirection(v); setTransactionPage(1); }} onAdd={startAdd} onEdit={startEdit} onDelete={deleteTransaction} onUpload={async (file) => { setImportPreview(null); const form = new FormData(); form.append("file", file); form.append("allow_unmapped", "true"); try { setImportPreview(await api("/api/transactions/import/preview", { method: "POST", body: form }) as ImportPreview); } catch (e) { setError(messageFrom(e)); } }} onRemap={async (file, mapping) => { const form = new FormData(); form.append("file", file); form.append("mapping", JSON.stringify(mapping)); try { setImportPreview(await api("/api/transactions/import/preview", { method: "POST", body: form }) as ImportPreview); } catch (e) { setError(messageFrom(e)); } }} importPreview={importPreview} setImportPreview={setImportPreview} confirmImport={async () => { if (!importPreview) return null; try { const result = await api("/api/transactions/import/confirm", { method: "POST", body: JSON.stringify({ rows: importPreview.rows }) }) as ImportResult; setImportPreview(null); await Promise.all([loadTransactions(), loadOverview()]); return result; } catch (e) { setError(messageFrom(e)); return null; } }} code={code} api={api} onRefresh={refreshAll} />}
        {active === "revenue" && <RevenuePage series={revenueSeries} forecast={forecast} horizon={horizon} setHorizon={setHorizon} code={code} />}
        {active === "expenses" && <ExpensesPage overview={overview} forecasts={expenseForecasts} horizon={horizon} setHorizon={setHorizon} code={code} />}
        {active === "cashflow" && <CashflowPage cashflow={cashflow} horizon={horizon} setHorizon={setHorizon} code={code} />}
        {active === "forecast" && <ForecastPage key={horizon} forecast={forecast?.predictions.length === horizon ? forecast : null} setForecast={setForecast} horizon={horizon} setHorizon={setHorizon} code={code} api={api} />}
        {active === "risk" && <RiskPage risk={riskSnapshot} />}
        {active === "simulator" && <SimulatorPage input={scenarioInput} setInput={setScenarioInput} scenarios={scenarios} result={scenarioResult} setResult={setScenarioResult} code={code} api={api} onRefresh={async () => { const result = await api("/api/scenarios/compare") as { scenarios: Scenario[] }; setScenarios(result.scenarios); }} />}
        {active === "insights" && <div className="mb-5"><WorkspaceQuestion api={api} /></div>}
        {active === "insights" && <InsightsPage insights={insights} onGenerate={async () => { try { const result = await api("/api/insights/generate", { method: "POST" }) as { insights: Insight[] }; setInsights(result.insights); await loadNotifications(); } catch (e) { setError(messageFrom(e)); } }} />}
        {active === "accounts" && <AccountsInvoicesPage code={code} api={api} accounts={accounts} onRefresh={() => { void loadOverview(); void loadAccounts(); }} />}
        {active === "recurring" && <RecurringPage items={recurringItems} setItems={setRecurringItems} code={code} api={api} />}
        {active === "reports" && <ReportsPage code={code} api={api} request={request} />}
        {active === "notifications" && <NotificationsPage items={notifications} onRefresh={loadNotifications} onRead={async (id) => { try { await api(`/api/notifications/${id}/read`, { method: "PATCH" }); await loadNotifications(); } catch (e) { setError(messageFrom(e)); } }} />}
        {active === "settings" && user && <div className="mb-5"><ProfileForm name={user.name} email={user.email} api={api}
          onSaved={name => setUser({ ...user, name })} /></div>}
        {active === "settings" && <SettingsPage form={settingsForm} setForm={setSettingsForm} code={code} api={api} onSaved={async () => { await loadWorkspace(); await loadOverview(); }} />}
      </main>
      <footer className="mx-auto flex max-w-[1510px] items-center justify-between px-4 pb-6 text-[10px] text-[var(--muted)] sm:px-7 lg:px-9"><span>FinSight AI · Financial intelligence for growing businesses</span><span>Forecasts are estimates based on available transaction history</span></footer>
    </div>

    <TransactionModal open={modalOpen} onClose={() => setModalOpen(false)} editingId={editing} rows={transactions} accounts={accounts} api={api} onSaved={async () => { setModalOpen(false); await refreshAll(); }} onError={setError} />
    <div className="fixed bottom-5 right-5 z-10 sm:hidden"><Button onClick={startAdd} className="h-12 w-12 rounded-full p-0 shadow-lg" aria-label="Add transaction"><Plus size={21} /></Button></div>
  </div>;
}

function LoginScreen({ onLogin, onRegister, onShowLanding, loading, error }: { onLogin: (email: string, password: string) => void; onRegister: (name: string, email: string, password: string, businessName: string, currency: string) => void; onShowLanding: () => void; loading: boolean; error: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [currencyCode, setCurrencyCode] = useState("INR");
  return <div className="grid min-h-screen bg-[var(--background)] text-[var(--foreground)] lg:grid-cols-[1.05fr_.95fr]">
    <div className="relative hidden overflow-hidden bg-[#102b22] p-12 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
      <div className="absolute -right-28 -top-32 h-[470px] w-[470px] rounded-full border border-white/10" /><div className="absolute -right-6 -top-10 h-[340px] w-[340px] rounded-full border border-white/10" />
      <div className="relative flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#d9f2e3] text-[#147354]"><Activity size={20} /></div>
          <span className="text-lg font-bold tracking-tight">FinSight <span className="text-[#78c69f]">AI</span></span>
        </div>
        <button
          onClick={onShowLanding}
          className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
        >
          View Product Showcase
        </button>
      </div>
      <div className="relative max-w-xl"><div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-[#b4d8c3]"><Sparkles size={13} />Cash-flow planning</div><h1 className="text-5xl font-semibold leading-[1.12] tracking-[-.055em] xl:text-[58px]">See your cash flow.<br /><span className="text-[#8fd1a8]">Shape what comes next.</span></h1><p className="mt-6 max-w-md text-[15px] leading-7 text-[#b5c9bd]">Bring your financial activity together, spot risks early, and make the next business decision with confidence.</p>
        <div className="mt-12 grid max-w-lg grid-cols-3 gap-3">{[{ label: "Cash runway", value: "Know your horizon" }, { label: "Forecasts", value: "Plan with context" }, { label: "Scenarios", value: "Explore options" }].map((item) => <div key={item.label} className="rounded-xl border border-white/10 bg-white/5 p-3.5"><div className="text-[10px] uppercase tracking-wider text-[#99b9a7]">{item.label}</div><div className="mt-1.5 text-xs font-semibold">{item.value}</div></div>)}</div>
      </div><div className="relative text-[11px] text-[#7e9b89]">FinSight AI</div>
    </div>
    <div className="flex min-h-screen items-center justify-center p-5 sm:p-10">
      <div className="w-full max-w-[400px]">
        <div className="mb-6 flex items-center justify-between lg:hidden">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e4f3e9] text-[#147354]"><Activity size={19} /></div>
            <span className="font-bold">FinSight <span className="text-[#147354]">AI</span></span>
          </div>
          <button onClick={onShowLanding} className="text-xs font-semibold text-[#147354] hover:underline">
            Product Showcase
          </button>
        </div>
        <div className="mb-8"><div className="mb-3 inline-flex rounded-full bg-[#eaf5ee] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[.1em] text-[#367456]">Business workspace</div><h2 className="text-[28px] font-semibold tracking-[-.04em] text-[var(--foreground)]">{creating ? "Create your workspace" : "Welcome back"}</h2><p className="mt-2 text-sm leading-6 text-[var(--muted)]">{creating ? "Set up your account to start tracking business cash flow." : "Sign in to review your business performance and plan ahead."}</p></div>
        {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">{error}</div>}
        <form onSubmit={(event) => { event.preventDefault(); if (creating) onRegister(name, email, password, businessName, currencyCode); else onLogin(email, password); }} className="grid gap-4">
          {creating && <><Field label="Your name"><input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} required minLength={2} autoComplete="name" /></Field><Field label="Business name"><input value={businessName} onChange={(e) => setBusinessName(e.target.value)} className={inputClass} required minLength={2} /></Field></>}
          <Field label="Email address"><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} required /></Field>
          <Field label="Password"><input type="password" autoComplete={creating ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} required minLength={8} /></Field>
          {creating && <Field label="Business currency"><select className={inputClass} value={currencyCode} onChange={(e) => setCurrencyCode(e.target.value)}>{["INR", "USD", "EUR", "GBP", "CAD", "AUD", "SGD", "AED"].map((v) => <option key={v}>{v}</option>)}</select></Field>}
          <Button type="submit" disabled={loading} className="mt-2 h-11 w-full">{loading ? "Please wait…" : creating ? "Create account and workspace" : "Sign in"}</Button>
        </form>
        {!creating && demoEnabled && <><div className="my-6 flex items-center gap-3 text-[10px] text-[#a2ada6]"><span className="h-px flex-1 bg-[#e7ece9]" />OR<span className="h-px flex-1 bg-[#e7ece9]" /></div><button onClick={() => { setEmail("demo@finsight.ai"); setPassword("Demo1234!"); onLogin("demo@finsight.ai", "Demo1234!"); }} disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#dce7df] bg-[var(--surface)] px-4 py-3 text-[13px] font-semibold text-[var(--green)] transition hover:bg-[var(--green-soft)] disabled:opacity-50"><Sparkles size={15} />Explore the demo workspace</button></>}
        <p className="mt-6 text-center text-sm leading-5 text-[var(--muted)]">{creating ? "Already have a workspace?" : "New to FinSight?"} <button className="font-semibold text-[var(--green)] hover:underline" onClick={() => { setCreating(!creating); setPassword(""); }}>{creating ? "Sign in" : "Create an account"}</button></p>
      </div>
    </div>
  </div>;
}

function OverviewPage({ overview, loading, transactions, code, onNavigate, onAdd, cashflow, onRequestCashflow }: { overview: Overview | null; loading: boolean; transactions: Transaction[]; code: string; onNavigate: (id: string) => void; onAdd: () => void; cashflow: Cashflow | null; onRequestCashflow: () => void }) {
  if (!overview && loading) return <LoadingCards />;
  if (!overview) return <EmptyState title="Your dashboard is getting ready" subtitle="Add a transaction or refresh to load your business summary." />;
  const k = overview.kpis;
  const cards = [
    { label: "Total revenue", value: k.revenue, note: k.previous_period_revenue ? `${Number(k.period_revenue_growth_pct).toFixed(1)}% vs prior period` : "No prior revenue to compare", positive: Number(k.period_revenue_growth_pct) >= 0, icon: ArrowUpRight },
    { label: "Total expenses", value: k.expenses, note: k.previous_period_expenses ? `${Number(k.period_expense_growth_pct).toFixed(1)}% vs prior period` : "No prior spending to compare", positive: Number(k.period_expense_growth_pct) <= 0, icon: ArrowDownRight },
    { label: "Net cash flow", value: k.net_cash_flow, note: Number(k.net_cash_flow ?? 0) >= 0 ? "Positive cash margin" : "Outflows exceeded inflows", positive: Number(k.net_cash_flow ?? 0) >= 0, icon: Activity },
    { label: "Current cash", value: k.current_cash, note: `Reserve ${currency(Number(overview.business.minimum_reserve), code, true)}`, positive: true, icon: Wallet },
    { label: "Net cash margin", value: k.cash_margin_pct == null ? "—" : `${Number(k.cash_margin_pct).toFixed(1)}%`, note: k.cash_margin_pct == null ? "No revenue in period" : "Net cash flow ÷ revenue", positive: Number(k.cash_margin_pct ?? 0) >= 0, icon: Gauge, raw: true },
    { label: "Cash runway", value: k.cash_runway_days == null ? "No trailing burn" : `${Math.round(Number(k.cash_runway_days))} days`, note: "At recent burn rate", positive: k.cash_runway_days == null || Number(k.cash_runway_days) > 60, icon: Clock3, raw: true },
  ];

  return <div className="grid gap-5">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="text-xs text-[var(--muted)]">{overview.period.start ? `${fmtDate(overview.period.start)} — ${fmtDate(overview.period.end)}` : "Current reporting period"}</div>
        <h1 className="mt-1 break-words text-[22px] font-semibold tracking-[-.04em]">{overview.business.name}</h1>
        <p className="mt-1 text-xs text-[var(--muted)]">Cash position, operating activity, and upcoming obligations.</p>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => onNavigate("reports")}><Download size={14} />Export report</Button>
        <Button onClick={onAdd}><Plus size={15} />Add transaction</Button>
      </div>
    </div>

    {/* 6 Core KPIs */}
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">{cards.map((item) => <KpiCard key={item.label} {...item} code={code} />)}</div>

    {/* Complete 10 Interactive Financial Charts Suite */}
    <div className="mt-2">
      <DashboardCharts
        code={code}
        monthlyData={overview.monthly}
        expenseCategories={overview.expense_categories}
        revenueCategories={overview.revenue_categories ?? []}
        cashflowData={cashflow?.days ?? []}
        onRequestCashflow={onRequestCashflow}
        minimumReserve={Number(overview.business.minimum_reserve)}
        receivables={Number(k.accounts_receivable ?? k.outstanding_receivables ?? 0)}
        payables={Number(k.accounts_payable ?? k.outstanding_payables ?? 0)}
        runwayDays={k.cash_runway_days}
        averageMonthlyBurn={Number(k.average_monthly_burn ?? 0)}
      />
    </div>

    {/* Insights and Upcoming Obligations */}
    <div className="grid gap-5 xl:grid-cols-[1.25fr_1fr]">
      <div className="card soft-shadow p-5 sm:p-6"><CardTitle title="Financial insights" subtitle="Signals from your recorded financial activity" action={<button onClick={() => onNavigate("insights")} className="text-xs font-semibold text-[#147354] hover:underline">All insights</button>} />
        <div className="grid gap-3">{overview.insights.slice(0, 3).map((item, i) => <InsightRow item={item} key={`${item.title}-${i}`} />)}</div>
      </div>
      <div className="card soft-shadow p-5 sm:p-6"><CardTitle title="Upcoming obligations" subtitle="Scheduled and pending items" action={<button onClick={() => onNavigate("transactions")} className="text-xs font-semibold text-[#147354] hover:underline">View all</button>} />
        {overview.upcoming_obligations.length ? <div className="grid gap-1">{overview.upcoming_obligations.slice(0, 4).map((item) => <div key={item.id} className="flex items-center gap-3 border-b border-[var(--line)] py-2.5 last:border-0"><div className={`flex h-8 w-8 items-center justify-center rounded-lg ${item.kind === "income" ? "bg-[#eaf5ee] text-[#167653]" : "bg-[#f0f3f9] text-[#5872a4]"}`}>{item.kind === "income" ? <ArrowDownRight size={15} /> : <CalendarDays size={15} />}</div><div className="min-w-0 flex-1"><div className="truncate text-xs font-semibold">{item.description || item.category}</div><div className="mt-0.5 text-[10px] text-[var(--muted)]">{item.category} · due {fmtDate(item.date)}</div></div><div className={`text-xs font-semibold ${item.kind === "income" ? "text-[#167653]" : "text-[var(--foreground)]"}`}>{item.kind === "income" ? "+" : "−"}{currency(item.amount, code, true)}</div></div>)}</div> : <EmptyState title="Nothing scheduled" subtitle="Add upcoming payments and expected receipts to include them in cash projections." compact />}
      </div>
    </div>

    {/* Recent Transactions Table */}
    <div className="card soft-shadow overflow-hidden"><div className="flex items-center justify-between px-5 pt-5 sm:px-6"><CardTitle title="Recent transactions" subtitle="Latest completed activity" /><button onClick={() => onNavigate("transactions")} className="mb-5 text-xs font-semibold text-[#147354] hover:underline">View transactions</button></div><TransactionTable rows={transactions} code={code} compact /></div>
  </div>;
}

function KpiCard({ label, value, note, positive, icon: Icon, raw, code = "INR" }: { label: string; value: number | string | null | undefined; note: string; positive: boolean; icon: LucideIcon; raw?: boolean; code?: string }) {
  return <div className="card soft-shadow p-4"><div className="flex items-center justify-between"><span className="text-[11px] font-medium text-[var(--muted)]">{label}</span><span className={`flex h-7 w-7 items-center justify-center rounded-lg ${positive ? "bg-[#ebf5ef] text-[#187653]" : "bg-[#fff0ee] text-[#c2483e]"}`}><Icon size={14} /></span></div><div className="mt-3 text-[20px] font-semibold tracking-[-.035em]">{raw ? value ?? "—" : currency(Number(value ?? 0), code, true)}</div><div className={`mt-1.5 text-[10px] ${positive ? "text-[#428368]" : "text-[#bc554b]"}`}>{note}</div></div>;
}

function TransactionsPage({ onExport, rows, total, page, pages, setPage, search, setSearch, kindFilter, setKindFilter, categoryFilter, setCategoryFilter, dateStart, setDateStart, dateEnd, setDateEnd, sort, setSort, direction, setDirection, onAdd, onEdit, onDelete, onUpload, onRemap, importPreview, setImportPreview, confirmImport, code, api, onRefresh }: { onExport: () => Promise<Blob>; rows: Transaction[]; total: number; page: number; pages: number; setPage: (v: number) => void; search: string; setSearch: (v: string) => void; kindFilter: string; setKindFilter: (v: string) => void; categoryFilter: string; setCategoryFilter: (v: string) => void; dateStart: string; setDateStart: (v: string) => void; dateEnd: string; setDateEnd: (v: string) => void; sort: string; setSort: (v: string) => void; direction: string; setDirection: (v: string) => void; onAdd: () => void; onEdit: (t: Transaction) => void; onDelete: (id: number) => void; onUpload: (f: File) => void; onRemap: (f: File, mapping: Partial<Record<ImportField, string | null>>) => void; importPreview: ImportPreview | null; setImportPreview: (v: ImportPreview | null) => void; confirmImport: () => Promise<ImportResult | null>; code: string; api: (path: string, init?: RequestInit) => Promise<unknown>; onRefresh: () => Promise<void> }) {
  const [localSearch, setLocalSearch] = useState(search);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [columnMapping, setColumnMapping] = useState<Partial<Record<ImportField, string | null>>>({});
  const [importSummary, setImportSummary] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkAction, setBulkAction] = useState("");
  const [bulkCategory, setBulkCategory] = useState("Sales Revenue");
  const [bulkWorking, setBulkWorking] = useState(false);

  useEffect(() => { const timer = setTimeout(() => setSearch(localSearch), 250); return () => clearTimeout(timer); }, [localSearch, setSearch]);
  const importFields: { key: ImportField; label: string; required: boolean }[] = [{ key: "date", label: "Transaction date", required: true }, { key: "amount", label: "Amount", required: true }, { key: "kind", label: "Type", required: false }, { key: "category", label: "Category", required: false }, { key: "description", label: "Description", required: false }];
  const effectiveMapping = importPreview ? { ...importPreview.mapping, ...columnMapping } : {};

  const toggleSelectAll = () => {
    if (selectedIds.length === rows.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(rows.map((r) => r.id));
    }
  };

  const toggleSelectRow = (id: number) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((item) => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleBulkExecute = async () => {
    if (!selectedIds.length) return;
    if (bulkAction === "delete" && !window.confirm(`Delete ${selectedIds.length} transactions?`)) return;
    setBulkWorking(true);
    try {
      if (bulkAction === "delete") {
        await api("/api/transactions/bulk", {
          method: "POST",
          body: JSON.stringify({ action: "delete", transaction_ids: selectedIds }),
        });
      } else if (bulkAction === "set_category") {
        await api("/api/transactions/bulk", {
          method: "POST",
          body: JSON.stringify({ action: "update_category", category: bulkCategory, transaction_ids: selectedIds }),
        });
      } else if (bulkAction === "set_completed") {
        await api("/api/transactions/bulk", {
          method: "POST",
          body: JSON.stringify({ action: "update_status", status: "completed", transaction_ids: selectedIds }),
        });
      }
      setSelectedIds([]);
      await onRefresh();
    } catch (e: unknown) {
      alert(messageFrom(e));
    } finally {
      setBulkWorking(false);
    }
  };

  const [exporting, setExporting] = useState(false);
  const exportFilteredCSV = async () => {
    setExporting(true);
    try {
      const blob = await onExport();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `finsight-transactions-${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setImportSummary(messageFrom(cause));
    } finally {
      setExporting(false);
    }
  };

  return <div className="grid gap-5">
    <PageIntro
      title="Transactions"
      subtitle="Review, audit, transfer, and bulk-manage the records behind your financial picture."
      action={
        <div className="flex gap-2">
          <Button variant="secondary" disabled={exporting || !total} onClick={exportFilteredCSV}>
            <Download size={14} /> {exporting ? "Exporting…" : "Export CSV"}
          </Button>
          <Button onClick={onAdd}><Plus size={15} />Add transaction</Button>
        </div>
      }
    />

    <div className="card soft-shadow p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
          <input value={localSearch} onChange={(e) => setLocalSearch(e.target.value)} aria-label="Search transactions" placeholder="Search descriptions…" className={`${inputClass} pl-9`} />
        </div>
        <select aria-label="Transaction type filter" value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} className={`${inputClass} w-auto min-w-[125px]`}>
          <option value="">All types</option>
          <option value="income">Income</option>
          <option value="expense">Expense</option>
          <option value="transfer">Inter-account Transfer</option>
        </select>
        <select aria-label="Category filter" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={`${inputClass} w-auto min-w-[145px]`}>
          <option value="">All categories</option>
          {categories.map((item) => <option key={item}>{item}</option>)}
        </select>
        <Field label="From"><input aria-label="Start date" type="date" value={dateStart} onChange={(e) => setDateStart(e.target.value)} className={`${inputClass} w-auto`} /></Field>
        <Field label="To"><input aria-label="End date" type="date" value={dateEnd} onChange={(e) => setDateEnd(e.target.value)} className={`${inputClass} w-auto`} /></Field>
        <select aria-label="Sort transactions" value={sort} onChange={(e) => setSort(e.target.value)} className={`${inputClass} w-auto min-w-[125px]`}>
          <option value="date">Sort: date</option>
          <option value="amount">Sort: amount</option>
          <option value="category">Sort: category</option>
          <option value="status">Sort: status</option>
        </select>
        <select aria-label="Sort direction" value={direction} onChange={(e) => setDirection(e.target.value)} className={`${inputClass} w-auto min-w-[100px]`}>
          <option value="desc">Descending</option>
          <option value="asc">Ascending</option>
        </select>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--background)]">
          <Upload size={14} />Import CSV / Excel
          <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) { setUploadedFile(file); setColumnMapping({}); setImportSummary(""); onUpload(file); } e.currentTarget.value = ""; }} />
        </label>
        <div className="flex gap-1">
          <a href={`${API}/api/transactions/template.csv`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg px-2 py-2 text-[10px] font-semibold text-[#147354] hover:bg-[#f0f7f2]"><Download size={13} />CSV</a>
          <a href={`${API}/api/transactions/template.xlsx`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg px-2 py-2 text-[10px] font-semibold text-[#147354] hover:bg-[#f0f7f2]"><Download size={13} />Excel</a>
        </div>
      </div>

      {/* Bulk Operations Toolbar */}
      {selectedIds.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-[#bad5c4] bg-[#edf6f0] p-3 text-xs dark:bg-[#1a3326]">
          <span className="font-semibold text-[#147354]">{selectedIds.length} items selected:</span>
          <select aria-label="Bulk action" value={bulkAction} onChange={(e) => setBulkAction(e.target.value)} className={`${inputClass} w-auto py-1 text-xs`}>
            <option value="">Select bulk action</option>
            <option value="delete">Delete selected</option>
            <option value="set_category">Change category to…</option>
            <option value="set_completed">Mark as completed</option>
          </select>
          {bulkAction === "set_category" && (
            <select aria-label="New category" value={bulkCategory} onChange={(e) => setBulkCategory(e.target.value)} className={`${inputClass} w-auto py-1 text-xs`}>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
          <Button disabled={!bulkAction || bulkWorking} onClick={handleBulkExecute} className="py-1 px-3 text-xs">
            {bulkWorking ? "Executing…" : "Apply"}
          </Button>
          <button onClick={() => setSelectedIds([])} className="text-xs text-[var(--muted)] hover:underline ml-auto">
            Deselect all
          </button>
        </div>
      )}

      {importSummary && <p role="status" className="mt-3 rounded-lg bg-[#edf6ef] px-3 py-2 text-xs text-[#34724e]">{importSummary}</p>}
      {importPreview && <div className="mt-4 rounded-xl border border-[#dcece2] bg-[#f5faf6] p-4 dark:bg-[#203328]"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="text-sm font-semibold">Import preview</div><p className="mt-1 text-xs text-[var(--muted)]">{importPreview.mapping_required ? "Choose the date and amount columns, then apply the mapping." : `${importPreview.valid_count} valid rows · ${importPreview.invalid_count} invalid rows. Exact ledger matches are skipped.`}</p></div><div className="flex gap-2"><Button variant="secondary" onClick={() => { setImportPreview(null); setUploadedFile(null); }}>Cancel</Button><Button onClick={async () => { const result = await confirmImport(); if (result) { setImportSummary(`${result.imported} imported · ${result.duplicates} duplicates skipped · ${result.errors.length} row errors.`); setUploadedFile(null); } }} disabled={!importPreview.valid_count}><Check size={14} />Import valid rows</Button></div></div><div className="mt-3 grid gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3 sm:grid-cols-2 xl:grid-cols-5">{importFields.map((field) => <Field key={field.key} label={`${field.label}${field.required ? " *" : ""}`}><select aria-label={`Map ${field.label}`} className={inputClass} value={effectiveMapping[field.key] ?? ""} onChange={(event) => setColumnMapping((previous) => ({ ...previous, [field.key]: event.target.value || null }))}><option value="">{field.required ? "Choose a column" : "Skip this field"}</option>{importPreview.columns.map((column) => <option key={column} value={column}>{column}</option>)}</select></Field>)}<div className="flex items-end"><Button variant="secondary" disabled={!uploadedFile || !effectiveMapping.date || !effectiveMapping.amount} onClick={() => { if (uploadedFile) onRemap(uploadedFile, effectiveMapping); }}>Preview mapped columns</Button></div></div><div className="mt-3 max-h-48 overflow-auto rounded-lg border border-[var(--line)] bg-[var(--surface)]"><table className="w-full min-w-[520px] text-left text-[11px]"><thead className="sticky top-0 bg-[var(--background)] text-[var(--muted)]"><tr>{["Date", "Type", "Category", "Amount", "Description"].map((v) => <th key={v} className="px-3 py-2 font-medium">{v}</th>)}</tr></thead><tbody>{importPreview.rows.slice(0, 25).map((row, i) => <tr key={i} className="border-t border-[var(--line)]"><td className="px-3 py-2">{String(row.date)}</td><td className="px-3 py-2 capitalize">{String(row.kind)}</td><td className="px-3 py-2">{String(row.category)}</td><td className="px-3 py-2">{currency(Number(row.amount), code)}</td><td className="px-3 py-2">{String(row.description)}</td></tr>)}</tbody></table></div>{importPreview.errors.length > 0 && <div className="mt-2 text-[11px] text-[#ba554a]">First issue: row {importPreview.errors[0].line}: {importPreview.errors[0].error}</div>}</div>}
      <div className="mt-4 flex items-center justify-between text-[11px] text-[var(--muted)]"><span>{total.toLocaleString()} transactions</span><span>Showing up to 100 rows · use filters to narrow the list</span></div>
    </div>
    <div className="card soft-shadow overflow-hidden">
      <TransactionTable
        rows={rows}
        code={code}
        onEdit={onEdit}
        onDelete={onDelete}
        selectedIds={selectedIds}
        onToggleSelectRow={toggleSelectRow}
        onToggleSelectAll={toggleSelectAll}
      />
      <div className="flex items-center justify-between border-t border-[var(--line)] px-4 py-3 text-xs text-[var(--muted)]"><span>{total ? `Page ${page} of ${pages}` : "No matching records"} · {total.toLocaleString()} total</span><div className="flex gap-2"><Button variant="secondary" className="px-2.5 py-1.5 text-[10px]" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={13} />Previous</Button><Button variant="secondary" className="px-2.5 py-1.5 text-[10px]" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next<ChevronRight size={13} /></Button></div></div>
    </div>
  </div>;
}

function TransactionTable({ rows, code, onEdit, onDelete, compact = false, selectedIds = [], onToggleSelectRow, onToggleSelectAll }: { rows: Transaction[]; code: string; onEdit?: (t: Transaction) => void; onDelete?: (id: number) => void; compact?: boolean; selectedIds?: number[]; onToggleSelectRow?: (id: number) => void; onToggleSelectAll?: () => void }) {
  if (!rows.length) return <div className="p-8"><EmptyState title="No transactions found" subtitle="Add a transaction or import a CSV or Excel statement to get started." compact /></div>;
  const allSelected = rows.length > 0 && selectedIds.length === rows.length;

  return <div className="thin-scrollbar overflow-x-auto"><table className="w-full min-w-[720px] text-left text-xs"><thead className="bg-[var(--background)] text-[10px] font-semibold uppercase tracking-[.07em] text-[var(--muted)]"><tr>
    {!compact && onToggleSelectAll && <th className="px-4 py-3.5 w-8">
      <button onClick={onToggleSelectAll} aria-label="Select all" className="text-[var(--muted)] hover:text-[var(--foreground)]">
        {allSelected ? <CheckSquare size={15} className="text-[#147354]" /> : <Square size={15} />}
      </button>
    </th>}
    {["Transaction", "Category", "Date", "Status", "Amount", ...(compact ? [] : ["Actions"])].map((label) => <th key={label} className="px-5 py-3.5">{label}</th>)}</tr></thead><tbody>{rows.map((row) => {
      const isSelected = selectedIds.includes(row.id);
      return <tr key={row.id} className={`border-t border-[var(--line)] transition hover:bg-[var(--background)]/70 ${isSelected ? "bg-[#f2f8f4] dark:bg-[#193325]/50" : ""}`}>
        {!compact && onToggleSelectRow && <td className="px-4 py-3.5">
          <button onClick={() => onToggleSelectRow(row.id)} aria-label={`Select row ${row.id}`} className="text-[var(--muted)] hover:text-[var(--foreground)]">
            {isSelected ? <CheckSquare size={15} className="text-[#147354]" /> : <Square size={15} />}
          </button>
        </td>}
        <td className="px-5 py-3.5"><div className="font-semibold">{row.description || row.category}</div><div className="mt-1 text-[10px] text-[var(--muted)]">{row.payment_method}{row.kind === "transfer" ? " · Transfer" : ""}</div></td>
        <td className="px-5 py-3.5 text-[var(--muted)]">{row.category}</td>
        <td className="px-5 py-3.5 text-[var(--muted)]">{fmtDate(row.date)}</td>
        <td className="px-5 py-3.5"><span className={`rounded-full px-2 py-1 text-[10px] font-semibold capitalize ${row.status === "completed" ? "bg-[#edf6ef] text-[#3e7957]" : row.status === "scheduled" ? "bg-[#eef2fb] text-[#5c70a3]" : "bg-[#fff5e4] text-[#98713a]"}`}>{row.status}</span></td>
        <td className={`px-5 py-3.5 font-semibold ${row.kind === "income" ? "text-[#167653]" : row.kind === "transfer" ? "text-[#4778d0]" : "text-[var(--foreground)]"}`}>
          {row.kind === "income" ? "+" : row.kind === "transfer" ? "⇄ " : "−"}{currency(row.amount, code)}
        </td>
        {!compact && <td className="px-5 py-3.5"><div className="flex gap-1"><button title="Edit transaction" onClick={() => onEdit?.(row)} className="rounded p-1.5 text-[var(--muted)] hover:bg-[var(--line)]"><Pencil size={13} /></button><button title="Delete transaction" onClick={() => onDelete?.(row.id)} className="rounded p-1.5 text-[var(--muted)] hover:bg-[#fff0ee] hover:text-[#b94337]"><Trash2 size={13} /></button></div></td>}
      </tr>;
    })}</tbody></table></div>;
}

function TransactionModal({ open, onClose, editingId, rows, accounts, api, onSaved, onError }: { open: boolean; onClose: () => void; editingId: number | null; rows: Transaction[]; accounts: Account[]; api: (path: string, init?: RequestInit) => Promise<unknown>; onSaved: () => void; onError: (e: string) => void }) {
  const form = useForm<z.input<typeof transactionSchema>, unknown, TransactionForm>({
    resolver: zodResolver(transactionSchema),
    defaultValues: { kind: "income", category: "Sales Revenue", amount: 0, date: new Date().toISOString().slice(0, 10), description: "", payment_method: "Bank transfer", status: "completed", account_id: null, to_account_id: null }
  });

  useEffect(() => {
    if (!open) return;
    const row = editingId ? rows.find((item) => item.id === editingId) : null;
    form.reset(row ? {
      kind: row.kind,
      category: row.category,
      amount: row.amount,
      date: row.date,
      description: row.description,
      payment_method: row.payment_method,
      status: row.status as TransactionForm["status"],
      account_id: row.account_id ?? null,
      to_account_id: row.to_account_id ?? null,
    } : {
      kind: "income",
      category: "Sales Revenue",
      amount: 0,
      date: new Date().toISOString().slice(0, 10),
      description: "",
      payment_method: "Bank transfer",
      status: "completed",
      account_id: null,
      to_account_id: null,
    });
  }, [editingId, form, open, rows]);

  const selectedKind = useWatch({ control: form.control, name: "kind" });
  if (!open) return null;

  const submit = async (data: TransactionForm) => {
    try {
      await api(editingId ? `/api/transactions/${editingId}` : "/api/transactions", {
        method: editingId ? "PUT" : "POST",
        body: JSON.stringify(data)
      });
      onSaved();
    } catch (e) {
      onError(messageFrom(e));
    }
  };

  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><div role="dialog" aria-modal="true" aria-labelledby="transaction-title" className="w-full max-w-[540px] rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-2xl sm:p-6">
    <div className="mb-5 flex items-start justify-between"><div><h2 id="transaction-title" className="text-lg font-semibold">{editingId ? "Edit transaction" : "Add transaction"}</h2><p className="mt-1 text-xs text-[var(--muted)]">Amounts are saved exactly to two decimal places with zero float errors.</p></div><button onClick={onClose} className="rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--background)]"><X size={17} /></button></div>
    <form onSubmit={form.handleSubmit(submit)} className="grid gap-4 sm:grid-cols-2">
      <Field label="Type">
        <select {...form.register("kind")} className={inputClass} onChange={(e) => {
          const k = e.target.value as "income" | "expense" | "transfer";
          form.setValue("kind", k);
          if (k === "income") form.setValue("category", "Sales Revenue");
          else if (k === "expense") form.setValue("category", "Salaries");
          else form.setValue("category", "Inter-account Transfer");
        }}>
          <option value="income">Income</option>
          <option value="expense">Expense</option>
          <option value="transfer">Transfer (Between Accounts)</option>
        </select>
      </Field>

      <Field label="Category">
        {selectedKind === "transfer" ? (
          <input {...form.register("category")} readOnly value="Inter-account Transfer" className={inputClass} />
        ) : (
          <select {...form.register("category")} className={inputClass}>
            {categories
              .filter((item) => selectedKind === "income" ? item.includes("Revenue") || item.includes("Income") : !item.includes("Revenue") && !item.includes("Income"))
              .map((item) => <option key={item}>{item}</option>)}
          </select>
        )}
      </Field>

      <Field label="Amount">
        <input type="number" step="0.01" min="0.01" placeholder="0.00" {...form.register("amount")} className={inputClass} />
        {form.formState.errors.amount && <span className="text-[10px] text-red-600">{form.formState.errors.amount.message}</span>}
      </Field>

      <Field label="Transaction date"><input type="date" {...form.register("date")} className={inputClass} /></Field>

      {/* Account selection */}
      <Field label={selectedKind === "transfer" ? "From Account *" : "Account"}>
        <select {...form.register("account_id")} className={inputClass}>
          <option value="">Unassigned</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
        </select>
      </Field>

      {selectedKind === "transfer" ? (
        <Field label="To Account *">
          <select {...form.register("to_account_id")} className={inputClass}>
            <option value="">Select destination</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
          </select>
        </Field>
      ) : (
        <Field label="Payment method">
          <select {...form.register("payment_method")} className={inputClass}>
            {["Bank transfer", "Card", "UPI", "Cash", "Cheque", "Imported", "Other"].map((item) => <option key={item}>{item}</option>)}
          </select>
        </Field>
      )}

      <Field label="Status">
        <select {...form.register("status")} className={inputClass}>
          <option value="completed">Completed</option>
          <option value="pending">Pending</option>
          <option value="scheduled">Scheduled</option>
        </select>
      </Field>

      <Field label="Description" className="sm:col-span-2">
        <input placeholder="Add a note or customer / supplier name" {...form.register("description")} className={inputClass} />
      </Field>

      {selectedKind === "transfer" && (
        <p className="text-[11px] text-[#4778d0] sm:col-span-2 leading-relaxed bg-[#f0f4fa] p-2.5 rounded-lg border border-[#d2def2]">
          Note: Transfers move funds between accounts without creating business revenue or expense totals.
        </p>
      )}

      <div className="mt-1 flex justify-end gap-2 sm:col-span-2">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? "Saving…" : editingId ? "Save changes" : "Save transaction"}
        </Button>
      </div>
    </form>
  </div></div>;
}

function RevenuePage({ series, forecast, horizon, setHorizon, code }: { series: { month: string; revenue: number }[]; forecast: Forecast | null; horizon: number; setHorizon: (n: number) => void; code: string }) {
  const values = forecast?.predictions.map((item) => ({ ...item, label: new Date(item.date + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }) })) ?? [];
  return <div className="grid gap-5"><PageIntro title="Revenue analytics" subtitle="Track income patterns and review a data validated revenue forecast." action={<HorizonSelect value={horizon} onChange={setHorizon} />} />
    <div className="grid gap-5 xl:grid-cols-2"><div className="card soft-shadow p-5 sm:p-6"><CardTitle title="Historical revenue" subtitle="Recorded revenue by month" /><div className="h-[310px]"><ResponsiveContainer width="100%" height="100%"><AreaChart data={series} margin={{ left: -12, right: 8, top: 5 }}><CartesianGrid vertical={false} strokeDasharray="3 4" /><XAxis dataKey="month" tickFormatter={monthLabel} tickLine={false} axisLine={false} tick={{ fontSize: 10 }} /><YAxis tickFormatter={(v) => currency(Number(v), code, true)} tickLine={false} axisLine={false} tick={{ fontSize: 10 }} width={64} /><Tooltip formatter={(v) => currency(Number(v), code)} contentStyle={tooltipStyle} /><Area dataKey="revenue" name="Revenue" type="monotone" stroke="#147653" strokeWidth={2.3} fill="#d8eee2" fillOpacity={.8} /></AreaChart></ResponsiveContainer></div></div>
    <div className="card soft-shadow p-5 sm:p-6"><CardTitle title={`${horizon}-day revenue forecast`} subtitle="Blue values are model estimates · shaded band shows validation error range" />{forecast ? <><div className="mb-3 flex flex-wrap items-center gap-2"><ModelPill model={forecast.selected_model} /><span className="text-[10px] text-[var(--muted)]">Trained through {fmtDate(forecast.training_end ?? undefined)}</span></div><div className="h-[270px]"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={values} margin={{ left: -12, right: 8, top: 8 }}><CartesianGrid vertical={false} strokeDasharray="3 4" /><XAxis dataKey="label" interval={Math.max(0, Math.floor(horizon / 12) - 1)} tickLine={false} axisLine={false} tick={{ fontSize: 9 }} /><YAxis tickFormatter={(v) => currency(Number(v), code, true)} tickLine={false} axisLine={false} tick={{ fontSize: 10 }} width={64} /><Tooltip formatter={(v) => currency(Number(v), code)} contentStyle={tooltipStyle} /><Area dataKey="upper" name="Upper estimate" stroke="none" fill="#e4eefb" fillOpacity={.85} /><Area dataKey="lower" name="Lower estimate" stroke="none" fill="var(--surface)" fillOpacity={1} /><Line dataKey="value" name="Forecast" type="monotone" stroke="#4778d0" strokeWidth={2.2} dot={false} /></ComposedChart></ResponsiveContainer></div><p className="mt-2 text-[10px] leading-4 text-[var(--muted)]">Validation uses a time ordered holdout. The interval reflects past validation residuals and is not a guarantee of future accuracy.</p></> : <EmptyState title="Choose a forecast horizon" subtitle="A model forecast will load when this page opens." compact />}</div></div>
    <div className="card soft-shadow overflow-hidden"><div className="p-5"><CardTitle title="Model comparison" subtitle={`Walk-forward validation · training range ${fmtDate(forecast?.training_start ?? undefined)} — ${fmtDate(forecast?.training_end ?? undefined)}`} /></div><ModelTable metrics={forecast?.metrics ?? []} code={code} /></div>
  </div>;
}

function ExpensesPage({ overview, forecasts, horizon, setHorizon, code }: { overview: Overview | null; forecasts: { category: string; forecast_total: number; model: string }[]; horizon: number; setHorizon: (n: number) => void; code: string }) {
  const categoriesData = overview?.expense_categories ?? [];
  return <div className="grid gap-5"><PageIntro title="Expense analytics" subtitle="See which categories drive spend and where costs may be heading." action={<HorizonSelect value={horizon} onChange={setHorizon} />} />
    <div className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]"><div className="card soft-shadow p-5 sm:p-6"><CardTitle title="Expense by category" subtitle="Completed spending over the selected reporting period" /><div className="h-[340px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={categoriesData} layout="vertical" margin={{ left: 4, right: 20, top: 5, bottom: 5 }}><CartesianGrid horizontal={false} strokeDasharray="3 4" /><XAxis type="number" tickFormatter={(v) => currency(Number(v), code, true)} tickLine={false} axisLine={false} tick={{ fontSize: 10 }} /><YAxis type="category" dataKey="category" width={130} tickLine={false} axisLine={false} tick={{ fontSize: 10 }} /><Tooltip formatter={(v) => currency(Number(v), code)} contentStyle={tooltipStyle} /><Bar dataKey="amount" name="Spend" fill="#658abf" radius={[0, 5, 5, 0]} barSize={18} /></BarChart></ResponsiveContainer></div></div>
      <div className="card soft-shadow p-5 sm:p-6"><CardTitle title="Category concentration" subtitle="Share of total recorded expenses" /><div className="grid gap-4">{categoriesData.slice(0, 7).map((item, i) => <div key={item.category}><div className="mb-1.5 flex justify-between gap-2 text-xs"><span className="truncate">{item.category}</span><span className="font-semibold">{item.share_pct.toFixed(1)}%</span></div><div className="h-1.5 overflow-hidden rounded-full bg-[var(--background)]"><div className="h-full rounded-full" style={{ width: `${Math.min(100, item.share_pct)}%`, background: ["#167653", "#588f72", "#8cb19a", "#6c8dc2", "#9eafd0", "#a8bdaf", "#d1ded6"][i] }} /></div></div>)}</div></div>
    </div>
    <div className="card soft-shadow overflow-hidden"><div className="p-5 sm:p-6"><CardTitle title={`${horizon}-day category forecast`} subtitle="Each category uses its own transaction history and model selection." /></div><div className="thin-scrollbar overflow-auto"><table className="w-full min-w-[560px] text-left text-xs"><thead className="bg-[var(--background)] text-[10px] uppercase tracking-wider text-[var(--muted)]"><tr>{["Category", "Forecast spend", "Model", "Period"].map((v) => <th key={v} className="px-5 py-3">{v}</th>)}</tr></thead><tbody>{forecasts.map((item) => <tr key={item.category} className="border-t border-[var(--line)]"><td className="px-5 py-3.5 font-semibold">{item.category}</td><td className="px-5 py-3.5">{currency(item.forecast_total, code)}</td><td className="px-5 py-3.5"><ModelPill model={item.model} /></td><td className="px-5 py-3.5 text-[var(--muted)]">Next {horizon} days</td></tr>)}</tbody></table>{forecasts.length === 0 && <div className="p-7"><EmptyState title="No expense history to forecast" subtitle="Add completed expense transactions to build category forecasts." compact /></div>}</div></div>
  </div>;
}

function CashflowPage({ cashflow, horizon, setHorizon, code }: { cashflow: Cashflow | null; horizon: number; setHorizon: (n: number) => void; code: string }) {
  return <div className="grid gap-5"><PageIntro title="Cash flow analysis" subtitle="Projected daily cash position combines model estimates with scheduled and pending items." action={<HorizonSelect value={horizon} onChange={setHorizon} />} />
    {!cashflow ? <LoadingCards /> : <>
      {cashflow.shortfall && <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#f1d4c5] bg-[#fff9f2] p-4 text-[#8d5b31]"><ShieldAlert size={20} /><div className="flex-1"><div className="text-sm font-semibold">Cash may cross your minimum reserve on {fmtDate(cashflow.shortfall.date)}</div><div className="mt-1 text-xs">Estimated reserve gap: {currency(cashflow.shortfall.amount_below_reserve, code)} · Consider accelerating collections or reviewing discretionary expenses.</div></div><span className="rounded-full bg-[#f7e9d9] px-2.5 py-1 text-[10px] font-bold uppercase">Attention</span></div>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><KpiCard label="Current cash" value={cashflow.opening_balance} note="Available opening balance" positive={cashflow.opening_balance >= 0} icon={Wallet} code={code} /><KpiCard label="Minimum reserve" value={cashflow.minimum_reserve} note="Your configured cash buffer" positive icon={ShieldAlert} code={code} /><KpiCard label="Minimum projected cash" value={cashflow.minimum_expected_balance} note="Lowest balance in this horizon" positive={cashflow.minimum_expected_balance >= cashflow.minimum_reserve} icon={Activity} code={code} /><KpiCard label="Shortage warning" value={cashflow.shortfall ? fmtDate(cashflow.shortfall.date) : "None expected"} note={cashflow.shortfall ? "Projected below reserve" : `Next ${horizon} days`} positive={!cashflow.shortfall} icon={CalendarDays} raw /></div>
      <div className="card soft-shadow p-5 sm:p-6"><CardTitle title={`Daily projected cash · ${horizon} days`} subtitle="Central estimate and model uncertainty range" /><div className="h-[360px]"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={cashflow.days} margin={{ left: -10, right: 10, top: 5 }}><CartesianGrid vertical={false} strokeDasharray="3 4" /><XAxis dataKey="date" interval={Math.max(0, Math.floor(horizon / 14) - 1)} tickFormatter={(v) => new Date(String(v) + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" })} tickLine={false} axisLine={false} tick={{ fontSize: 9 }} /><YAxis tickFormatter={(v) => currency(Number(v), code, true)} tickLine={false} axisLine={false} tick={{ fontSize: 10 }} width={70} /><Tooltip labelFormatter={(v) => fmtDate(String(v))} formatter={(v) => currency(Number(v), code)} contentStyle={tooltipStyle} /><Area dataKey="upper_balance" name="Upper estimate" stroke="none" fill="#e3edf9" fillOpacity={.75} /><Area dataKey="lower_balance" name="Lower estimate" stroke="none" fill="var(--surface)" /><Line dataKey="balance" name="Projected balance" type="monotone" stroke="#4778d0" strokeWidth={2.3} dot={false} /><Line dataKey={() => cashflow.minimum_reserve} name="Minimum reserve" stroke="#da766d" strokeDasharray="4 5" strokeWidth={1.5} dot={false} /></ComposedChart></ResponsiveContainer></div><div className="mt-3 grid gap-3 border-t border-[var(--line)] pt-4 text-[11px] text-[var(--muted)] sm:grid-cols-3"><p>Revenue model: <span className="font-medium text-[var(--foreground)]">{cashflow.revenue_model}</span></p><p>Expense model: <span className="font-medium text-[var(--foreground)]">{cashflow.expense_model}</span></p><p>{cashflow.confirmed_obligations} confirmed + {cashflow.recurring_occurrences} recurring due dates</p></div></div>
      <div className="card soft-shadow overflow-hidden"><div className="p-5"><CardTitle title="Projection detail" subtitle="Forecast inflows and outflows include pending or scheduled transaction dates." /></div><div className="thin-scrollbar overflow-auto"><table className="w-full min-w-[620px] text-left text-xs"><thead className="bg-[var(--background)] text-[10px] uppercase tracking-wider text-[var(--muted)]"><tr>{["Date", "Forecast inflows", "Forecast outflows", "Projected balance", "Reserve range"].map((v) => <th key={v} className="px-5 py-3">{v}</th>)}</tr></thead><tbody>{cashflow.days.filter((_, i) => i % Math.max(1, Math.floor(horizon / 20)) === 0).map((item) => <tr key={item.date} className="border-t border-[var(--line)]"><td className="px-5 py-3">{fmtDate(item.date)}</td><td className="px-5 py-3 text-[#147653]">{currency(item.inflows, code)}</td><td className="px-5 py-3">{currency(item.outflows, code)}</td><td className="px-5 py-3 font-semibold">{currency(item.balance, code)}</td><td className="px-5 py-3 text-[var(--muted)]">{currency(item.lower_balance, code, true)} – {currency(item.upper_balance, code, true)}</td></tr>)}</tbody></table></div></div>
    </>}
  </div>;
}

function ForecastPage({ forecast, setForecast, horizon, setHorizon, code, api }: { forecast: Forecast | null; setForecast: (v: Forecast) => void; horizon: number; setHorizon: (n: number) => void; code: string; api: (path: string, init?: RequestInit) => Promise<unknown> }) {
  const [expenses, setExpenses] = useState<Forecast | null>(null);
  const [running, setRunning] = useState(false);
  const run = async () => {
    setRunning(true);
    try {
      let queued: { task_id: string };
      try { queued = await api(`/api/forecasts/train/async?horizon=${horizon}`, { method: "POST" }) as { task_id: string }; }
      catch (e) {
        if (!messageFrom(e).toLowerCase().includes("worker is unavailable")) throw e;
        const immediate = await api(`/api/forecasts/train?horizon=${horizon}`, { method: "POST" }) as { revenue: Forecast; expenses: Forecast };
        setForecast(immediate.revenue); setExpenses(immediate.expenses); return;
      }
      for (let attempt = 0; attempt < 120; attempt++) {
        const task = await api(`/api/forecasts/tasks/${queued.task_id}`) as { status: string; result?: { revenue: Forecast; expenses: Forecast }; error?: string };
        if (task.status === "completed" && task.result) { setForecast(task.result.revenue); setExpenses(task.result.expenses); return; }
        if (task.status === "failed") throw new Error(task.error ?? "Forecast training failed");
        await new Promise((resolve) => window.setTimeout(resolve, 1000));
      }
      throw new Error("Forecast training is still running. Reopen this page shortly to see the saved results.");
    } catch (e) { window.alert(messageFrom(e)); }
    finally { setRunning(false); }
  };
  return <div className="grid gap-5"><PageIntro title="AI forecasting" subtitle="Compare time-aware model validation and generate revenue and expense estimates." action={<div className="flex gap-2"><HorizonSelect value={horizon} onChange={setHorizon} /><Button onClick={run} disabled={running}><Sparkles size={14} />{running ? "Comparing models…" : "Train & compare"}</Button></div>} />
    <div className="grid gap-4 sm:grid-cols-3"><InfoCard label="Forecast scope" value={`Next ${horizon} days`} note="Daily estimate, selectable horizon" icon={CalendarDays} /><InfoCard label="Training data" value={forecast?.training_start ? `${fmtDate(forecast.training_start)} → ${fmtDate(forecast.training_end ?? undefined)}` : "Available after run"} note="Historical completed transactions" icon={Activity} /><InfoCard label="Evaluation" value={forecast ? (forecast.validation_folds ? "Time ordered holdout" : "Limited-history baseline") : "Awaiting comparison"} note="MAE · RMSE · MAPE · WAPE" icon={Gauge} /></div>
    <div className="grid gap-5 xl:grid-cols-2"><div className="card soft-shadow overflow-hidden"><div className="p-5"><CardTitle title="Revenue model comparison" subtitle={`Selected: ${forecast?.selected_model ?? "Run a comparison"}`} /></div><ModelTable metrics={forecast?.metrics ?? []} code={code} /></div><div className="card soft-shadow overflow-hidden"><div className="p-5"><CardTitle title="Expense model comparison" subtitle={`Selected: ${expenses?.selected_model ?? "Run a comparison"}`} /></div><ModelTable metrics={expenses?.metrics ?? []} code={code} /></div></div>
    <div className="rounded-xl border border-[#dce7f5] bg-[#f5f8fd] p-4 text-[11px] leading-5 text-[#5b6e8a] dark:bg-[#202c3b]"><div className="mb-1 flex items-center gap-2 font-semibold text-[#4c6388]"><Lightbulb size={14} />Methodology & limitations</div>Candidate models are selected by lowest walk-forward WAPE on a time ordered holdout. MAPE excludes zero actual values; WAPE is undefined when the holdout has no activity. Prediction bands use validation residuals. With limited history the application reports a moving average baseline. Model selection does not guarantee future accuracy.</div>
  </div>;
}

function ModelTable({ metrics, code }: { metrics: Forecast["metrics"]; code: string }) {
  return <div className="thin-scrollbar overflow-auto"><table className="w-full min-w-[540px] text-left text-xs"><thead className="bg-[var(--background)] text-[10px] uppercase tracking-wider text-[var(--muted)]"><tr>{["Model", "MAE", "RMSE", "MAPE", "WAPE", "Status"].map((v) => <th key={v} className="px-4 py-3 font-semibold">{v}</th>)}</tr></thead><tbody>{metrics.map((m) => <tr key={m.model} className="border-t border-[var(--line)]"><td className="px-4 py-3 font-medium">{m.model}</td><td className="px-4 py-3">{currency(m.mae, code)}</td><td className="px-4 py-3">{currency(m.rmse, code)}</td><td className="px-4 py-3">{m.mape == null ? "—" : `${m.mape.toFixed(1)}%`}</td><td className="px-4 py-3">{m.wape == null ? "—" : `${m.wape.toFixed(1)}%`}</td><td className="px-4 py-3">{m.selected ? <span className="rounded-full bg-[#edf6ef] px-2 py-1 text-[10px] font-semibold text-[#28724d]">Selected</span> : <span className="text-[10px] text-[var(--muted)]">Validated</span>}</td></tr>)}</tbody></table>{!metrics.length && <div className="p-5 text-xs text-[var(--muted)]">Run model comparison to display holdout results.</div>}</div>;
}

function RiskPage({ risk }: { risk: RiskSnapshot | null }) {
  if (!risk) return <LoadingCards />;
  const { indicators } = risk;
  const score = risk.score;
  if (score === null) return <EmptyState title="Risk assessment needs financial history" subtitle="Record completed income or expenses to evaluate risk for this workspace." />;
  const category = risk.category === "healthy" ? "Healthy" : risk.category === "monitor" ? "Monitor" : "Elevated risk";
  const factors = [{ label: "Cash reserve coverage", value: indicators.cash_coverage_months == null ? "No trailing net burn" : `${indicators.cash_coverage_months.toFixed(1)} months`, ok: risk.deductions.cash_coverage === 0, detail: "Current cash ÷ recent monthly net burn" }, { label: "Net cash margin", value: indicators.cash_margin_pct == null ? "No revenue in period" : `${indicators.cash_margin_pct.toFixed(1)}%`, ok: risk.deductions.profitability === 0, detail: "Net cash flow ÷ revenue over six months; this is not accrual accounting profit." }, { label: "Cash reserve outlook", value: indicators.reserve_breach ? `Below reserve ${fmtDate(indicators.reserve_breach.date)}` : "No projected breach", ok: !indicators.reserve_breach, detail: "Daily projection against configured minimum reserve" }, { label: "Revenue trend", value: indicators.monthly_revenue_growth_pct == null ? "No prior revenue" : `${indicators.monthly_revenue_growth_pct.toFixed(1)}% monthly change`, ok: risk.deductions.revenue_decline === 0, detail: "Latest month compared to previous month" }];
  return <div className="grid gap-5"><PageIntro title="Financial risk analysis" subtitle="A transparent view of reserve coverage, profitability, and the projected cash floor." />
    <div className="grid gap-5 xl:grid-cols-[.8fr_1.2fr]"><div className="card soft-shadow flex flex-col items-center justify-center p-7"><div className="relative flex h-48 w-48 items-center justify-center rounded-full" style={{ background: `conic-gradient(${score >= 80 ? "#16805b" : score >= 55 ? "#d49a42" : "#d85c51"} ${score * 3.6}deg, var(--line) 0)` }}><div className="flex h-40 w-40 flex-col items-center justify-center rounded-full bg-[var(--surface)]"><div className="text-[44px] font-semibold tracking-[-.07em]">{score}</div><div className="text-[10px] uppercase tracking-widest text-[var(--muted)]">out of 100</div></div></div><div className="mt-4 text-sm font-semibold">{category}</div><p className="mt-2 max-w-xs text-center text-[11px] leading-5 text-[var(--muted)]">{risk.methodology}</p></div>
      <div className="card soft-shadow p-5 sm:p-6"><CardTitle title="Risk indicators" subtitle="Weights: cash coverage 30, profitability 30, reserve breach 25, revenue trend 15." /><div className="grid gap-3">{factors.map((item) => <div key={item.label} className="flex items-start gap-3 rounded-lg border border-[var(--line)] p-3.5"><span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${item.ok ? "bg-[#edf6ef] text-[#26724c]" : "bg-[#fff2e6] text-[#a66d2e]"}`}>{item.ok ? <Check size={13} /> : <ShieldAlert size={13} />}</span><div className="min-w-0 flex-1"><div className="flex flex-wrap justify-between gap-1"><span className="text-xs font-semibold">{item.label}</span><span className={`text-xs font-semibold ${item.ok ? "text-[#3d7f5a]" : "text-[#b47738]"}`}>{item.value}</span></div><p className="mt-1 text-[10px] text-[var(--muted)]">{item.detail}</p></div></div>)}</div></div></div>
    <div className="card soft-shadow p-5"><CardTitle title="Suggested actions" subtitle="Based on the current risk indicators" /><div className="grid gap-2 text-xs text-[var(--muted)] sm:grid-cols-2"><div className="rounded-lg bg-[var(--background)] p-3">Keep committed payroll and rent visible as scheduled transactions.</div><div className="rounded-lg bg-[var(--background)] p-3">Review collections when receivables rise or revenue momentum weakens.</div><div className="rounded-lg bg-[var(--background)] p-3">Revisit discretionary spend if projected balance approaches the reserve.</div><div className="rounded-lg bg-[var(--background)] p-3">Recalculate after material updates to sales, costs, or payment dates.</div></div></div>
  </div>;
}

function SimulatorPage({ input, setInput, scenarios, result, setResult, code, api, onRefresh }: { input: ScenarioInput; setInput: (v: ScenarioInput) => void; scenarios: Scenario[]; result: Scenario | null; setResult: (v: Scenario | null) => void; code: string; api: (path: string, init?: RequestInit) => Promise<unknown>; onRefresh: () => Promise<void> }) {
  const [name, setName] = useState("Custom plan");
  const [working, setWorking] = useState(false);
  const simulate = async () => { setWorking(true); try { const response = await api("/api/scenarios/simulate", { method: "POST", body: JSON.stringify({ name, ...input }) }) as Scenario; setResult(response); } catch (e) { window.alert(messageFrom(e)); } finally { setWorking(false); } };
  const save = async () => { try { await api("/api/scenarios", { method: "POST", body: JSON.stringify({ name, ...input }) }); await onRefresh(); } catch (e) { window.alert(messageFrom(e)); } };
  return <div className="grid gap-5"><PageIntro title="What-if simulator" subtitle="Explore changes in revenue and operating costs with transparent cash impact." />
    <div className="grid gap-5 xl:grid-cols-[.8fr_1.2fr]"><div className="card soft-shadow p-5 sm:p-6"><CardTitle title="Custom assumptions" subtitle="Change a driver and run the calculation." />
      <div className="grid gap-5"><label className="grid gap-2"><div className="flex justify-between text-xs"><span className="font-medium">Revenue change</span><span className="font-semibold text-[#147354]">{input.revenue_change_pct > 0 ? "+" : ""}{input.revenue_change_pct}%</span></div><input type="range" min="-30" max="30" step="5" value={input.revenue_change_pct} onChange={(e) => setInput({ ...input, revenue_change_pct: Number(e.target.value) })} className="accent-[#147354]" /><span className="flex justify-between text-[10px] text-[var(--muted)]"><span>−30%</span><span>Baseline</span><span>+30%</span></span></label>
      <label className="grid gap-2"><div className="flex justify-between text-xs"><span className="font-medium">Operating expense change</span><span className="font-semibold text-[#147354]">{input.expense_change_pct > 0 ? "+" : ""}{input.expense_change_pct}%</span></div><input type="range" min="-30" max="30" step="5" value={input.expense_change_pct} onChange={(e) => setInput({ ...input, expense_change_pct: Number(e.target.value) })} className="accent-[#147354]" /><span className="flex justify-between text-[10px] text-[var(--muted)]"><span>−30%</span><span>Baseline</span><span>+30%</span></span></label>
      <div className="grid gap-3 sm:grid-cols-2"><Field label="Other one-time cost"><input className={inputClass} type="number" min="0" step="1000" value={input.one_time_cost} onChange={(e) => setInput({ ...input, one_time_cost: Number(e.target.value) })} /></Field><Field label="New monthly revenue"><input className={inputClass} type="number" min="0" step="1000" value={input.new_monthly_revenue} onChange={(e) => setInput({ ...input, new_monthly_revenue: Number(e.target.value) })} /></Field></div>
      <details className="rounded-lg border border-[var(--line)] p-3"><summary className="cursor-pointer text-xs font-semibold">Category and business decision assumptions</summary><div className="mt-4 grid gap-4 sm:grid-cols-2"><Field label={`Marketing reduction · ${input.marketing_reduction_pct}%`}><input className="accent-[#147354]" type="range" min="0" max="100" step="5" value={input.marketing_reduction_pct} onChange={(e) => setInput({ ...input, marketing_reduction_pct: Number(e.target.value) })} /></Field><Field label={`Salary increase · ${input.salary_increase_pct}%`}><input className="accent-[#147354]" type="range" min="0" max="100" step="5" value={input.salary_increase_pct} onChange={(e) => setInput({ ...input, salary_increase_pct: Number(e.target.value) })} /></Field><Field label={`Inventory increase · ${input.inventory_increase_pct}%`}><input className="accent-[#147354]" type="range" min="0" max="150" step="5" value={input.inventory_increase_pct} onChange={(e) => setInput({ ...input, inventory_increase_pct: Number(e.target.value) })} /></Field><Field label="New hires · monthly payroll"><input className={inputClass} type="number" min="0" step="1000" value={input.new_hire_monthly_cost} onChange={(e) => setInput({ ...input, new_hire_monthly_cost: Number(e.target.value) })} /></Field><Field label="Campaign · monthly cost"><input className={inputClass} type="number" min="0" step="1000" value={input.campaign_monthly_cost} onChange={(e) => setInput({ ...input, campaign_monthly_cost: Number(e.target.value) })} /></Field><Field label="Additional loan · monthly payment"><input className={inputClass} type="number" min="0" step="1000" value={input.additional_loan_payment} onChange={(e) => setInput({ ...input, additional_loan_payment: Number(e.target.value) })} /></Field><Field label="New loan · cash proceeds"><input className={inputClass} type="number" min="0" step="10000" value={input.loan_proceeds} onChange={(e) => setInput({ ...input, loan_proceeds: Number(e.target.value) })} /></Field><Field label="Capital investment · one-time"><input className={inputClass} type="number" min="0" step="10000" value={input.capital_investment} onChange={(e) => setInput({ ...input, capital_investment: Number(e.target.value) })} /></Field></div></details>
      <div className="grid gap-3 sm:grid-cols-2"><Field label="Projection period"><select className={inputClass} value={input.horizon_months} onChange={(e) => setInput({ ...input, horizon_months: Number(e.target.value) })}>{[3, 6, 9, 12, 18, 24].map((n) => <option key={n} value={n}>{n} months</option>)}</select></Field><Field label="Scenario name"><input className={inputClass} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></Field></div>
      <div className="flex gap-2"><Button onClick={simulate} disabled={working}><Activity size={14} />{working ? "Calculating…" : "Simulate scenario"}</Button><Button variant="secondary" onClick={save}>Save scenario</Button></div><p className="text-[10px] leading-4 text-[var(--muted)]">Calculations apply changes to the latest calendar month. Loans add cash proceeds and monthly payments to costs; capital and other one-time costs reduce closing cash.</p></div></div>
      <div className="grid content-start gap-5"><div className="card soft-shadow p-5 sm:p-6"><CardTitle title="Scenario comparison" subtitle="Same baseline transaction period, with explicit assumptions." /><div className="h-[270px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={scenarios} margin={{ left: -8, right: 10, top: 5 }}><CartesianGrid vertical={false} strokeDasharray="3 4" /><XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} /><YAxis tickFormatter={(v) => currency(Number(v), code, true)} tickLine={false} axisLine={false} tick={{ fontSize: 9 }} width={62} /><Tooltip formatter={(v) => currency(Number(v), code)} contentStyle={tooltipStyle} /><Legend wrapperStyle={{ fontSize: 10, paddingTop: 12 }} /><Bar dataKey="monthly_revenue" name="Monthly revenue" fill="#18805c" radius={[4, 4, 0, 0]} /><Bar dataKey="monthly_expenses" name="Monthly expenses" fill="#7896c4" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div></div>
      {result && <div className="card soft-shadow p-5"><CardTitle title={`${result.name} result`} subtitle={`${result.horizon_months} month deterministic projection`} /><div className="grid grid-cols-2 gap-3">{[["Monthly revenue", result.monthly_revenue], ["Monthly expenses", result.monthly_expenses], ["Monthly net cash flow", result.monthly_net_cash_flow], ["Closing cash", result.closing_cash]].map(([label, value]) => <div key={String(label)} className="rounded-lg bg-[var(--background)] p-3"><div className="text-[10px] text-[var(--muted)]">{label}</div><div className="mt-1 text-sm font-semibold">{currency(Number(value), code)}</div></div>)}</div><div className="mt-3 flex items-center justify-between text-xs"><span>Cash risk</span><RiskBadge value={result.risk ?? "moderate"} /></div></div>}
      </div></div>
    <div className="card soft-shadow overflow-hidden"><div className="p-5"><CardTitle title="Saved scenarios" subtitle="Previously saved assumptions for this business." /></div>{scenarios.filter((item) => item.name !== "Baseline" && item.name !== "Optimistic" && item.name !== "Pessimistic").length ? <div className="divide-y divide-[var(--line)]">{scenarios.filter((item) => !["Baseline", "Optimistic", "Pessimistic"].includes(item.name)).map((item) => <div key={`${item.id}-${item.name}`} className="flex items-center gap-3 px-5 py-3"><div className="flex-1 text-xs font-semibold">{item.name}</div><div className="text-[10px] text-[var(--muted)]">Revenue {item.assumptions?.revenue_change_pct ?? 0}% · Expenses {item.assumptions?.expense_change_pct ?? 0}%</div><Button variant="secondary" className="px-2.5 py-1.5 text-[10px]" onClick={async () => { try { const value = await api(`/api/scenarios/${item.id}/simulate`, { method: "POST" }) as Scenario; setResult(value); } catch (e) { window.alert(messageFrom(e)); } }}>Run</Button></div>)}</div> : <div className="px-5 pb-5 text-xs text-[var(--muted)]">Save a custom scenario to compare it here later.</div>}</div>
  </div>;
}

function InsightsPage({ insights, onGenerate }: { insights: Insight[]; onGenerate: () => void }) {
  return <div className="grid gap-5"><PageIntro title="AI business insights" subtitle="Rule based observations with supporting figures and recommended actions." action={<Button variant="secondary" onClick={onGenerate}><Sparkles size={14} />Generate alerts</Button>} /><div className="grid gap-3">{insights.map((item, index) => <div key={`${item.title}-${index}`} className="card soft-shadow grid gap-4 p-5 sm:grid-cols-[auto_1fr_auto] sm:items-start"><span className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.severity === "critical" ? "bg-[#fff0ee] text-[#bd4c42]" : item.severity === "warning" ? "bg-[#fff5e6] text-[#a87234]" : item.severity === "positive" ? "bg-[#eaf5ee] text-[#177451]" : "bg-[#eff3fa] text-[#6079a5]"}`}><Lightbulb size={17} /></span><div><div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold">{item.title}</h2><Severity value={item.severity} /></div><p className="mt-1.5 text-xs leading-5 text-[var(--muted)]">{item.description}</p><div className="mt-3 grid gap-3 sm:grid-cols-2"><div className="rounded-lg bg-[var(--background)] p-3"><div className="text-[9px] font-bold uppercase tracking-wider text-[var(--muted)]">Recommended action</div><div className="mt-1 text-xs leading-5">{item.recommended_action}</div></div><div className="rounded-lg bg-[var(--background)] p-3"><div className="text-[9px] font-bold uppercase tracking-wider text-[var(--muted)]">Evidence</div><div className="mt-1 text-[10px] leading-5 text-[var(--muted)]">{item.reference}</div></div></div><div className="mt-2 flex items-center gap-2 text-[10px] text-[var(--muted)]"><CalendarDays size={12} />{item.period}</div></div><button title="More details" className="hidden rounded-md p-1.5 text-[var(--muted)] hover:bg-[var(--background)] sm:block"><MoreHorizontal size={17} /></button></div>)}{!insights.length && <EmptyState title="No insights yet" subtitle="Record more activity or generate insights to review your business signals." />}</div></div>;
}

function RecurringPage({ items, setItems, code, api }: { items: Recurring[]; setItems: (v: Recurring[]) => void; code: string; api: (path: string, init?: RequestInit) => Promise<unknown> }) {
  const [form, setForm] = useState({ kind: "expense" as "income" | "expense", category: "Salaries", amount: "0", frequency: "monthly" as "weekly" | "monthly" | "quarterly", next_date: new Date().toISOString().slice(0, 10), end_date: "", description: "", payment_method: "Bank transfer" });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const refresh = async () => setItems(await api("/api/recurring") as Recurring[]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setMessage("");
    try { await api("/api/recurring", { method: "POST", body: JSON.stringify({ ...form, amount: Number(form.amount), end_date: form.end_date || null }) }); await refresh(); setMessage("Recurring item saved and included in cash projections."); }
    catch (e) { setMessage(messageFrom(e)); }
    finally { setSaving(false); }
  };
  const update = async (item: Recurring, enabled: boolean) => { try { await api(`/api/recurring/${item.id}`, { method: "PATCH", body: JSON.stringify({ enabled }) }); await refresh(); } catch (e) { setMessage(messageFrom(e)); } };
  const remove = async (item: Recurring) => { if (!window.confirm(`Delete recurring ${item.category.toLowerCase()}?`)) return; try { await api(`/api/recurring/${item.id}`, { method: "DELETE" }); await refresh(); } catch (e) { setMessage(messageFrom(e)); } };
  return <div className="grid gap-5"><PageIntro title="Recurring items" subtitle="Track predictable payments and receipts; future due dates feed cash projections." />
    <div className="grid gap-5 xl:grid-cols-[.82fr_1.18fr]"><form onSubmit={submit} className="card soft-shadow p-5 sm:p-6"><CardTitle title="Add a recurring item" subtitle="Rent, payroll, subscriptions, supplier costs, or expected receipts." /><div className="grid gap-3 sm:grid-cols-2"><Field label="Type"><select className={inputClass} value={form.kind} onChange={(e) => { const kind = e.target.value as "income" | "expense"; setForm({ ...form, kind, category: kind === "income" ? "Service Revenue" : "Salaries" }); }}><option value="expense">Expense</option><option value="income">Income</option></select></Field><Field label="Category"><select className={inputClass} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{categories.filter((item) => form.kind === "income" ? item.includes("Revenue") || item.includes("Income") : !item.includes("Revenue") && !item.includes("Income")).map((item) => <option key={item}>{item}</option>)}</select></Field><Field label="Amount"><input className={inputClass} type="number" min="0.01" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field><Field label="Frequency"><select className={inputClass} value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value as typeof form.frequency })}><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option></select></Field><Field label="Next due date"><input className={inputClass} type="date" required value={form.next_date} onChange={(e) => setForm({ ...form, next_date: e.target.value })} /></Field><Field label="End date (optional)"><input className={inputClass} type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></Field><Field label="Description" className="sm:col-span-2"><input className={inputClass} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="e.g. Monthly office rent" /></Field></div><div className="mt-4 flex items-center gap-3"><Button type="submit" disabled={saving}><Plus size={14} />{saving ? "Saving…" : "Add recurring item"}</Button>{message && <span className={`text-[10px] ${message.includes("saved") ? "text-[#36805a]" : "text-[#b94b42]"}`}>{message}</span>}</div></form>
      <div className="card soft-shadow overflow-hidden"><div className="p-5 sm:p-6"><CardTitle title="Active schedule" subtitle={`${items.filter((item) => item.enabled).length} active items · scheduled dates are not double counted`} /></div>{items.length ? <div className="thin-scrollbar overflow-x-auto"><table className="w-full min-w-[650px] text-left text-xs"><thead className="bg-[var(--background)] text-[10px] uppercase tracking-wider text-[var(--muted)]"><tr>{["Item", "Amount", "Frequency", "Next due", "Status", ""].map((v) => <th key={v} className="px-4 py-3">{v}</th>)}</tr></thead><tbody>{items.map((item) => <tr key={item.id} className="border-t border-[var(--line)]"><td className="px-4 py-3"><div className="font-semibold">{item.description || item.category}</div><div className="mt-1 text-[10px] text-[var(--muted)]">{item.category} · {item.kind}</div></td><td className="px-4 py-3 font-semibold">{currency(item.amount, code)}</td><td className="px-4 py-3 capitalize">{item.frequency}</td><td className="px-4 py-3">{fmtDate(item.next_date)}</td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-[10px] ${item.enabled ? "bg-[#edf6ef] text-[#34724e]" : "bg-[var(--background)] text-[var(--muted)]"}`}>{item.enabled ? "Active" : "Paused"}</span></td><td className="px-4 py-3"><div className="flex gap-1"><Button variant="secondary" className="px-2 py-1.5 text-[10px]" onClick={() => update(item, !item.enabled)}>{item.enabled ? "Pause" : "Resume"}</Button><button aria-label="Delete recurring item" onClick={() => remove(item)} className="rounded p-1.5 text-[var(--muted)] hover:bg-[#fff0ee] hover:text-[#b94337]"><Trash2 size={13} /></button></div></td></tr>)}</tbody></table></div> : <div className="px-5 pb-6"><EmptyState title="No recurring activity" subtitle="Add monthly obligations or expected receipts to make cash projections more useful." compact /></div>}</div>
    </div><div className="rounded-xl border border-[#dce7f5] bg-[#f5f8fd] p-4 text-[11px] leading-5 text-[#5b6e8a] dark:bg-[#202c3b]"><span className="font-semibold">Forecast treatment:</span> recurring items are configurable assumptions applied on projected due dates. They remain distinct from completed historical actuals and scheduled or pending transactions with matching type, category, amount, and date.</div>
  </div>;
}

function AccountsInvoicesPage({ code, api, accounts: propAccounts, onRefresh }: { code: string; api: (path: string, init?: RequestInit) => Promise<unknown>; accounts: Account[]; onRefresh: () => void }) {
  const [accounts, setAccounts] = useState<Account[]>(propAccounts);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [accountName, setAccountName] = useState("");
  const [accountType, setAccountType] = useState("bank");
  const [openingBalance, setOpeningBalance] = useState("0.00");
  const today = new Date().toISOString().slice(0, 10);
  const [invoiceForm, setInvoiceForm] = useState({ direction: "receivable" as Invoice["direction"], invoice_number: "", counterparty: "", issue_date: today, due_date: today, amount: "", category: "Sales Revenue", account_id: "", description: "" });
  const [paymentAmounts, setPaymentAmounts] = useState<Record<number, string>>({});
  const [working, setWorking] = useState("");
  const [message, setMessage] = useState("");
  const [viewMode, setViewMode] = useState<"advanced" | "classic">("advanced");

  useEffect(() => {
    let active = true;
    Promise.all([api("/api/accounts"), api("/api/invoices?limit=100")]).then(([accountResult, invoiceResult]) => {
      if (!active) return;
      setAccounts(accountResult as Account[]);
      setInvoices((invoiceResult as { items: Invoice[] }).items);
    }).catch((error: unknown) => { if (active) setMessage(messageFrom(error)); });
    return () => { active = false; };
  }, [api]);

  const refresh = async () => {
    try {
      const [accountResult, invoiceResult] = await Promise.all([api("/api/accounts"), api("/api/invoices?limit=100")]);
      setAccounts(accountResult as Account[]);
      setInvoices((invoiceResult as { items: Invoice[] }).items);
      onRefresh();
    } catch (error) { setMessage(messageFrom(error)); }
  };

  const addAccount = async (event: React.FormEvent) => {
    event.preventDefault(); setWorking("account"); setMessage("");
    try {
      await api("/api/accounts", { method: "POST", body: JSON.stringify({ name: accountName, account_type: accountType, opening_balance: Number(openingBalance), currency: code }) });
      setAccountName(""); setOpeningBalance("0.00"); setMessage("Account added."); await refresh();
    } catch (error) { setMessage(messageFrom(error)); }
    finally { setWorking(""); }
  };

  const addInvoice = async (event: React.FormEvent) => {
    event.preventDefault(); setWorking("invoice"); setMessage("");
    try {
      await api("/api/invoices", { method: "POST", body: JSON.stringify({ ...invoiceForm, currency: code, amount: Number(invoiceForm.amount), account_id: invoiceForm.account_id ? Number(invoiceForm.account_id) : null }) });
      setInvoiceForm({ ...invoiceForm, invoice_number: "", counterparty: "", amount: "", description: "" });
      setMessage("Invoice saved and included in the cash projection."); await refresh();
    } catch (error) { setMessage(messageFrom(error)); }
    finally { setWorking(""); }
  };

  const recordPayment = async (invoice: Invoice) => {
    const value = Number(paymentAmounts[invoice.id] || invoice.amount_due);
    if (!Number.isFinite(value) || value <= 0) { setMessage("Enter a payment amount greater than zero."); return; }
    setWorking(`payment-${invoice.id}`); setMessage("");
    try {
      await api(`/api/invoices/${invoice.id}/payments`, { method: "POST", body: JSON.stringify({ amount: value, paid_on: new Date().toISOString().slice(0, 10), payment_method: "Bank transfer" }) });
      setMessage("Payment recorded and added to the transaction ledger."); await refresh();
    } catch (error) { setMessage(messageFrom(error)); }
    finally { setWorking(""); }
  };

  const activeCategories = categories.filter((item) => invoiceForm.direction === "receivable" ? item.includes("Revenue") || item.includes("Income") : !item.includes("Revenue") && !item.includes("Income"));

  return <div className="grid gap-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-.04em]">Accounts & Invoices</h1>
        <p className="mt-1 text-xs text-[var(--muted)]">Manage bank accounts, customer receivables, supplier payables, and ageing schedules.</p>
      </div>
      <div className="flex items-center gap-2">
        <div className="flex rounded-lg border border-[var(--line)] bg-[var(--surface)] p-0.5 text-xs">
          <button
            onClick={() => setViewMode("advanced")}
            className={`px-3 py-1.5 rounded-md font-semibold transition ${viewMode === "advanced" ? "bg-[#147354] text-white" : "text-[var(--muted)] hover:text-[var(--foreground)]"}`}
          >
            Ageing & Printable Invoices
          </button>
          <button
            onClick={() => setViewMode("classic")}
            className={`px-3 py-1.5 rounded-md font-semibold transition ${viewMode === "classic" ? "bg-[#147354] text-white" : "text-[var(--muted)] hover:text-[var(--foreground)]"}`}
          >
            Accounts & Quick Entry
          </button>
        </div>
        <Button variant="secondary" onClick={() => void refresh()}><Activity size={14} />Refresh</Button>
      </div>
    </div>

    {message && <p role="status" className={`rounded-lg px-4 py-3 text-xs ${message.includes("saved") || message.includes("added") || message.includes("recorded") ? "bg-[#edf6ef] text-[#34724e]" : "bg-[#fff3f1] text-[#a44237]"}`}>{message}</p>}

    {viewMode === "advanced" && (
      <div className="mt-1">
        <InvoicesManager
          code={code}
          api={api}
          accounts={accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency, is_active: a.is_active }))}
          onRefreshSummary={refresh}
        />
      </div>
    )}

    {/* Classic view always retains original test target elements */}
    <div className={`grid gap-5 ${viewMode === "advanced" ? "mt-6 border-t border-[var(--line)] pt-6" : ""}`}>
      <div className="text-sm font-semibold tracking-tight text-[var(--muted)]">ACCOUNTS & QUICK LEDGER</div>
      <div className="grid gap-5 xl:grid-cols-[.8fr_1.2fr]">
        <form onSubmit={addAccount} className="card soft-shadow p-5 sm:p-6">
          <CardTitle title="Add a financial account" subtitle="Create bank, cash, card, or wallet accounts to organize posted transactions and invoice payments." />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1"><Field label="Account name"><input className={inputClass} value={accountName} onChange={(event) => setAccountName(event.target.value)} required minLength={2} maxLength={120} placeholder="Operating bank" /></Field><Field label="Type"><select className={inputClass} value={accountType} onChange={(event) => setAccountType(event.target.value)}><option value="bank">Bank</option><option value="cash">Cash</option><option value="card">Card</option><option value="wallet">Wallet</option></select></Field><Field label="Opening balance"><input className={inputClass} type="number" step="0.01" value={openingBalance} onChange={(event) => setOpeningBalance(event.target.value)} required /></Field></div>
          <Button className="mt-4" type="submit" disabled={working === "account"}><Plus size={14} />{working === "account" ? "Saving…" : "Add account"}</Button>
        </form>
        <div className="card soft-shadow overflow-hidden"><div className="p-5 sm:p-6"><CardTitle title="Your accounts" subtitle="Account balance equals opening balance plus completed transactions linked to that account." /></div>{accounts.length ? <div className="divide-y divide-[var(--line)]">{accounts.map((account) => <div key={account.id} className="flex items-center gap-3 px-5 py-3.5"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#eff4fb] text-[#5578ac]"><Wallet size={16} /></span><div className="min-w-0 flex-1"><div className="truncate text-xs font-semibold">{account.name}</div><div className="mt-1 text-[10px] capitalize text-[var(--muted)]">{account.account_type} · {account.currency}{!account.is_active ? " · inactive" : ""}</div></div><div className="text-right text-xs font-semibold">{currency(account.current_balance, account.currency)}</div></div>)}</div> : <div className="px-5 pb-5 text-xs text-[var(--muted)]">No accounts yet. Add one to track balances by bank, cash, card, or wallet.</div>}</div>
      </div>
      <form onSubmit={addInvoice} className="card soft-shadow p-5 sm:p-6">
        <CardTitle title="Record an invoice or supplier bill" subtitle="Unpaid balances appear in receivables or payables and enter the cash projection on their due date." />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Field label="Direction"><select className={inputClass} value={invoiceForm.direction} onChange={(event) => { const direction = event.target.value as Invoice["direction"]; setInvoiceForm({ ...invoiceForm, direction, category: direction === "receivable" ? "Sales Revenue" : "Rent" }); }}><option value="receivable">Customer receivable</option><option value="payable">Supplier payable</option></select></Field><Field label="Invoice number"><input className={inputClass} value={invoiceForm.invoice_number} onChange={(event) => setInvoiceForm({ ...invoiceForm, invoice_number: event.target.value })} required maxLength={80} /></Field><Field label="Customer or supplier"><input className={inputClass} value={invoiceForm.counterparty} onChange={(event) => setInvoiceForm({ ...invoiceForm, counterparty: event.target.value })} required minLength={2} maxLength={180} /></Field><Field label="Amount"><input className={inputClass} type="number" min="0.01" step="0.01" value={invoiceForm.amount} onChange={(event) => setInvoiceForm({ ...invoiceForm, amount: event.target.value })} required /></Field><Field label="Issue date"><input className={inputClass} type="date" value={invoiceForm.issue_date} onChange={(event) => setInvoiceForm({ ...invoiceForm, issue_date: event.target.value })} required /></Field><Field label="Due date"><input className={inputClass} type="date" value={invoiceForm.due_date} onChange={(event) => setInvoiceForm({ ...invoiceForm, due_date: event.target.value })} required /></Field><Field label="Category"><select className={inputClass} value={invoiceForm.category} onChange={(event) => setInvoiceForm({ ...invoiceForm, category: event.target.value })}>{activeCategories.map((item) => <option key={item}>{item}</option>)}</select></Field><Field label="Account"><select className={inputClass} value={invoiceForm.account_id} onChange={(event) => setInvoiceForm({ ...invoiceForm, account_id: event.target.value })}><option value="">Unassigned</option>{accounts.filter((account) => account.is_active).map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></Field><Field label="Description" className="sm:col-span-2 xl:col-span-4"><input className={inputClass} value={invoiceForm.description} onChange={(event) => setInvoiceForm({ ...invoiceForm, description: event.target.value })} maxLength={240} /></Field></div>
        <Button className="mt-4" type="submit" disabled={working === "invoice"}><Plus size={14} />{working === "invoice" ? "Saving…" : "Save invoice"}</Button>
      </form>
      <div className="card soft-shadow overflow-hidden"><div className="p-5"><CardTitle title="Receivables and payables" subtitle="Record full or partial payments. Payments also create completed transactions for cash and account calculations." /></div>{invoices.length ? <div className="thin-scrollbar overflow-x-auto"><table className="w-full min-w-[920px] text-left text-xs"><thead className="bg-[var(--background)] text-[10px] uppercase tracking-wider text-[var(--muted)]"><tr>{["Invoice", "Direction", "Due date", "Total", "Outstanding", "Status", "Payment"].map((item) => <th key={item} className="px-4 py-3">{item}</th>)}</tr></thead><tbody>{invoices.map((invoice) => <tr key={invoice.id} className="border-t border-[var(--line)]"><td className="px-4 py-3"><div className="font-semibold">{invoice.invoice_number}</div><div className="mt-1 text-[10px] text-[var(--muted)]">{invoice.counterparty} · {invoice.category}</div></td><td className="px-4 py-3 capitalize">{invoice.direction}</td><td className="px-4 py-3">{fmtDate(invoice.due_date)}</td><td className="px-4 py-3">{currency(invoice.amount, invoice.currency)}</td><td className="px-4 py-3 font-semibold">{currency(invoice.amount_due, invoice.currency)}</td><td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${invoice.status === "paid" ? "bg-[#edf6ef] text-[#34724e]" : invoice.status === "overdue" ? "bg-[#fff0ee] text-[#b94b42]" : "bg-[#fff5e7] text-[#98703c]"}`}>{invoice.status.replace("_", " ")}</span></td><td className="px-4 py-3"><div className="flex items-center gap-2"><input aria-label={`Payment amount for ${invoice.invoice_number}`} disabled={invoice.amount_due <= 0} className={`${inputClass} w-28 py-1.5`} type="number" min="0.01" max={invoice.amount_due} step="0.01" placeholder={invoice.amount_due.toFixed(2)} value={paymentAmounts[invoice.id] ?? ""} onChange={(event) => setPaymentAmounts({ ...paymentAmounts, [invoice.id]: event.target.value })} /><Button variant="secondary" className="px-2.5 py-1.5 text-[10px]" disabled={invoice.amount_due <= 0 || working === `payment-${invoice.id}`} onClick={() => void recordPayment(invoice)}>{working === `payment-${invoice.id}` ? "Saving…" : "Record payment"}</Button></div></td></tr>)}</tbody></table></div> : <div className="px-5 pb-5 text-xs text-[var(--muted)]">No invoices yet. Add a customer receivable or a supplier bill to start managing working capital.</div>}</div>
    </div>
  </div>;
}

function ReportsPage({ code, api, request }: { code: string; api: (path: string, init?: RequestInit) => Promise<unknown>; request: (path: string, init?: RequestInit) => Promise<Response> }) {
  const [months, setMonths] = useState(12);
  const [reportType, setReportType] = useState("financial_summary");
  const [working, setWorking] = useState("");
  const [history, setHistory] = useState<ReportRecord[]>([]);
  const [message, setMessage] = useState("");
  const refreshHistory = useCallback(async () => {
    try { setHistory(await api("/api/reports") as ReportRecord[]); }
    catch (e) { setMessage(messageFrom(e)); }
  }, [api]);
  useEffect(() => {
    let active = true;
    api("/api/reports").then((result) => {
      if (active) setHistory(result as ReportRecord[]);
    }).catch((error: unknown) => {
      if (active) setMessage(messageFrom(error));
    });
    return () => { active = false; };
  }, [api]);
  const create = async (format: string) => {
    setWorking(format); setMessage("");
    try {
      const response = await request("/api/reports/generate", { method: "POST", body: JSON.stringify({ format, months, report_type: reportType }) });
      if (!response.ok) { const body = await response.json(); throw new Error(body.detail ?? "Report generation failed"); }
      const blob = await response.blob(); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = `finsight-${reportType}.${format}`; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); await refreshHistory();
    } catch (e) { setMessage(messageFrom(e)); } finally { setWorking(""); }
  };
  const types = [{ id: "financial_summary", label: "Financial summary" }, { id: "cash_flow", label: "Cash flow statement" }, { id: "revenue_analysis", label: "Revenue analysis" }, { id: "expense_analysis", label: "Expense analysis" }, { id: "forecast", label: "Forecast report" }, { id: "risk", label: "Cash shortage risk" }, { id: "scenario_comparison", label: "Scenario comparison" }];
  return <div className="grid gap-5"><PageIntro title="Reports" subtitle="Generate a data-backed report for the selected period, with actuals, forecasts, insights, and documented assumptions." /><div className="card soft-shadow p-5 sm:p-6"><CardTitle title="Create a financial report" subtitle="Choose report type, reporting period, and download format." /><div className="grid gap-4 sm:grid-cols-2"><Field label="Report type"><select className={inputClass} value={reportType} onChange={(e) => setReportType(e.target.value)}>{types.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></Field><Field label="Reporting period"><select className={inputClass} value={months} onChange={(e) => setMonths(Number(e.target.value))}><option value={1}>Current month</option><option value={3}>Quarter · 3 months</option><option value={6}>Last 6 months</option><option value={12}>Year · 12 months</option><option value={24}>Last 24 months</option><option value={36}>Last 36 months</option></select></Field><div className="flex flex-wrap gap-2 sm:col-span-2">{[{ id: "pdf", title: "PDF report", subtitle: "Summary, chart, forecast, insights" }, { id: "xlsx", title: "Excel workbook", subtitle: "Summary, trend chart, forecasts, data" }, { id: "csv", title: "CSV transactions", subtitle: "Dated actual and open transactions" }].map((item) => <button key={item.id} onClick={() => create(item.id)} disabled={!!working} className="min-w-[150px] flex-1 rounded-lg border border-[var(--line)] px-3 py-2.5 text-left transition hover:border-[#90b8a1] hover:bg-[#f5faf6] disabled:opacity-50"><div className="flex items-center gap-2 text-xs font-semibold"><Download size={14} className="text-[#147354]" />{working === item.id ? "Preparing…" : item.title}</div><div className="mt-1 text-[10px] text-[var(--muted)]">{item.subtitle}</div></button>)}</div>{message && <p role="alert" className="text-xs text-[#b94b42] sm:col-span-2">{message}</p>}</div></div><div className="card p-5"><div className="flex items-center justify-between"><div><div className="text-sm font-semibold">Recent exports</div><div className="mt-1 text-xs text-[var(--muted)]">Generated files download to your device; this history records export metadata.</div></div><Button variant="secondary" onClick={() => void refreshHistory()}><Activity size={14} />Refresh</Button></div>{history.length ? <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b border-[var(--line)] text-[10px] uppercase tracking-wide text-[var(--muted)]"><th className="py-2 pr-3">Report</th><th className="py-2 pr-3">Period</th><th className="py-2 pr-3">Format</th><th className="py-2">Generated</th></tr></thead><tbody>{history.map((item) => <tr key={item.id} className="border-b border-[var(--line)] last:border-0"><td className="py-2.5 pr-3 font-medium">{types.find((type) => type.id === item.report_type)?.label ?? item.report_type}</td><td className="py-2.5 pr-3">{item.period_months} mo</td><td className="py-2.5 pr-3 uppercase">{item.format}</td><td className="py-2.5">{item.generated_at ? new Date(item.generated_at).toLocaleString("en-IN") : "—"}</td></tr>)}</tbody></table></div> : <div className="mt-4 rounded-lg bg-[var(--background)] p-4 text-xs text-[var(--muted)]">No reports generated for this workspace yet.</div>}</div><div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5"><div className="flex items-start gap-3"><FileText size={17} className="mt-0.5 text-[#5577ae]" /><div><div className="text-sm font-semibold">Methodology included</div><p className="mt-1 max-w-3xl text-xs leading-5 text-[var(--muted)]">Reports show completed historical activity separately from open obligations. PDF and Excel exports include server-calculated KPIs, monthly comparisons, forecasts, cash risk, model validation metrics, and rule-based insights with supporting calculations. Currency: {code}.</p></div></div></div></div>;
}

function NotificationsPage({ items, onRefresh, onRead }: { items: { id: number; title: string; message: string; severity: string; is_read: boolean; created_at: string }[]; onRefresh: () => void; onRead: (id: number) => void }) {
  return <div className="grid gap-5"><PageIntro title="Notifications" subtitle="Risk and cash reserve alerts generated from current financial indicators." action={<Button variant="secondary" onClick={onRefresh}><Activity size={14} />Refresh</Button>} />{items.length ? <div className="grid gap-3">{items.map((item) => <div key={item.id} className={`card flex items-start gap-3 p-4 ${item.is_read ? "opacity-70" : ""}`}><span className={`mt-0.5 flex h-8 w-8 items-center justify-center rounded-lg ${item.severity === "critical" ? "bg-[#fff0ee] text-[#ba4a40]" : "bg-[#fff5e8] text-[#9c713c]"}`}><Bell size={15} /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="text-xs font-semibold">{item.title}</span><Severity value={item.severity} /></div><p className="mt-1 text-xs leading-5 text-[var(--muted)]">{item.message}</p><div className="mt-1.5 text-[10px] text-[var(--muted)]">{item.created_at ? new Date(item.created_at).toLocaleString("en-IN") : ""}</div></div>{!item.is_read && <Button variant="secondary" className="px-2.5 py-1.5 text-[10px]" onClick={() => onRead(item.id)}><Check size={12} />Read</Button>}</div>)}</div> : <div className="card p-8"><EmptyState title="You’re all caught up" subtitle="Generate insights to create alerts for material financial risks." /></div>}</div>;
}

function SettingsPage({ form, setForm, code, api, onSaved }: { form: { name: string; currency: string; minimum_reserve: string; opening_cash: string }; setForm: (v: typeof form) => void; code: string; api: (path: string, init?: RequestInit) => Promise<unknown>; onSaved: () => void }) {
  const [message, setMessage] = useState(""); const [saving, setSaving] = useState(false);
  const submit = async (event: React.FormEvent) => { event.preventDefault(); setSaving(true); setMessage(""); try { await api("/api/businesses/current", { method: "PATCH", body: JSON.stringify({ ...form, minimum_reserve: Number(form.minimum_reserve), opening_cash: Number(form.opening_cash) }) }); setMessage("Workspace settings saved."); await onSaved(); } catch (e) { setMessage(messageFrom(e)); } finally { setSaving(false); } };
  return <div className="grid gap-5"><PageIntro title="Settings" subtitle="Manage workspace reporting preferences and cash reserve alerts." /><form onSubmit={submit} className="card soft-shadow max-w-3xl p-5 sm:p-7"><CardTitle title="Business workspace" subtitle="These settings are applied to calculations and forecasts for the selected business." /><div className="grid gap-4 sm:grid-cols-2"><Field label="Business name"><input className={inputClass} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} /></Field><Field label="Reporting currency"><select className={inputClass} value={form.currency || code} onChange={(e) => setForm({ ...form, currency: e.target.value })}>{["INR", "USD", "EUR", "GBP", "CAD", "AUD", "SGD", "AED"].map((v) => <option key={v}>{v}</option>)}</select></Field><Field label="Minimum cash reserve"><input className={inputClass} type="number" min="0" step="0.01" value={form.minimum_reserve} onChange={(e) => setForm({ ...form, minimum_reserve: e.target.value })} /><span className="text-[10px] font-normal">Projected balance alerts use this threshold.</span></Field><Field label="Opening cash balance"><input className={inputClass} type="number" step="0.01" value={form.opening_cash} onChange={(e) => setForm({ ...form, opening_cash: e.target.value })} /><span className="text-[10px] font-normal">Set this to the balance at the start of your imported transaction history.</span></Field></div><div className="mt-5 flex items-center gap-3"><Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save settings"}</Button>{message && <span className={`text-xs ${message.includes("saved") ? "text-[#39805a]" : "text-[#b94b42]"}`}>{message}</span>}</div></form>
    <TeamAccessPanel api={api} />
    <div className="card max-w-3xl p-5"><CardTitle title="Data and forecasting" subtitle="How FinSight AI handles the information in this workspace." /><ul className="grid gap-2 text-xs leading-5 text-[var(--muted)]"><li>• Transaction amounts are stored as fixed precision decimals in the database.</li><li>• Forecasts are built from completed records; pending and scheduled transactions are applied on their due dates.</li><li>• Estimates use chronological validation and include limitations when history is sparse.</li><li>• A demo workspace contains synthetic example transactions. Keep demo data separate from real books.</li></ul></div>
  </div>;
}

function TeamAccessPanel({ api }: { api: (path: string, init?: RequestInit) => Promise<unknown> }) {
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "accountant" | "viewer">("viewer");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api("/api/businesses/current/members") as { members: WorkspaceMember[]; can_manage: boolean };
      setMembers(result.members); setCanManage(result.can_manage);
    } catch (error) { setNotice(messageFrom(error)); }
    finally { setLoading(false); }
  }, [api]);
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, [refresh]);
  const mutateMember = async (member: WorkspaceMember, nextRole?: WorkspaceMember["role"]) => {
    setSaving(true); setNotice("");
    try {
      await api(`/api/businesses/current/members/${member.id}`, nextRole
        ? { method: "PATCH", body: JSON.stringify({ role: nextRole }) }
        : { method: "DELETE" });
      setNotice(nextRole ? "Member role updated." : "Member removed."); await refresh();
    } catch (error) { setNotice(messageFrom(error)); }
    finally { setSaving(false); }
  };
  const addMember = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setNotice("");
    try {
      await api("/api/businesses/current/members", { method: "POST", body: JSON.stringify({ email, role }) });
      setEmail(""); setNotice("Member added."); await refresh();
    } catch (error) { setNotice(messageFrom(error)); }
    finally { setSaving(false); }
  };
  return <section className="card max-w-3xl p-5 sm:p-7"><CardTitle title="Team access" subtitle="Add people who already have a FinSight account and choose what they can do." />
    {loading ? <p className="text-xs text-[var(--muted)]">Loading team…</p> : members.length > 0 && <div className="divide-y divide-[var(--line)]">{members.map((member) => <div key={member.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0"><div className="min-w-[180px] flex-1"><div className="text-xs font-semibold">{member.name}</div><div className="text-[10px] text-[var(--muted)]">{member.email}</div></div>{canManage && member.role !== "owner" ? <><select aria-label={`Role for ${member.email}`} value={member.role} disabled={saving} onChange={(event) => void mutateMember(member, event.target.value as WorkspaceMember["role"])} className={`${inputClass} w-auto min-w-[130px]`}><option value="admin">Admin</option><option value="accountant">Accountant</option><option value="viewer">Viewer</option></select><Button variant="secondary" disabled={saving} onClick={() => void mutateMember(member)}><Trash2 size={13} />Remove</Button></> : <span className="rounded-full bg-[var(--background)] px-2.5 py-1 text-[10px] font-semibold capitalize">{member.role}</span>}</div>)}</div>}
    {canManage && <form onSubmit={(event) => void addMember(event)} className="mt-4 grid gap-3 border-t border-[var(--line)] pt-4 sm:grid-cols-[1fr_auto_auto]"><Field label="Account email"><input className={inputClass} type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="teammate@example.com" /></Field><Field label="Role"><select className={inputClass} value={role} onChange={(event) => setRole(event.target.value as typeof role)}><option value="viewer">Viewer</option><option value="accountant">Accountant</option><option value="admin">Admin</option></select></Field><div className="self-end"><Button type="submit" disabled={saving || !email.trim()}><Plus size={14} />Add member</Button></div></form>}
    {notice && <p role="status" className={`mt-3 text-xs ${notice.includes("failed") || notice.includes("Only workspace") || notice.includes("cannot") || notice.includes("already") || notice.includes("Ask this") ? "text-[#b94b42]" : "text-[var(--muted)]"}`}>{notice}</p>}
  </section>;
}

function HorizonSelect({ value, onChange }: { value: number; onChange: (v: number) => void }) { return <select aria-label="Forecast horizon" value={value} onChange={(e) => onChange(Number(e.target.value))} className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-medium outline-none focus:border-[#66a787]">{[7, 30, 90, 180, 365].map((n) => <option key={n} value={n}>{n} days</option>)}</select>; }
function PageIntro({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) { return <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-[22px] font-semibold tracking-[-.04em]">{title}</h1><p className="mt-1 text-xs text-[var(--muted)]">{subtitle}</p></div>{action}</div>; }
function InfoCard({ label, value, note, icon: Icon }: { label: string; value: string; note: string; icon: LucideIcon }) { return <div className="card soft-shadow p-4"><div className="flex items-center justify-between"><span className="text-[10px] font-medium text-[var(--muted)]">{label}</span><Icon size={15} className="text-[#53816a]" /></div><div className="mt-2 text-sm font-semibold">{value}</div><div className="mt-1 text-[10px] text-[var(--muted)]">{note}</div></div>; }
function ModelPill({ model }: { model: string }) { return <span className="inline-flex items-center gap-1.5 rounded-full bg-[#edf3fc] px-2.5 py-1 text-[10px] font-semibold text-[#4d6a9b]"><Sparkles size={11} />{model}</span>; }
function RiskBadge({ value }: { value: string }) { return <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase ${value === "low" ? "bg-[#edf6ef] text-[#34724e]" : value === "high" ? "bg-[#fff0ee] text-[#b94b42]" : "bg-[#fff5e7] text-[#98703c]"}`}>{value}</span>; }
function Severity({ value }: { value: string }) { return <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${value === "critical" ? "bg-[#fff0ee] text-[#b6493f]" : value === "warning" ? "bg-[#fff5e7] text-[#9b7139]" : value === "positive" ? "bg-[#edf6ef] text-[#34724e]" : "bg-[#eff3fa] text-[#6079a5]"}`}>{value}</span>; }
function InsightRow({ item }: { item: Insight }) { return <div className="flex gap-3 rounded-lg bg-[var(--background)] p-3.5"><span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${item.severity === "critical" ? "bg-[#fff0ee] text-[#bd4c42]" : item.severity === "warning" ? "bg-[#fff4e4] text-[#a87234]" : item.severity === "positive" ? "bg-[#eaf5ee] text-[#177451]" : "bg-[#eff3fa] text-[#6079a5]"}`}><Lightbulb size={14} /></span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="text-xs font-semibold">{item.title}</span><Severity value={item.severity} /></div><p className="mt-1 text-[11px] leading-4 text-[var(--muted)]">{item.description}</p><p className="mt-1.5 text-[10px] leading-4 text-[#527960]">{item.recommended_action}</p></div></div>; }
function EmptyState({ title, subtitle, compact = false }: { title: string; subtitle: string; compact?: boolean }) { return <div className={`flex flex-col items-center justify-center text-center ${compact ? "py-3" : "min-h-[180px] py-6"}`}><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#edf5ef] text-[#518067]"><FileText size={16} /></div><div className="mt-2 text-xs font-semibold">{title}</div><p className="mt-1 max-w-sm text-[10px] leading-4 text-[var(--muted)]">{subtitle}</p></div>; }
function LoadingCards() { return <div className="grid gap-4"><div className="h-16 animate-pulse rounded-xl bg-[var(--line)]/60" /><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-[var(--line)]/60" />)}</div><div className="h-72 animate-pulse rounded-xl bg-[var(--line)]/60" /></div>; }
const tooltipStyle: React.CSSProperties = { borderRadius: 10, border: "1px solid var(--line)", background: "var(--surface)", boxShadow: "0 5px 16px rgba(0,0,0,.08)", fontSize: 11 };
