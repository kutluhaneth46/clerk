// Headless Hugging Face sign-in through Agent Vault. Never prints a password or API key.
import { writeFileSync } from "node:fs";
import { chromium, tokensForUrl } from "@agentvault/playwright";

process.env.SELF_AGENT_PAY_API_KEY = process.env.AGENTVAULT_API_KEY;
process.env.SELF_AGENT_PAY_PROXY_URL ??= "wss://proxy.agentvault.io/v1";
process.env.SELF_AGENT_PAY_API_URL ??= "https://api.agentvault.io";

const SHOT_DIR = "/workspace/clerk-notes/shots";
const EVIDENCE = "/workspace/clerk-notes/evidence/huggingface-signin.json";

function assertToken(value: string, kind: string) {
  if (!value.startsWith("av_")) throw new Error(`${kind} is not a mock token, refusing to fill`);
}

async function saveShot(page: any, name: string) {
  const shot = await page.screenshot({ fullPage: true, timeout: 30_000 });
  const path = `${SHOT_DIR}/${name}.png`;
  writeFileSync(path, shot);
  console.log("screenshot", name, "redaction", shot.redaction, "bytes", shot.byteLength, "reason", shot.reason ?? "");
  return { path, redaction: shot.redaction, bytes: shot.byteLength };
}

const catalog = await tokensForUrl("https://huggingface.co/login");
const login = catalog.logins.find((l) => l.website === "huggingface.co") ?? catalog.logins[0];
if (!login) throw new Error("no huggingface login visible to this key");
if (!login.tokens.username || !login.tokens.password) throw new Error("login is missing username or password token");
assertToken(login.tokens.username, "username");
assertToken(login.tokens.password, "password");
console.log("using login", { label: login.label, website: login.website, hasTotp: !!login.hasTotp, hasEmail: !!login.hasEmail, hasUsername: !!login.hasUsername });

const browser = await chromium.launch({ tunnel: false });
const page = await browser.newPage();
try {
  const nav = await page.goto("https://huggingface.co/login", { waitUntil: "domcontentloaded", timeout: 60_000 });
  console.log("arrived", nav.url, "sameDocument", nav.sameDocument);
  await page.waitForSelector('input[name="username"], input[type="password"]', { state: "visible", timeout: 30_000 });

  // Cookie banners are common and sit over the form.
  for (const sel of [
    'button:has-text("Accept")',
    'button:has-text("Accept all")',
    'button:has-text("I accept")',
    '[data-testid="cookie-banner"] button',
  ]) {
    try {
      await page.waitForSelector(sel, { state: "visible", timeout: 2000 });
      await page.click(sel);
      console.log("clicked cookie control", sel);
      break;
    } catch {
      // no banner with this selector
    }
  }

  const before = await saveShot(page, "hf-login-before");
  const pre = await page.observe();
  console.log("observe before fill", { reason: pre.reason, passwordField: pre.passwordField, identifierField: pre.identifierField, signInPrompt: pre.signInPrompt, accountControl: pre.accountControl, error: pre.error, errorText: pre.errorText });

  const userField = 'input[name="username"]';
  await page.waitForSelector(userField, { state: "visible", timeout: 15_000 });
  await page.fill(userField, login.tokens.username);
  console.log("filled username token");

  let twoStep = false;
  try {
    await page.waitForSelector('input[name="password"], input[type="password"]', { state: "visible", timeout: 3000 });
  } catch {
    twoStep = true;
  }
  if (twoStep) {
    console.log("password not yet visible, submitting identifier first");
    await page.press(userField, "Enter");
    await page.waitForSelector('input[name="password"], input[type="password"]', { state: "visible", timeout: 20_000 });
  }

  await page.fill('input[name="password"], input[type="password"]', login.tokens.password);
  console.log("filled password token");

  const challenge = await page.detectChallenge();
  console.log("challenge after fill", { detected: challenge.detected, type: challenge.type, reason: challenge.reason, inconclusive: challenge.inconclusive });
  if (challenge.detected && challenge.type !== undefined) {
    throw new Error(`sign-in hit a challenge (${challenge.type}): ${challenge.reason ?? ""}`);
  }

  try {
    await page.click('form button[type="submit"], button[type="submit"]');
    console.log("clicked submit");
  } catch (err) {
    console.log("submit click failed, pressing Enter on password", String(err).slice(0, 200));
    await page.press('input[name="password"], input[type="password"]', "Enter");
  }

  // Wait for a signed-in marker, or a login error.
  let signedIn = false;
  let how = "";
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    const obs = await page.observe();
    console.log("observe poll", { reason: obs.reason, accountControl: obs.accountControl, signInPrompt: obs.signInPrompt, passwordField: obs.passwordField, error: obs.error, errorText: obs.errorText, inconclusive: obs.inconclusive });
    if (obs.error || (obs.errorText && obs.errorText.length)) {
      throw new Error(`sign-in looks refused: ${obs.reason} ${JSON.stringify(obs.errorText)}`);
    }
    if (obs.accountControl && !obs.signInPrompt && !obs.passwordField) {
      signedIn = true;
      how = obs.reason;
      break;
    }
    try {
      await page.waitForSelector('a[href*="/settings"], a[href*="/logout"], button:has-text("Log out"), a:has-text("Log out")', { state: "visible", timeout: 2000 });
      signedIn = true;
      how = "signed-in selector visible";
      break;
    } catch {
      // keep polling
    }
  }

  if (!signedIn) {
    // One more navigation check: a successful login often leaves /login.
    try {
      const home = await page.goto("https://huggingface.co/", { waitUntil: "domcontentloaded", timeout: 30_000 });
      console.log("home nav", home.url);
      const obs = await page.observe();
      console.log("observe home", { reason: obs.reason, accountControl: obs.accountControl, signInPrompt: obs.signInPrompt, passwordField: obs.passwordField, error: obs.error });
      if (obs.accountControl && !obs.signInPrompt) {
        signedIn = true;
        how = `after home nav: ${obs.reason}`;
      }
    } catch (err) {
      console.log("home nav failed", String(err).slice(0, 300));
    }
  }

  const after = await saveShot(page, "hf-login-after");
  const finalObs = await page.observe();
  const evidence = {
    at: new Date().toISOString(),
    site: "https://huggingface.co/login",
    loginLabel: login.label,
    signedIn,
    how,
    observe: finalObs,
    screenshots: { before, after },
    note: "After the first token fill, Agent Vault returns a black screenshot on purpose. observe() is the signed-in proof.",
  };
  writeFileSync(EVIDENCE, JSON.stringify(evidence, null, 2));
  console.log("EVIDENCE", EVIDENCE);
  if (!signedIn) throw new Error("could not confirm a signed-in state");
  console.log("SIGNED IN", how);
} finally {
  await browser.close();
}
