"""Run against a disposable, fully started web/API stack with Python Playwright installed."""

import argparse
import os
import secrets
import subprocess
import time
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright


def check_forecast_worker(page):
    statuses = []

    def track_status(response):
        if "/api/forecasts/tasks/" in response.url:
            statuses.append(response)

    page.on("response", track_status)
    try:
        train = page.get_by_role("button", name="Train & compare")
        with page.expect_response(lambda r: "/api/forecasts/train/async?" in r.url) as queued:
            train.click()
        assert queued.value.status == 202
        task_id = queued.value.json()["task_id"]
        expect(train).to_be_enabled(timeout=150_000)
        last = next((r for r in reversed(statuses) if r.url.endswith("/" + task_id)), None)
        assert last is not None, "The dashboard did not poll the queued forecast"
        completed = last.json()
        assert completed["status"] == "completed", completed["status"]
        horizon = int(page.get_by_label("Forecast horizon").input_value())
        for target in ("revenue", "expenses"):
            forecast = completed["result"][target]
            assert forecast["selected_model"] and len(forecast["predictions"]) == horizon
            expect(page.get_by_text("Selected: " + forecast["selected_model"], exact=True).first).to_be_visible()
    finally:
        page.remove_listener("response", track_status)


def journey(browser, base_url, width, height, restart_api=False, check_worker=False):
    context = browser.new_context(viewport={"width": width, "height": height}, accept_downloads=True)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("requestfailed", lambda request: errors.append(f"{request.failure} {request.url.split('?')[0]}")
            if request.failure and "ERR_ABORTED" not in request.failure else None)
    page.on("response", lambda response: errors.append(f"HTTP {response.status} {response.url.split('?')[0]}")
            if response.status >= 400 else None)
    key = secrets.token_hex(6)
    email, password = f"qa-{key}@example.com", secrets.token_urlsafe(24)
    business = f"QA Studio {key}"

    def open_menu():
        toggle = page.get_by_role("button", name="Open navigation")
        if toggle.is_visible():
            toggle.click()

    def visit(name):
        open_menu()
        page.get_by_role("navigation").get_by_role("button", name=name, exact=True).click()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), f"Overflow on {name} at {width}px"

    try:
        page.goto(base_url)
        page.get_by_role("button", name="Create an account", exact=True).click()
        page.get_by_label("Your name").fill("QA Owner")
        page.get_by_label("Business name").fill(business)
        page.get_by_label("Email address").fill(email)
        page.get_by_label("Password", exact=True).fill(password)
        page.get_by_label("Business currency").select_option("USD")
        page.get_by_role("button", name="Create account and workspace").click()
        expect(page.get_by_role("heading", name=business, exact=True)).to_be_visible(timeout=60000)

        visit("Transactions")
        statement = f"date,amount,type,category,description\n{date.today()},12.34,expense,Books,QA ledger import\n"
        page.locator('input[type="file"]').set_input_files({"name": "statement.csv", "mimeType": "text/csv",
                                                           "buffer": statement.encode()})
        page.get_by_role("button", name="Import valid rows").click()
        expect(page.get_by_role("status")).to_contain_text("1 imported")
        expect(page.get_by_role("cell", name="QA ledger import", exact=False).first).to_be_visible()
        visit("Business insights")
        page.get_by_label("Financial question").fill("How much did we spend this month?")
        page.get_by_role("button", name="Ask question", exact=True).click()
        expect(page.get_by_text("USD 12.34", exact=True)).to_be_visible()
        visit("Overview")
        expect(page.locator("svg.recharts-surface").first).to_be_visible()
        page.get_by_role("button", name="Category mix").click()
        expect(page.get_by_role("table", name="Expense categories")).to_contain_text("Books")
        if check_worker:
            visit("AI forecasting")
            check_forecast_worker(page)

        visit("Reports")
        with page.expect_download() as event:
            page.get_by_role("button", name="CSV transactions", exact=False).click()
        with TemporaryDirectory() as folder:
            target = Path(folder) / "report.csv"
            event.value.save_as(target)
            assert "QA ledger import" in target.read_text(encoding="utf-8-sig")
        visit("Settings")
        page.get_by_label("Display name").fill("QA Updated")
        page.get_by_role("button", name="Save profile").click()
        expect(page.get_by_text("Profile saved.", exact=True)).to_be_visible()
        open_menu()
        page.get_by_role("button", name="Sign out", exact=True).click()
        expect(page.get_by_role("heading", name="Welcome back")).to_be_visible()
        if restart_api:
            subprocess.run(["docker", "compose", "restart", "api"], check=True)
            for attempt in range(60):
                try:
                    port = int(os.environ.get("FINSIGHT_API_PORT", 8000))
                    with urlopen(f"http://127.0.0.1:{port}/health", timeout=3) as response:
                        if response.status == 200:
                            break
                except OSError:
                    if attempt == 59:
                        raise
                time.sleep(1)
        page.get_by_label("Email address").fill(email)
        page.get_by_label("Password", exact=True).fill(password)
        page.get_by_role("button", name="Sign in", exact=True).click()
        expect(page.get_by_role("heading", name=business, exact=True)).to_be_visible(timeout=60000)
        visit("Transactions")
        expect(page.get_by_role("cell", name="QA ledger import", exact=False).first).to_be_visible()
        visit("Settings")
        expect(page.get_by_label("Display name")).to_have_value("QA Updated")
        assert not errors, errors
        print(f"Passed authenticated browser journey at {width} x {height}")
    finally:
        context.close()


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--url", default="http://localhost:3000")
    args.add_argument("--restart-api", action="store_true", help="Restart the local disposable Compose API once")
    args.add_argument("--worker", action="store_true", help="Require completed Celery training through the dashboard")
    config = args.parse_args()
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch()
        for i, (w, h) in enumerate([(1440, 900), (768, 1024), (390, 844)]):
            journey(chromium, config.url, w, h, config.restart_api and i == 0, config.worker and i == 0)
        chromium.close()
