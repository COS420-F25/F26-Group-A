// Takes screenshots of the hours request demo page.
// Start the app first (npm run dev), then: node scripts/screenshot-hours-request.mjs [baseUrl]
import { chromium } from "@playwright/test";

const baseUrl = process.argv[2] ?? "http://localhost:4321";
const out = "docs/screenshots/hours-request";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, colorScheme: "light" });

await page.goto(`${baseUrl}/hours-request-demo`);
await page.getByRole("heading", { name: "Can you add an hour or two?" }).waitFor();
await page.screenshot({ path: `${out}/1-request.png` });

await page.getByRole("button", { name: 'Add these hours as "If needed"' }).click();
await page.getByText("Thanks. Your instructor has your answer.").waitFor();
await page.screenshot({ path: `${out}/2-after-adding-hours.png` });

await page.goto(`${baseUrl}/hours-request-demo?survey=closed`);
await page.getByRole("heading", { name: "Can you add an hour or two?" }).waitFor();
await page.screenshot({ path: `${out}/3-survey-closed.png` });

await browser.close();
console.log(`Saved 3 screenshots to ${out}`);
