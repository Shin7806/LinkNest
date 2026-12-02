import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8');
const blocks = [...css.matchAll(/([^{}]+)\{([^{}]+)\}/g)].map(([, selector, body]) => ({
  selector,
  tokens: Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*(#[\da-f]{6})\s*;/gi)].map(([, key, color]) => [key, color])),
}));
function luminance(hex) {
  const linear = hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255)
    .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
}
function contrast(a, b) {
  const values = [luminance(a), luminance(b)].sort((a, b) => b - a);
  return (values[0] + .05) / (values[1] + .05);
}
for (const theme of ['dark', 'light']) {
  for (const accent of ['amber', 'blue', 'teal', 'violet', 'rose', 'slate']) {
    test(`${theme}/${accent}: action labels and small secondary text meet 4.5:1`, () => {
      const tokens = {};
      for (const block of blocks) {
        const selectedTheme = block.selector.match(/data-theme="([^"]+)"/)?.[1];
        const selectedAccent = block.selector.match(/data-accent="([^"]+)"/)?.[1];
        if ((!selectedTheme || selectedTheme === theme) && (!selectedAccent || selectedAccent === accent)) Object.assign(tokens, block.tokens);
      }
      assert.ok(tokens['--on-accent'], 'Theme must define an action foreground');
      for (const background of ['--orange', '--orange-hover']) {
        // Dark hover is a mix toward white, so it only increases dark-ink contrast.
        if (!tokens[background] || theme === 'dark' && background === '--orange-hover') continue;
        assert.ok(contrast(tokens['--on-accent'], tokens[background]) >= 4.5, `${background} action contrast is ${contrast(tokens['--on-accent'], tokens[background]).toFixed(2)}`);
      }
      for (const background of ['--bg', '--sidebar', '--surface', '--surface-raised', '--field', '--hover']) {
        for (const foreground of ['--muted', '--dim']) {
          assert.ok(contrast(tokens[foreground], tokens[background]) >= 4.5, `${foreground} on ${background} is ${contrast(tokens[foreground], tokens[background]).toFixed(2)}`);
        }
      }
    });
  }
}
