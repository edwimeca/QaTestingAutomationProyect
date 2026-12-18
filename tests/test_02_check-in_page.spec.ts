import { test, expect } from '@playwright/test'

const pnrPaxNotCheckIn = "REF100";
const surnamePaxNotCheckIn = "Passenger";

test.describe("Check-in Page Validation", () => {
    test("UI Validation", async ({ page }) => {
        await page.goto('/');
        await page.getByRole('textbox', { name: 'Booking reference (PNR)' }).fill(pnrPaxNotCheckIn);
        await page.getByRole('textbox', { name: 'Surname' }).fill(surnamePaxNotCheckIn);
        await page.getByRole('button', { name: 'Search' }).click();
        await expect(page.getByRole('heading', { name: 'Seat selection & check-in', exact: true })).toBeVisible();
        await expect(page.getByText('Web Check-in', {exact:true})).toBeVisible();
        await expect(page.getByText('Session status')).toBeVisible;
        await expect(page.getByTestId('passenger-name')).toContainText(surnamePaxNotCheckIn);
        await expect(page.getByText('Passenger & flight')).toBeVisible();
        await expect(page.getByText('Eligible to check in')).toBeVisible();
        await expect(page.getByText(pnrPaxNotCheckIn)).toBeVisible();
        await expect(page.getByRole('button', { name: 'Check-in' })).toBeDisabled();
    });

    test("Check-in Happy Path without selecting Seat",async ({page})=>{
        await page.goto('/');
        await page.getByRole('textbox', { name: 'Booking reference (PNR)' }).fill(pnrPaxNotCheckIn);
        await page.getByRole('textbox', { name: 'Surname' }).fill(surnamePaxNotCheckIn);
        await page.getByRole('button', { name: 'Search' }).click();
        await page.getByRole('checkbox', { name: 'I accept the travel policies' }).check();
        await page.getByRole('button', { name: 'Check-in' }).click();
        await expect(page.getByRole('heading', { name: 'Check-in successful' })).toBeVisible();
        await expect(page.getByTestId('confirmed-seat')).toBeVisible();
        //await page.getByTestId('app-modal').getByText('Alex Passenger').click();
        await expect(page.getByTestId('app-modal').getByText(pnrPaxNotCheckIn)).toBeVisible();
        await expect(page.getByTestId('app-modal').getByText('Personal item only')).toBeVisible();
        await page.getByTestId('confirm-accept').click();
    })
})