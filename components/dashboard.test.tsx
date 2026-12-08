import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Dashboard from "./dashboard";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("FinSight sign in", () => {
  it("offers demo access and an account creation path", () => {
    render(<Dashboard />);
    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toHaveValue("");
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(screen.getByRole("button", { name: /Explore the demo workspace/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    expect(screen.getByRole("heading", { name: "Create your workspace" })).toBeInTheDocument();
    expect(screen.getByLabelText("Business name")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create account and workspace" })).toBeInTheDocument();
  });

  it("retains a restored session during a temporary API outage", async () => {
    localStorage.setItem("finsight-token", "test-token");
    localStorage.setItem("finsight-business", "1");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 503 })));
    render(<Dashboard />);
    expect(await screen.findByRole("alert")).toHaveTextContent("503");
    expect(localStorage.getItem("finsight-token")).toBe("test-token");
  });

  it("clears both session keys when authentication has expired", async () => {
    localStorage.setItem("finsight-token", "expired");
    localStorage.setItem("finsight-business", "1");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 401 })));
    render(<Dashboard />);
    await waitFor(() => expect(localStorage.getItem("finsight-token")).toBeNull());
    expect(localStorage.getItem("finsight-business")).toBeNull();
    expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
  });

  it("loads the authenticated workspace and opens accounts and invoices", async () => {
    localStorage.setItem("finsight-token", "test-token");
    localStorage.setItem("finsight-business", "1");
    const overview = {
      business: { id: 1, name: "Test business", currency: "INR", is_demo: false, opening_cash: "1000", minimum_reserve: "100" },
      period: { months: 6, start: "2026-06-01", end: "2026-11-02" },
      kpis: { revenue: 0, expenses: 0, net_cash_flow: 0, current_cash: 1000, profit_margin_pct: null, cash_margin_pct: null, cash_runway_days: null, monthly_revenue_growth_pct: 0, monthly_expense_growth_pct: 0, expense_to_revenue_pct: 0, accounts_receivable: 0, accounts_payable: 0, working_capital: 1000, average_monthly_burn: 0 },
      monthly: [], expense_categories: [], revenue_categories: [{ category: "Service Revenue", amount: 75, share_pct: 75 }, { category: "Sales Revenue", amount: 25, share_pct: 25 }], recent_transactions: [], upcoming_obligations: [], insights: [],
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost").pathname;
      const body = path === "/api/auth/me" ? { id: 1, name: "Test Owner", email: "test@example.com" }
        : path === "/api/businesses" ? [{ id: 1, name: "Test business", currency: "INR", opening_cash: "1000", minimum_reserve: "100", is_demo: false }]
        : path === "/api/analytics/overview" ? overview
        : path === "/api/accounts" ? []
        : path === "/api/invoices" ? { items: [], total: 0, page: 1, limit: 100, pages: 0 }
        : path === "/api/transactions" ? { items: [], total: 0, page: 1, limit: 100, pages: 0 }
        : [];
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<Dashboard />);
    expect(await screen.findByText("No revenue in period")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Category mix" }));
    expect(screen.getByRole("table", { name: "Revenue categories" })).toHaveTextContent("Service Revenue");
    expect(screen.getByText("75.0%")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cash forecast" }));
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/api/analytics/cash-flow?horizon="), expect.any(Object));
    fireEvent.click(screen.getByRole("button", { name: "Accounts & invoices" }));
    expect(await screen.findByText("No accounts yet. Add one to track balances by bank, cash, card, or wallet.")).toBeInTheDocument();
    expect(screen.getByText("No invoices yet. Add a customer receivable or a supplier bill to start managing working capital.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/api/accounts"), expect.any(Object));
  });

  it("discards a delayed overview after switching businesses", async () => {
    localStorage.setItem("finsight-token", "test-token");
    localStorage.setItem("finsight-business", "1");
    const businesses = [{ id: 1, name: "First shop" }, { id: 2, name: "Second shop" }].map(b => ({
      ...b, currency: "USD", opening_cash: "0", minimum_reserve: "0", is_demo: false,
    }));
    const overview = (i: number) => ({ business: businesses[i], period: {}, kpis: {}, monthly: [],
      expense_categories: [], recent_transactions: [], upcoming_obligations: [], insights: [],
    });
    let finishFirst!: (value: Response) => void;
    const delayed = new Promise<Response>(resolve => { finishFirst = resolve; });
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input), "http://localhost").pathname;
      if (path === "/api/analytics/overview" && new Headers(init?.headers).get("X-Business-Id") === "1") return delayed;
      const body = path === "/api/businesses" ? businesses : path === "/api/auth/me" ? { id: 1, name: "Owner" }
        : path === "/api/analytics/overview" ? overview(1) : [];
      return Response.json(body);
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<Dashboard />);
    await screen.findByRole("option", { name: "Second shop" });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/api/analytics/overview"), expect.any(Object)));
    fireEvent.change(screen.getByLabelText("Active workspace"), { target: { value: "2" } });
    await screen.findByRole("heading", { name: /Second shop/ });
    await act(async () => { finishFirst(Response.json(overview(0))); });
    expect(screen.queryByRole("heading", { name: /First shop/ })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Second shop/ })).toBeInTheDocument();
  });

  it("applies transaction date filters to the backend query", async () => {
    localStorage.setItem("finsight-token", "test-token");
    localStorage.setItem("finsight-business", "1");
    const overview = {
      business: { id: 1, name: "Test business", currency: "INR", is_demo: false, opening_cash: "1000", minimum_reserve: "100" },
      period: { months: 6, start: "2026-06-01", end: "2026-11-02" },
      kpis: { revenue: 0, expenses: 0, net_cash_flow: 0, current_cash: 1000, profit_margin_pct: null, cash_margin_pct: null, cash_runway_days: null, monthly_revenue_growth_pct: 0, monthly_expense_growth_pct: 0, expense_to_revenue_pct: 0, accounts_receivable: 0, accounts_payable: 0, working_capital: 1000, average_monthly_burn: 0 },
      monthly: [], expense_categories: [], recent_transactions: [], upcoming_obligations: [], insights: [],
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input), "http://localhost");
      const body = path.pathname === "/api/auth/me" ? { id: 1, name: "Test Owner", email: "test@example.com" }
        : path.pathname === "/api/businesses" ? [{ id: 1, name: "Test business", currency: "INR", opening_cash: "1000", minimum_reserve: "100", is_demo: false }]
        : path.pathname === "/api/analytics/overview" ? overview
        : path.pathname === "/api/transactions" ? { items: [], total: 0, page: 1, limit: 100, pages: 0 }
        : [];
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<Dashboard />);
    fireEvent.click(await screen.findByRole("button", { name: "Transactions" }));
    fireEvent.change(await screen.findByLabelText("Start date"), { target: { value: "2026-10-01" } });
    fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-10-31" } });

    await screen.findByText("Transactions", { selector: "h1" });
    await vi.waitFor(() => {
      const transactionRequests = fetchMock.mock.calls
        .map(([input]) => new URL(String(input), "http://localhost"))
        .filter((url) => url.pathname === "/api/transactions");
      expect(transactionRequests.some((url) => url.searchParams.get("start") === "2026-10-01" && url.searchParams.get("end") === "2026-10-31")).toBe(true);
    });
  });
});
