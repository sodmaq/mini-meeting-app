import { test, expect } from '@playwright/test';

test('two independent browser contexts reach a connected WebRTC call', async ({ browser }) => {
  const host = await (await browser.newContext({ permissions: ['camera', 'microphone'] })).newPage();
  await host.goto('/');
  await host.getByLabel('Your name').fill('Host');
  await host.getByRole('button', { name: 'Create meeting' }).click();
  await expect(host).toHaveURL(/\/room\/[a-z]{3}-[a-z]{4}-[a-z]{3}$/);
  await expect(host.getByRole('status').filter({ hasText: 'Waiting for participant' })).toBeVisible();

  const guest = await (await browser.newContext({ permissions: ['camera', 'microphone'] })).newPage();
  await guest.goto(host.url());
  await guest.getByLabel('Your name').fill('Guest');
  await guest.getByRole('button', { name: 'Continue' }).click();

  for (const page of [host, guest]) {
    await expect(page.getByRole('status').filter({ hasText: 'Connected' })).toBeVisible({ timeout: 30000 });
    // Remote <video> is actually receiving frames
    await expect.poll(() => page.evaluate(() => document.querySelector('[data-testid="tile-remote"] video')?.videoWidth ?? 0)).toBeGreaterThan(0);
  }

  // Third participant is rejected
  const third = await (await browser.newContext({ permissions: ['camera', 'microphone'] })).newPage();
  await third.goto(host.url());
  await expect(third.getByText('This meeting is full')).toBeVisible();

  await guest.getByLabel('Leave meeting').click();
  await expect(host.getByRole('status').filter({ hasText: 'Waiting for participant' })).toBeVisible();
});
