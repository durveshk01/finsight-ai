import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ProfileForm, WorkspaceQuestion } from "./workspace-question";

afterEach(cleanup);

it("submits a suggested ledger question and renders the server's currency and period", async () => {
  const api = vi.fn().mockResolvedValue({ message: "Calculated from completed workspace transactions.",
    currency: "EUR", start: "2026-03-01", end: "2026-03-15", figures: [{ label: "Revenue", amount: "2.50", previous_amount: null }] });
  render(<WorkspaceQuestion api={api} />);
  fireEvent.click(screen.getByRole("button", { name: "Summarize cash flow this month" }));
  expect(await screen.findByText("EUR 2.50")).toBeInTheDocument();
  expect(screen.getByText("2026-03-01 – 2026-03-15")).toBeInTheDocument();
  expect(api).toHaveBeenCalledWith("/api/assistant/query", { method: "POST", body: JSON.stringify({ text: "Summarize cash flow this month" }) });
});

it("displays an API failure and allows the question to be retried", async () => {
  const api = vi.fn().mockRejectedValue(new Error("Financial API unavailable"));
  render(<WorkspaceQuestion api={api} />);
  fireEvent.click(screen.getByRole("button", { name: "Largest expense last month" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Financial API unavailable");
  expect(screen.getByRole("button", { name: "Ask question" })).toBeEnabled();
});

it("updates the profile only after a successful API response", async () => {
  const saved = vi.fn();
  const api = vi.fn().mockRejectedValueOnce(new Error("Could not save")).mockResolvedValueOnce({ name: "Taylor Smith" });
  render(<ProfileForm name="Taylor" email="qa@example.com" api={api} onSaved={saved} />);
  fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "Taylor Smith" } });
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  expect(await screen.findByText("Could not save")).toBeInTheDocument();
  expect(saved).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Save profile" }));
  expect(await screen.findByText("Profile saved.")).toBeInTheDocument();
  expect(saved).toHaveBeenCalledWith("Taylor Smith");
});
