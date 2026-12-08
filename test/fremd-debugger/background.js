/*
 * Nur für test/ansichten.mjs: bildet nach, wie Claude in Chrome einen Tab bedient. Die Erweiterung
 * hängt sich per chrome.debugger an den Tab und macht einen Screenshot. Chrome verweigert das,
 * sobald im Tab ein Frame einer anderen Erweiterung liegt („Cannot access a chrome-extension://
 * URL of different extension“).
 */
'use strict';

/** Screenshot des Tabs mit dieser Adresse; liefert die Fehlermeldung oder null. */
globalThis.screenshotFehler = async (url) => {
  const [tab] = await chrome.tabs.query({ url });
  if (!tab) return `kein Tab mit ${url}`;
  const target = { tabId: tab.id };
  try {
    await chrome.debugger.attach(target, '1.3');
  } catch (err) {
    return err.message;
  }
  try {
    await chrome.debugger.sendCommand(target, 'Page.captureScreenshot', { format: 'png' });
    return null;
  } catch (err) {
    return err.message;
  } finally {
    await chrome.debugger.detach(target).catch(() => {});
  }
};
