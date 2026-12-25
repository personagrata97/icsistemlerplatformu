import * as fs from 'fs';
import * as path from 'path';

const govde = (dosya: string) => fs.readFileSync(path.join(__dirname, dosya), 'utf8').split('\n').slice(1).join('\n');

it('yöntem tanımları ekranda ve sunucuda aynıdır', () => {
    expect(govde('../../../../frontend/lib/sampling-yontemleri.ts')).toBe(govde('yontemler.ts'));
});
