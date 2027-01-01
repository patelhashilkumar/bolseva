import { expect, test } from "@playwright/test";

test("a typed call ends in a booking, on a small phone", async ({ page }) => {
	await page.goto("/");
	await page.getByRole("radiogroup").getByText("English").click();
	await page.getByRole("button", { name: "Type instead" }).click();
	const line = page.getByLabel("Type to the assistant");
	const captions = page.getByRole("list", { name: "Captions" });
	await expect(captions).toContainText("an AI assistant");
	const say = async (text: string, reply: string | RegExp) => {
		await line.fill(text);
		await line.press("Enter");
		await expect(captions.getByRole("listitem").last()).toContainText(reply, { timeout: 15_000 });
	};
	await say("<b>haircut</b>", "Which day");
	expect(await captions.locator("b").count()).toBe(0);
	await say("day after tomorrow", /free|closed/);
	if (await captions.getByText("closed on Mondays").count()) await say("Tuesday", "free");
	await say("the first one", "Shall I book it?");
	await say("yes", "Your booking is done");
	await expect(page.getByRole("region", { name: "Your booking" })).toContainText("Booking number");
	await say("cancel", "Shall I cancel");
	await say("yes", "cancelled");
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
	);
	expect(overflow).toBe(0);
});

test("the sample call plays with captions when speech is used up", async ({ page }) => {
	await page.route("**/api/call", (route) =>
		route.fulfill({
			status: 429,
			json: { error: "limit", message: "The demo has had all its calls for today." },
		}),
	);
	await page.goto("/");
	await page.getByRole("button", { name: "Type instead" }).click();
	await expect(page.getByRole("status")).toContainText("You can still hear the sample call");
	await page.getByRole("button", { name: "Hear a sample call" }).click();
	await expect(page.getByRole("list", { name: "Captions" })).toContainText("મારે વાળ કપાવવા છે", {
		timeout: 30_000,
	});
});

test("the call stays in reach when a phone is turned", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/");
	await expect(page.locator("#speak")).toBeVisible({ timeout: 15_000 });
	await page.setViewportSize({ width: 844, height: 390 });
	const isInside = () =>
		page.evaluate(() => {
			const hero = document.querySelector(".hero")?.getBoundingClientRect();
			const button = document.querySelector("#speak")?.getBoundingClientRect();
			return Boolean(hero && button && button.top > hero.top && button.bottom < hero.bottom);
		});
	await expect.poll(isInside).toBe(true);
});

test("every heading can be read after scrolling to it, and nothing breaks on the way", async ({
	page,
}) => {
	const errors: Array<string> = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.goto("/");
	const headings = page.locator("main h2:visible");
	for (let i = 0; i < (await headings.count()); i += 1) {
		const heading = headings.nth(i);
		await heading.evaluate((box) => box.scrollIntoView({ block: "center", behavior: "instant" }));
		const faintest = () =>
			heading.evaluate((box) => {
				let least = 1;
				for (const part of [box, ...box.querySelectorAll("*")]) {
					const { opacity, scale, transform } = getComputedStyle(part);
					least = Math.min(least, Number(opacity));
					if (scale === "0" || /^matrix\(0, 0, 0, 0/.test(transform)) least = 0;
				}
				return least;
			});
		await expect.poll(faintest, { timeout: 6000 }).toBeGreaterThan(0.95);
	}
	expect(errors).toEqual([]);
});

test("the booking card fills in during the sample call", async ({ page }) => {
	await page.goto("/");
	await page.getByRole("radiogroup").getByText("English").click();
	await page.getByRole("button", { name: "Hear a sample call" }).click();
	const card = page.getByRole("region", { name: "Your booking" });
	await expect(card).toContainText("Haircut", { timeout: 25_000 });
	await expect(card).not.toContainText("Booked");
});

test("a refused microphone after the call has ended changes nothing", async ({ page }) => {
	let calls = 0;
	await page.route("**/api/call", (route) => {
		calls += 1;
		return route.abort();
	});
	await page.addInitScript(() => {
		navigator.mediaDevices.getUserMedia = () =>
			new Promise((_, refuse) => {
				Object.assign(window, { refuse });
			});
	});
	await page.goto("/");
	await page.locator("#speak").click();
	await page.locator("#end").click();
	await page.evaluate(() =>
		(window as unknown as { refuse: (why: Error) => void }).refuse(new Error("no")),
	);
	await page.waitForTimeout(300);
	await expect(page.locator("#speak")).toBeVisible();
	await expect(page.locator("#type")).toBeHidden();
	expect(calls).toBe(0);
});
