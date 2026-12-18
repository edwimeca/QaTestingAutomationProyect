import { test, expect } from '@playwright/test';

const pnrPaxNotCheckIn1 = "REF100";
const pnrPaxNotCheckIn2 = "REF300";
const pnrPaxAlreadyCheckIn1 = "REF200";
const surnamePaxNotCheckIn1 = "Passenger";
const surnamePaxNotCheckIn2 = "Smith";
const surnamePaxAlreadyCheckIn = "Gomez";
const wrongPnr = "REF101";
const wrongSurname = "Smith";


test.describe("Search Page Validation", () => {
    test("UI Validation", async ({ page }) => {
        await page.goto("/");
        await expect(page.getByText('EEMC Airline', { exact: true })).toBeVisible();
        await expect(page.getByRole('heading', { name: "Web check-in" })).toBeVisible();
        await expect(page.getByText('QA test data', { exact: true })).toBeVisible();
        await expect(page.getByRole('textbox', { name: 'Booking reference (PNR)', exact: true })).toBeVisible();
        await expect(page.getByRole('textbox', { name: 'Surname', exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeVisible();
        await expect(page.getByTestId("app-version")).toHaveText("v1.0.0-qa");
    });

    test("Search wrong PNR", async ({ page }) => {
        await page.goto('http://localhost:3000/');
        await page.getByRole('textbox', { name: 'Booking reference (PNR)' }).fill(wrongPnr);
        await page.getByRole('textbox', { name: 'Surname' }).fill(surnamePaxNotCheckIn1);
        await page.getByRole('button', { name: 'Search' }).click();
        await expect(page.getByRole('heading', { name: 'Passenger Not found', exact: true })).toBeVisible();
        await page.getByTestId('warning-close').click();
    });

    test("Search wrong Surname", async ({ page }) => {
        await page.goto('http://localhost:3000/');
        await page.getByRole('textbox', { name: 'Booking reference (PNR)' }).fill(pnrPaxNotCheckIn1);
        await page.getByRole('textbox', { name: 'Surname' }).fill(wrongSurname);
        await page.getByRole('button', { name: 'Search' }).click();
        await expect(page.getByRole('heading', { name: 'Passenger Not found', exact: true })).toBeVisible();
        await page.getByTestId('warning-close').click();
    });

    test("Search wrong PNR & Surname", async ({ page }) => {
        await page.goto('http://localhost:3000/');
        await page.getByRole('textbox', { name: 'Booking reference (PNR)' }).fill(wrongPnr);
        await page.getByRole('textbox', { name: 'Surname' }).fill(wrongSurname);
        await page.getByRole('button', { name: 'Search' }).click();
        await expect(page.getByRole('heading', { name: 'Passenger Not found', exact: true })).toBeVisible();
        await page.getByTestId('warning-close').click();
    });

    test("Search PAX AlreadyChek-in", async ({ page }) => {
        await page.goto('http://localhost:3000/');
        await page.getByRole('textbox', { name: 'Booking reference (PNR)' }).fill(pnrPaxAlreadyCheckIn1);
        await page.getByRole('textbox', { name: 'Surname' }).fill(surnamePaxAlreadyCheckIn);
        await page.getByRole('button', { name: 'Search' }).click();
        await expect(page.getByRole('heading', { name: 'Passenger already check-in', exact: true })).toBeVisible();
        await page.getByTestId('warning-close').click();
    });

    test("Search Pax Happy Path",async({page})=>{
        await page.goto('/');
        await page.getByRole('textbox', { name: 'Booking reference (PNR)' }).fill(pnrPaxNotCheckIn2);
        await page.getByRole('textbox', { name: 'Surname' }).fill(surnamePaxNotCheckIn2);
        await page.getByRole('button', { name: 'Search' }).click();
        await expect(page.getByRole('heading', { name: 'Seat selection & check-in',exact:true })).toBeVisible();
    })
        
})

