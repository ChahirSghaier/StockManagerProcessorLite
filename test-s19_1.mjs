export default async function run(page, ui) {
  // Set local config + auth in localStorage BEFORE loading the app
  const localConfig = {
    server: { host: '127.0.0.1', port: 8080, secure: false },
    pack: '',
    enabledModules: [],
    configuredAt: new Date().toISOString(),
    country: 'TN',
    currency: 'TND',
    language: 'fr',
    vatRate: 19
  };

  // Login via evaluate (fetch inside browser context)
  const loginResult = await page.evaluate(async (cfg) => {
    const lr = await fetch('http://127.0.0.1:8080/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'Admin@123' })
    });
    if (lr.status !== 200) return { error: lr.status };
    const data = await lr.json();
    localStorage.setItem('smp.local.config.v1', JSON.stringify(cfg));
    localStorage.setItem('smp.auth.token.v1', data.token);
    localStorage.setItem('smp.auth.user.v1', JSON.stringify(data.user));
    localStorage.setItem('machine_id', 'browser-test-machine');
    return { ok: true };
  }, localConfig);

  if (loginResult.error) return { error: 'Login failed: ' + loginResult.error };

  // Load root — Angular bootstraps, guards should pass
  await page.goto('http://localhost:4200/');
  await page.waitForTimeout(4000);

  const url1 = page.url();
  const snap1 = await ui.snapshot();

  // If we see "Continuer" button, click it
  const contBtn = snap1.match(/@e\d+ button "([^"]*[Cc]ontinuer[^"]*)"/i) 
    || snap1.match(/@e\d+ button "([^"]*Continuer[^"]*)"/i);
  
  if (contBtn) {
    const btnId = contBtn[0].match(/@e(\d+)/)[1];
    await page.click(`[data-testid]`, { timeout: 2000 }).catch(() => {});
    // Try clicking by text
    await page.getByText('Continuer').first().click({ timeout: 5000 }).catch(async () => {
      // Fallback: use evaluate to click
      await page.evaluate(() => {
        const btns = document.querySelectorAll('button');
        for (const b of btns) {
          if (b.textContent?.includes('Continuer') || b.textContent?.includes('Continue')) {
            b.click();
            return;
          }
        }
      });
    });
    await page.waitForTimeout(4000);
  } else {
    // Try clicking "Continuer vers l'application" or similar
    await page.evaluate(() => {
      const btns = document.querySelectorAll('button');
      for (const b of btns) {
        const txt = b.textContent?.toLowerCase() || '';
        if (txt.includes('continuer') || txt.includes('continue') || txt.includes('dashboard')) {
          b.click();
          return;
        }
      }
    });
    await page.waitForTimeout(4000);
  }

  const url2 = page.url();
  const snap2 = await ui.snapshot();
  const pageText = await page.evaluate(() => document.body.innerText.substring(0, 2000));

  return { url: url2, pageText, snapshot: snap2.substring(0, 3000) };
}
