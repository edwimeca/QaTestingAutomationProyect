import { test, expect } from '@playwright/test';

test.describe('EEMC Airline web check-in', () => {
  test('loads the app from the local server', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveTitle('Web Check-in · EEMC Airline');
    await expect(page.getByRole('heading', { name: 'Web check-in', level: 1 })).toBeVisible();
    await expect(page.getByTestId('app-version')).toHaveText('v1.0.0-qa');
  });

  test('completes the check-in happy path', async ({ page }) => {
    await page.goto('/');

    await page.getByLabel('Booking reference (PNR)').fill('REF100');
    await page.getByLabel('Surname').fill('Passenger');
    await page.getByRole('button', { name: 'Search', exact: true }).click();

    await expect(
      page.getByRole('heading', { name: 'Seat selection & check-in', level: 1 }),
    ).toBeVisible();
    await expect(page.getByTestId('passenger-name')).toHaveText('Alex Passenger');

    await page.getByLabel('Row', { exact: true }).selectOption('7');
    await page.getByLabel('Seat', { exact: true }).selectOption('C');
    await expect(page.getByTestId('assigned-seat')).toHaveText('7C');

    const checkInButton = page.getByTestId('checkin-submit');
    await expect(checkInButton).toBeDisabled();

    await page.getByLabel(/I accept the travel policies/i).check();
    await expect(checkInButton).toBeEnabled();
    await checkInButton.click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Check-in successful' })).toBeVisible();
    await expect(page.getByTestId('confirmed-seat')).toHaveText('7C');

    await page.getByRole('button', { name: 'Accept', exact: true }).click();

    await expect(page.getByRole('heading', { name: 'Web check-in', level: 1 })).toBeVisible();
    await expect(page.getByTestId('search-notice')).toContainText('Check-in complete');
  });
});
