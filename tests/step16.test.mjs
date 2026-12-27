import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_SUPPORT_LABEL,
  detectSupportProvider,
  getSupportInfo,
  buildSupportLinkProps,
  buildQrImageUrl,
} from '../src/game/support/supportService.js';
import { createSiteConfig } from '../src/game/config/siteConfig.js';

test('Step 16 — detectSupportProvider recognizes all 5 providers & unconfigured state', () => {
  const unconfigured = detectSupportProvider('');
  assert.equal(unconfigured.id, 'unconfigured');
  assert.equal(unconfigured.badge, 'SETUP READY');

  const bmc = detectSupportProvider('https://buymeacoffee.com/boxbox');
  assert.equal(bmc.id, 'buymeacoffee');
  assert.equal(bmc.badge, 'BUY ME A COFFEE');
  assert.equal(bmc.accentColor, '#ffdd00');

  const kofi = detectSupportProvider('https://ko-fi.com/boxbox');
  assert.equal(kofi.id, 'kofi');
  assert.equal(kofi.badge, 'KO-FI');

  const gh = detectSupportProvider('https://github.com/sponsors/rehunss');
  assert.equal(gh.id, 'github');
  assert.equal(gh.badge, 'GITHUB SPONSORS');

  const patreon = detectSupportProvider('https://www.patreon.com/boxbox');
  assert.equal(patreon.id, 'patreon');
  assert.equal(patreon.badge, 'PATREON');
  assert.equal(patreon.textColor, '#ffffff');

  const custom = detectSupportProvider('https://donate.example.com/boxbox');
  assert.equal(custom.id, 'custom');
  assert.equal(custom.badge, 'SUPPORTER');
});

test('Step 16 — getSupportInfo({}) returns frozen unconfigured defaults', () => {
  const info = getSupportInfo({});
  assert.equal(Object.isFrozen(info), true);
  assert.equal(Object.isFrozen(info.provider), true);
  assert.equal(info.configured, false);
  assert.equal(info.url, '');
  assert.equal(info.label, DEFAULT_SUPPORT_LABEL);
  assert.equal(info.provider.id, 'unconfigured');
  assert.equal(info.headline, 'FUEL THE NEXT TRACK');
  assert.ok(info.subtitle.includes('100% free'));
});

test('Step 16 — getSupportInfo accepts valid URL/label & rejects unsafe javascript URLs', () => {
  const validCfg = createSiteConfig({
    VITE_SUPPORT_URL: '  https://ko-fi.com/pitcrew  ',
    VITE_SUPPORT_LABEL: 'Buy a Pit Coffee',
  });
  const validInfo = getSupportInfo(validCfg);
  assert.equal(validInfo.configured, true);
  assert.equal(validInfo.url, 'https://ko-fi.com/pitcrew');
  assert.equal(validInfo.label, 'Buy a Pit Coffee');
  assert.equal(validInfo.provider.id, 'kofi');

  const unsafeCfg = {
    support: {
      url: 'javascript:alert(1)',
      label: 'Unsafe Tip',
    },
  };
  const unsafeInfo = getSupportInfo(unsafeCfg);
  assert.equal(unsafeInfo.configured, false);
  assert.equal(unsafeInfo.url, '');
  assert.equal(unsafeInfo.provider.id, 'unconfigured');
});

test('Step 16 — buildSupportLinkProps enforces _blank & noopener noreferrer', () => {
  const props = buildSupportLinkProps('https://buymeacoffee.com/boxbox');
  assert.deepEqual(props, {
    href: 'https://buymeacoffee.com/boxbox',
    target: '_blank',
    rel: 'noopener noreferrer',
  });

  assert.equal(buildSupportLinkProps(''), null);
  assert.equal(buildSupportLinkProps('javascript:alert(1)'), null);
  assert.equal(buildSupportLinkProps('data:text/html,hi'), null);
});

test('Step 16 — buildQrImageUrl encodes valid URLs & returns empty string on unsafe/empty', () => {
  const url = 'https://buymeacoffee.com/boxbox?ref=game';
  const qr = buildQrImageUrl(url);
  assert.equal(
    qr,
    `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=6&data=${encodeURIComponent(url)}`,
  );

  assert.equal(buildQrImageUrl(''), '');
  assert.equal(buildQrImageUrl('javascript:alert(1)'), '');
  assert.equal(buildQrImageUrl('ftp://example.com'), '');
});
