import { expect, test, type Browser, type Page } from '@playwright/test';

async function logIn(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('certtrack-demo');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Green Office Standard' })).toBeVisible();
  return page;
}

test('a member submits evidence and a reviewer approves it', async ({ browser }) => {
  const member = await logIn(browser, 'member@certtrack.dev');
  await member.getByRole('link', { name: 'Requirements' }).click();
  await member.getByLabel('Status').selectOption('NOT_STARTED');
  await member.getByRole('link', { name: /EN-3/ }).click();

  await member
    .getByLabel('What does this evidence show?')
    .fill('Lighting inventory from facilities.');
  await member.getByLabel('Files').setInputFiles({
    name: 'lighting-inventory.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 e2e'),
  });
  await member.getByRole('button', { name: 'Submit for review' }).click();
  await expect(member.getByText('Waiting for review')).toBeVisible();
  await expect(member.getByRole('link', { name: /lighting-inventory\.pdf/ })).toBeVisible();

  const reviewer = await logIn(browser, 'reviewer@certtrack.dev');
  await expect(reviewer.getByText(/submissions are waiting for review/)).toBeVisible();
  await reviewer.getByRole('link', { name: 'Review queue' }).click();
  await reviewer.getByRole('link', { name: /EN-3/ }).click();

  // A change request needs a comment; approving doesn't.
  await reviewer.getByRole('button', { name: 'Request changes' }).click();
  await expect(reviewer.getByText('Explain what needs to change')).toBeVisible();
  await reviewer.getByRole('button', { name: 'Approve' }).click();
  await expect(reviewer.getByText('Maks Petrenko approved')).toBeVisible();

  await reviewer.getByRole('link', { name: 'Dashboard' }).click();
  await expect(reviewer.getByText('3 of 15 requirements approved')).toBeVisible();

  await member.reload();
  await expect(member.getByText('Approved', { exact: true }).first()).toBeVisible();
});

test('a logged-out visitor goes back to the page they asked for after logging in', async ({
  page,
}) => {
  await page.goto('/review');
  await expect(page).toHaveURL(/\/login\?next=%2Freview/);

  await page.getByLabel('Email').fill('reviewer@certtrack.dev');
  await page.getByLabel('Password').fill('certtrack-demo');
  await page.getByRole('button', { name: 'Log in' }).click();

  await expect(page.getByRole('heading', { name: 'Review queue' })).toBeVisible();
});

test('logging out goes to the login page without errors', async ({ browser }) => {
  const page = await logIn(browser, 'member@certtrack.dev');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));

  await page.getByRole('button', { name: 'Log out' }).click();

  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  expect(errors).toEqual([]);
});
