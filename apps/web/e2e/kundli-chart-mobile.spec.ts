import { expect, test, type Page } from "@playwright/test";

const crowdedHousePlacements = ["लग्न", "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"].map((id) => ({ id }));

function northIndianLayout() {
  return {
    ascendantSignIndex: 0,
    cells: Array.from({ length: 12 }, (_, index) => ({
      cellIndex: index,
      houseNumber: index + 1,
      signIndex: index,
      placements: index === 0 ? crowdedHousePlacements : [],
    })),
  };
}

function southIndianLayout() {
  const blankCells = new Set([5, 6, 9, 10]);
  const signCellIndexes = [1, 2, 3, 7, 11, 15, 14, 13, 12, 8, 4, 0];
  const signByCell = new Map(signCellIndexes.map((cellIndex, signIndex) => [cellIndex, signIndex]));
  return {
    ascendantSignIndex: 0,
    cells: Array.from({ length: 16 }, (_, cellIndex) => {
      if (blankCells.has(cellIndex)) {
        return { cellIndex, houseNumber: 0, signIndex: -1, placements: [] };
      }
      const signIndex = signByCell.get(cellIndex)!;
      return {
        cellIndex,
        houseNumber: signIndex + 1,
        signIndex,
        placements: signIndex === 0 ? crowdedHousePlacements : [],
      };
    }),
  };
}

async function mockKundliApis(page: Page) {
  await page.route("**/api/locations/birth/search**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        results: [{
          id: "visual-test-jaipur",
          displayLabel: "Jaipur, Jaipur, Rajasthan, India",
          localityName: "Jaipur",
          districtName: "Jaipur",
          stateProvinceName: "Rajasthan",
          countryName: "India",
          timeZone: "Asia/Kolkata",
        }],
      }),
    });
  });

  await page.route("**/api/customer/kundli/preview", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        kundli: {
          releaseStatus: "research_only",
          ascendant: {
            sign: { nameHi: "मेष", nameEn: "Aries" },
            longitudeDegrees: 12,
            degreesMinutesSeconds: { degrees: 12, minutes: 0, seconds: 0 },
            nakshatra: "अश्विनी",
            pada: 1,
            wholeSignHouse: 1,
          },
          planets: [],
          chartLayouts: {
            northIndian: northIndianLayout(),
            southIndian: southIndianLayout(),
          },
        },
      }),
    });
  });
}

async function openCalculatedChart(page: Page) {
  await mockKundliApis(page);
  await page.goto("/kundli");
  await page.getByLabel("जन्म स्थान खोजें").fill("Jaipur");
  await page.getByRole("button", { name: "स्थान खोजें" }).click();
  await page.getByRole("button", { name: "Jaipur, Jaipur, Rajasthan, India" }).click();
  await page.getByLabel("जन्म तारीख").fill("1990-05-20");
  await page.getByLabel("जन्म का स्थानीय समय").fill("14:35");
  await page.getByRole("button", { name: "कुंडली बनाएं" }).click();
  await expect(page.getByText("कुंडली परिणाम")).toBeVisible();
}

for (const width of [320, 360, 390]) {
  test.describe(`Kundli mobile layout at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 } });

    for (const style of [
      { value: "northIndian", label: "उत्तर भारतीय (भाव-आधारित)", chartName: /उत्तर भारतीय हीरे के आकार का बारह भाव कुंडली चार्ट/ },
      { value: "southIndian", label: "दक्षिण भारतीय (राशि-आधारित)", chartName: /दक्षिण भारतीय जन्म कुंडली/ },
    ]) {
      test(`${style.value} crowded chart keeps every placement visible without horizontal overflow`, async ({ page }, testInfo) => {
        await openCalculatedChart(page);
        if (style.value === "southIndian") {
          await page.getByLabel("चार्ट शैली").selectOption(style.value);
        }

        const chart = page.getByLabel(style.chartName);
        await expect(chart).toBeVisible();
        if (style.value === "northIndian") {
          const fullPlacementList = page.getByRole("region", { name: "ग्रहों की पूरी सूची" });
          await expect(fullPlacementList).toBeVisible();
          for (const planet of ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"]) {
            await expect(fullPlacementList).toContainText(planet);
          }
          await expect(chart).toContainText("10 स्थितियाँ");
          await page.getByLabel(/D1 उत्तर भारतीय जन्म कुंडली/).screenshot({ path: testInfo.outputPath("kundli-chart.png") });
        } else {
          for (const planet of ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"]) {
            await expect(chart).toContainText(planet);
          }
          await chart.screenshot({ path: testInfo.outputPath("kundli-chart.png") });
        }
        await expect.poll(async () => page.evaluate(() => ({
          viewport: document.documentElement.clientWidth,
          document: document.documentElement.scrollWidth,
          body: document.body.scrollWidth,
        }))).toEqual({
          viewport: width,
          document: width,
          body: width,
        });

        if (style.value === "northIndian") {
          const box = await chart.boundingBox();
          expect(box).not.toBeNull();
          expect(box!.width).toBeLessThanOrEqual(width - 36);
        } else {
          const cells = chart.locator(":scope > div");
          await expect(cells).toHaveCount(16);
          const firstCell = await cells.first().boundingBox();
          expect(firstCell).not.toBeNull();
          expect(firstCell!.width).toBeGreaterThan(0);
        }
      });
    }
  });
}
