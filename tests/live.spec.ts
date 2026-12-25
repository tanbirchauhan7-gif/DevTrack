import { test, expect } from '@playwright/test'
test('another browser tab sees a committed move and rollback restores the previous lane', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.getByText('Explore demo workspace').click()
  const source = page.locator('[data-column="TODO"] .ticket').first()
  await expect(source).toBeVisible()
  const spectator = await context.newPage()
  await spectator.goto('/board')
  await expect(spectator.locator('[data-column="TODO"]')).toContainText('DEV-105')
  await source.focus()
  await page.keyboard.press('Alt+ArrowRight')
  await expect(spectator.locator('[data-column="IN_PROGRESS"]')).toContainText('DEV-105')
  await page.route('**/move', (route) =>
    route.fulfill({ status: 409, json: { message: 'Destination changed' } }),
  )
  const moved = page.locator('[data-column="IN_PROGRESS"] .ticket').filter({ hasText: 'DEV-105' })
  await expect(moved).toHaveAttribute('aria-keyshortcuts', /Alt/)
  await moved.focus()
  await page.keyboard.press('Alt+ArrowRight')
  await expect(page.getByRole('alert')).toContainText('Destination changed')
  await expect(moved).toBeVisible()
  await spectator.close()
})
test('filters preserve the selected priority between board and list', async ({ page }) => {
  await page.goto('/')
  await page.getByText('Explore demo workspace').click()
  await page.getByRole('button', { name: 'Filter', exact: true }).click()
  await page.getByLabel('Priority', { exact: true }).selectOption('URGENT')
  await expect(page.locator('.ticket')).toHaveCount(2)
  await page.getByText('List', { exact: true }).click()
  await expect(page.locator('.issue-row')).toHaveCount(2)
  await page.getByPlaceholder('Search issues…').fill('DEV-105')
  await expect(page.locator('.issue-row')).toHaveCount(1)
  await page.locator('.issue-row').click()
  await page
    .getByLabel('Blocked by')
    .selectOption({ label: 'DEV-101 Add keyboard shortcuts to command menu' })
  await expect(page.locator('.relations > div')).toContainText('DEV-101')
  await page.locator('.relations > div button').filter({ hasText: 'DEV-101' }).first().click()
  await expect(page.locator('.detail h1')).toContainText('keyboard')
  await page.getByLabel('Blocked by').selectOption({ label: 'DEV-105 Fix layout shift on page load' })
  await expect(page.getByRole('alert')).toContainText('Circular dependency')
})
