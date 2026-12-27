import { test, expect } from '@playwright/test';
import { FAN, loginViaUi } from './helpers';

test('offline scorecard retains tables, indicates stale data and reconnects', async ({page, context})=>{
  await page.goto('/');
  await page.evaluate(async()=>{await navigator.serviceWorker.ready});
  const session = await context.newCDPSession(page);
  const issues = await session.send('Page.getInstallabilityErrors');
  expect(issues.installabilityErrors).toEqual([]);
  await page.goto('/matches/demo/scorecard');
  await expect(page.locator('table').first()).toBeVisible();
  await page.waitForFunction(async()=>!!(await caches.match(location.href)));
  await page.waitForTimeout(1500);
  const saved = await page.evaluate(()=>JSON.parse(localStorage.getItem('krikbuzz:offline:match:demo') ?? '{}').lastSeq);
  expect(saved).toBeGreaterThan(0);
  await context.setOffline(true);
  try {
    await page.reload({waitUntil:'domcontentloaded'});
    await expect(page.locator('table').first()).toBeVisible();
    await expect(page.getByText(/(Offline|Reconnecting) .*showing last saved score/i).first()).toBeVisible();
  } finally {await context.setOffline(false);}
  await page.waitForFunction(seq => JSON.parse(localStorage.getItem('krikbuzz:offline:match:demo') ?? '{}').lastSeq > seq, saved, {timeout:20000});
  await expect(page.getByText(/(Offline|Reconnecting) .*showing last saved score/i)).toHaveCount(0);
  await expect(page.locator('table').first()).toBeVisible();
});

test('speech permission denial keeps text Ask usable', async ({page})=>{
  await page.addInitScript(()=>{
    class Denied {
      onerror?: (e:{error:string})=>void;
      start(){this.onerror?.({error:'not-allowed'});}
    }
    Object.assign(window,{SpeechRecognition:Denied,webkitSpeechRecognition:Denied});
  });
  await loginViaUi(page,FAN.email,FAN.password);
  await page.goto('/matches/demo/ask');
  await page.getByRole('button',{name:'Ask with your voice'}).click();
  await expect(page.getByText('Microphone permission was denied.')).toBeVisible();
  await page.getByLabel('Ask a question about this match').fill('What is the score?');
  await page.getByRole('button',{name:'Ask',exact:true}).click();
  await expect(page.getByText(/Innings: [12], score/)).toBeVisible({timeout:45000});
});
