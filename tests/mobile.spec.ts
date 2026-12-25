import { test, expect } from '@playwright/test'
test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })
test('mobile navigation and controls fit the viewport', async ({ page }) => {
  await page.goto('/')
  await page.getByText('Explore demo workspace').click()
  await expect(page.locator('.ticket').first()).toBeVisible()
  for (const [name, selector] of Object.entries({
    Overview: '.metrics',
    'My issues': '.issue-row',
    'All issues': '.issue-row',
    Projects: '.record',
    Activity: '.record',
    'Team members': '.record',
    Settings: 'form',
    'Kanban board': '.ticket',
  })) {
    await page.getByLabel('Toggle navigation').click()
    await page.locator('nav a').getByText(name, { exact: true }).first().click()
    await expect(page.locator('.content ' + selector).first()).toBeVisible()
    await expect(page).toHaveTitle(name + ' · DevTrack')
    expect(
      await page.locator('.content').evaluate((el) => el.scrollWidth - el.clientWidth),
      name,
    ).toBeLessThanOrEqual(1)
  }
  await page.getByLabel('Create issue').click()
  await expect(page.getByRole('dialog').getByLabel('Title')).toBeVisible()
  expect(
    await page.locator('dialog').evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1)
})
