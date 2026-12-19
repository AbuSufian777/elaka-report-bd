const assert = require('assert');
const a = require('../app.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

const sample = [
  { id: 1, cat: 'road', area: 'Matuail', desc: 'big pothole', status: 'pending', date: '2026-12-19' },
  { id: 2, cat: 'water', area: 'Jatrabari', desc: 'no water', status: 'resolved', date: '2026-12-18' }
];

// Original behaviour
t('duplicate detected', () => assert.ok(a.isDuplicate(sample, 'road', '  matuail ')));
t('resolved is not duplicate', () => assert.ok(!a.isDuplicate(sample, 'water', 'Jatrabari')));
t('filter by query', () => assert.strictEqual(a.filterReports(sample, 'pothole', 'all').length, 1));
t('filter by status', () => assert.strictEqual(a.filterReports(sample, '', 'resolved').length, 1));
t('filter by Bangla category name', () => assert.strictEqual(a.filterReports(sample, 'রাস্তা', 'all').length, 1));
t('stats', () => assert.deepStrictEqual(a.stats(sample),
  { total: 2, pending: 1, progress: 0, resolved: 1 }));
t('next status caps at resolved', () => {
  assert.strictEqual(a.nextStatus('pending'), 'progress');
  assert.strictEqual(a.nextStatus('resolved'), 'resolved');
  assert.strictEqual(a.nextStatus('bogus'), 'pending');
});
t('valid report', () => {
  assert.ok(a.validReport('road', 'Matuail', 'big pothole here'));
  assert.ok(!a.validReport('road', 'Ma', 'x'));
  assert.ok(!a.validReport('nope', 'Matuail', 'big pothole here'));
});

// Escaping / stored-data safety
t('esc escapes html', () => assert.strictEqual(
  a.esc('<img src=x onerror="pwn()">'), '&lt;img src=x onerror=&quot;pwn()&quot;&gt;'));
t('esc survives non-strings', () => {
  assert.strictEqual(a.esc(null), '');
  assert.strictEqual(a.esc(42), '42');
});
t('sanitize rejects non-array', () => {
  assert.deepStrictEqual(a.sanitizeReports('junk'), []);
  assert.deepStrictEqual(a.sanitizeReports(null), []);
});
t('sanitize fixes bad fields and drops empties', () => {
  const out = a.sanitizeReports([
    { id: 'x', cat: 'hack', area: ' Mirpur ', desc: ' drain blocked ', status: 'weird', date: '19/12/2026' },
    { area: '', desc: '' }, null, 'nope'
  ]);
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0].cat, 'other');
  assert.strictEqual(out[0].status, 'pending');
  assert.strictEqual(out[0].date, '');
  assert.strictEqual(out[0].area, 'Mirpur');
});
t('sanitize caps long text', () => {
  const out = a.sanitizeReports([{ cat: 'road', area: 'x'.repeat(200), desc: 'y'.repeat(900) }]);
  assert.strictEqual(out[0].area.length, 80);
  assert.strictEqual(out[0].desc.length, 500);
});

// Category stats / chart percentages
t('categoryStats counts and percents', () => {
  const list = [...sample,
    { cat: 'road', area: 'Badda', desc: 'broken road', status: 'pending' },
    { cat: 'road', area: 'Uttara', desc: 'hole again', status: 'progress' }];
  const cs = a.categoryStats(list);
  assert.strictEqual(cs.length, a.CATEGORIES.length);
  assert.deepStrictEqual(cs.find(c => c.cat === 'road'), { cat: 'road', count: 3, percent: 75 });
  assert.deepStrictEqual(cs.find(c => c.cat === 'water'), { cat: 'water', count: 1, percent: 25 });
  assert.deepStrictEqual(cs.find(c => c.cat === 'safety'), { cat: 'safety', count: 0, percent: 0 });
});
t('categoryStats empty list is all zero', () => {
  assert.ok(a.categoryStats([]).every(c => c.count === 0 && c.percent === 0));
});
t('categoryStats percents sum to 100', () => {
  const list = ['road', 'water', 'waste'].map(cat => ({ cat, area: 'Xyz', desc: 'problem', status: 'pending' }));
  const cs = a.categoryStats(list);
  assert.strictEqual(cs.reduce((sum, c) => sum + c.percent, 0), 100);
  assert.deepStrictEqual(cs.filter(c => c.count).map(c => c.percent).sort(), [33, 33, 34]);
});
t('duplicate matches Bangla preset against English name', () => {
  const list = [{ cat: 'road', area: 'মাতুয়াইল (Matuail)', desc: 'pothole', status: 'pending' }];
  assert.ok(a.isDuplicate(list, 'road', 'Matuail'));
  assert.ok(a.isDuplicate(list, 'road', 'মাতুয়াইল'));
  assert.ok(!a.isDuplicate(list, 'road', 'Mirpur'));
  assert.ok(!a.isDuplicate(list, 'water', 'Matuail'));
});
t('sanitize dedupes ids', () => {
  const out = a.sanitizeReports([
    { id: 5, cat: 'road', area: 'Mirpur', desc: 'broken road' },
    { id: 5, cat: 'water', area: 'Badda', desc: 'no water here' }
  ]);
  assert.strictEqual(new Set(out.map(r => r.id)).size, 2);
});
t('filter matches English category label words', () => {
  assert.strictEqual(a.filterReports(sample, 'pothole', 'all').length, 1);
  assert.strictEqual(a.filterReports(
    [{ cat: 'electricity', area: 'Uttara', desc: 'dark street', status: 'pending' }],
    'electricity', 'all').length, 1);
});

// Export / share text
t('formatReport English', () => {
  const text = a.formatReport(sample[0], 'en');
  assert.ok(text.includes('Elaka problem: Road / pothole'));
  assert.ok(text.includes('Area: Matuail'));
  assert.ok(text.includes('Status: Pending'));
  assert.ok(text.includes('Date: 2026-12-19'));
});
t('formatReport Bangla', () => {
  const text = a.formatReport(sample[0], 'bn');
  assert.ok(text.includes('এলাকার সমস্যা: রাস্তা / গর্ত'));
  assert.ok(text.includes('এলাকা: Matuail'));
  assert.ok(text.includes('অবস্থা: অপেক্ষমাণ'));
});
t('formatReport skips missing date, unknown lang falls back to English', () => {
  const text = a.formatReport({ cat: 'water', area: 'Mirpur', desc: 'no water', status: 'progress' }, 'fr');
  assert.ok(!text.includes('Date:'));
  assert.ok(text.includes('Status: In progress'));
});
t('formatReports has count, separator and no-authority note', () => {
  const en = a.formatReports(sample, 'en');
  assert.ok(en.includes('my reports (2)'));
  assert.ok(en.includes('\n---\n'));
  assert.ok(en.includes('Nothing was submitted to any authority'));
  const bn = a.formatReports(sample, 'bn');
  assert.ok(bn.includes('(2টি)'));
  assert.ok(bn.includes('কোনো কর্তৃপক্ষের কাছে পাঠানো হয়নি'));
});
t('formatReports empty list still carries the note', () => {
  const text = a.formatReports([], 'en');
  assert.ok(text.includes('No reports yet.'));
  assert.ok(text.includes('Nothing was submitted to any authority'));
});

// Area presets
t('area presets are Bangla quick-picks, unique and non-empty', () => {
  assert.ok(a.AREA_PRESETS.length >= 15);
  assert.strictEqual(new Set(a.AREA_PRESETS).size, a.AREA_PRESETS.length);
  assert.ok(a.AREA_PRESETS.every(p => /[ঀ-৿]/.test(p) && p.trim() === p));
});
t('labels fall back safely', () => {
  assert.strictEqual(a.catLabel('bogus', 'bn'), 'অন্যান্য');
  assert.strictEqual(a.statusLabel('bogus', 'en'), 'Pending');
});

// Photo upload guard: size cap + non-image handling
t('photo size cap is ~15MB', () => {
  assert.strictEqual(a.MAX_PHOTO_BYTES, 15 * 1024 * 1024);
});
t('photo at or under the cap is accepted', () => {
  assert.deepStrictEqual(a.validatePhoto({ type: 'image/jpeg', size: 1024 }),
    { ok: true, code: 'ok' });
  assert.deepStrictEqual(a.validatePhoto({ type: 'image/png', size: a.MAX_PHOTO_BYTES }),
    { ok: true, code: 'ok' });
  assert.deepStrictEqual(a.validatePhoto(null), { ok: true, code: 'none' });
  assert.deepStrictEqual(a.validatePhoto(undefined), { ok: true, code: 'none' });
});
t('photo over the cap is rejected as too-large', () => {
  assert.deepStrictEqual(a.validatePhoto({ type: 'image/jpeg', size: a.MAX_PHOTO_BYTES + 1 }),
    { ok: false, code: 'too-large' });
  assert.deepStrictEqual(a.validatePhoto({ type: 'image/png', size: 100 * 1024 * 1024 }),
    { ok: false, code: 'too-large' });
});
t('photo with unknown or invalid size is rejected', () => {
  for (const size of [undefined, NaN, Infinity, -1, 'small']) {
    assert.deepStrictEqual(a.validatePhoto({ type: 'image/jpeg', size }),
      { ok: false, code: 'too-large' });
  }
});
t('non-image files are rejected, whatever their size', () => {
  for (const type of ['application/pdf', 'text/plain', 'video/mp4', '', 'image', undefined, 42]) {
    assert.deepStrictEqual(a.validatePhoto({ type, size: 1024 }),
      { ok: false, code: 'not-image' });
  }
  assert.deepStrictEqual(
    a.validatePhoto({ type: 'application/pdf', size: a.MAX_PHOTO_BYTES + 1 }),
    { ok: false, code: 'not-image' });
  assert.ok(a.validatePhoto({ type: 'IMAGE/JPEG', size: 1024 }).ok);
});
t('photo error messages are clear in English and Bangla', () => {
  const bigEn = a.photoErrorMessage('too-large', 'en');
  const bigBn = a.photoErrorMessage('too-large', 'bn');
  assert.ok(bigEn.includes('too large') && bigEn.includes('15 MB'));
  assert.ok(/[ঀ-৿]/.test(bigBn) && bigBn.includes('15 MB'));
  const notEn = a.photoErrorMessage('not-image', 'en');
  const notBn = a.photoErrorMessage('not-image', 'bn');
  assert.ok(notEn.includes('not an image'));
  assert.ok(/[ঀ-৿]/.test(notBn));
  assert.strictEqual(a.photoErrorMessage('ok', 'en'), '');
  assert.strictEqual(a.photoErrorMessage('bogus', 'bn'), '');
  assert.strictEqual(a.photoErrorMessage('too-large', 'fr'), bigEn);
});
t('rejected photo clears input and resets preview (DOM wiring)', () => {
  const fs = require('fs');
  const src = fs.readFileSync(require('path').join(__dirname, '..', 'app.js'), 'utf8');
  // clearPreview revokes the object URL, hides the img and drops its src.
  assert.ok(/function clearPreview\(\) \{[^}]*revokeObjectURL[^}]*hidden = true[^}]*removeAttribute\('src'\)/.test(src));
  // The reject branch (non-image / too-large) clears both input and preview
  // and shows the localized message, instead of leaving the old preview up.
  assert.ok(/if \(!check\.ok\) \{[\s\S]*?\$\('photo'\)\.value = '';[\s\S]*?clearPreview\(\);[\s\S]*?photoErrorMessage\(check\.code, lang\)/.test(src));
  // No file picked also resets the preview.
  assert.ok(/if \(!f\) \{ clearPreview\(\); return; \}/.test(src));
});
t('no-authority safeguard and 15MB hint stay in the page', () => {
  const fs = require('fs');
  const html = fs.readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('does NOT submit anything to any authority'));
  assert.ok(html.includes('কোনো কর্তৃপক্ষের কাছে কিছু পাঠায় না'));
  assert.ok(html.includes('Images only, up to 15 MB.'));
  assert.ok(html.includes('শুধু ছবি, সর্বোচ্চ 15 MB।'));
  assert.ok(!/google-analytics|gtag\(|facebook\.com\/tr/.test(html));
});

console.log(n + ' tests passed');
