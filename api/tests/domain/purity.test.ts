import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// Die Domäne bleibt ohne Datenbank, HTTP und Fremdpakete testbar.
it('domain/ importiert nur aus domain/', () => {
  const dir = new URL('../../src/domain/', import.meta.url);
  for (const file of readdirSync(dir)) {
    const imports = [...readFileSync(new URL(file, dir), 'utf8').matchAll(/from '([^']+)'/g)].map((match) => match[1]);
    expect(imports.filter((source) => !source!.startsWith('./')), file).toEqual([]);
  }
});
