import {describe, expect, it} from 'vitest';
import App, {getAppVersionText, getAppVersionWithRelease} from '@config/app';

describe('getAppVersionText', () => {
  it('writes the OwpenGram release after the upstream version, as the desktop does', () => {
    expect(getAppVersionText('O11')).toBe(`OwpenGram Web ${App.version}_O11 (${App.build})`);
    expect(getAppVersionText('O11.1')).toBe(`OwpenGram Web ${App.version}_O11.1 (${App.build})`);
  });

  it('shows the upstream version alone in a build without a release', () => {
    expect(getAppVersionText('')).toBe(`OwpenGram Web ${App.version} (${App.build})`);
    expect(getAppVersionWithRelease('')).toBe(App.version);
  });
});
