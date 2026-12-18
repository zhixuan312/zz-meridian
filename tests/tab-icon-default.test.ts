// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import Icon, { contentType } from '../app/icon';
import { app } from '../src/app.config';

const ROOT = path.resolve(import.meta.dirname, '..');

describe("the template's browser tab icon", () => {
  it("is Meridian's logo, byte for byte, as the browser serves it", async () => {
    expect(app.logo).toBe('/logo.svg');
    const res = Icon();
    expect(res.headers.get('content-type')).toBe(contentType);
    expect(await res.text()).toBe(fs.readFileSync(path.join(ROOT, 'public/logo.svg'), 'utf8'));
  });
});
