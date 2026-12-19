
// Elaka Report BD — local civic problem notes for your elaka.
// Everything stays in this browser. Nothing is sent to any authority.
const STATUSES = ['pending', 'progress', 'resolved'];
const CATEGORIES = ['road', 'water', 'electricity', 'waste', 'safety', 'other'];
const CAT_LABELS = {
  road: { en: 'Road / pothole', bn: 'রাস্তা / গর্ত' },
  water: { en: 'Water', bn: 'পানি' },
  electricity: { en: 'Electricity', bn: 'বিদ্যুৎ' },
  waste: { en: 'Waste', bn: 'ময়লা' },
  safety: { en: 'Safety', bn: 'নিরাপত্তা' },
  other: { en: 'Other', bn: 'অন্যান্য' }
};
const STATUS_LABELS = {
  pending: { en: 'Pending', bn: 'অপেক্ষমাণ' },
  progress: { en: 'In progress', bn: 'কাজ চলছে' },
  resolved: { en: 'Resolved', bn: 'সমাধান হয়েছে' }
};
// Quick-pick area names. Still free text — type any area you like.
const AREA_PRESETS = [
  'মাতুয়াইল (Matuail)', 'যাত্রাবাড়ী (Jatrabari)', 'মিরপুর (Mirpur)',
  'উত্তরা (Uttara)', 'ধানমন্ডি (Dhanmondi)', 'মোহাম্মদপুর (Mohammadpur)',
  'বাড্ডা (Badda)', 'গুলশান (Gulshan)', 'বনানী (Banani)', 'শাহবাগ (Shahbag)',
  'মতিঝিল (Motijheel)', 'পুরান ঢাকা (Old Dhaka)', 'কেরানীগঞ্জ (Keraniganj)',
  'নারায়ণগঞ্জ (Narayanganj)', 'গাজীপুর (Gazipur)', 'চট্টগ্রাম (Chattogram)',
  'খুলনা (Khulna)', 'রাজশাহী (Rajshahi)', 'সিলেট (Sylhet)',
  'বরিশাল (Barishal)', 'রংপুর (Rangpur)', 'ময়মনসিংহ (Mymensingh)',
  'কুমিল্লা (Cumilla)', 'যশোর (Jashore)'
];

function norm(s) { return String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' '); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function catLabel(cat, lang) { return (CAT_LABELS[cat] || CAT_LABELS.other)[lang === 'bn' ? 'bn' : 'en']; }
function statusLabel(status, lang) {
  return (STATUS_LABELS[status] || STATUS_LABELS.pending)[lang === 'bn' ? 'bn' : 'en'];
}
function areaKeys(area) {
  const full = norm(area);
  const base = norm(full.replace(/\(.*?\)/g, ''));
  const inside = norm((full.match(/\((.*?)\)/) || [])[1] || '');
  return [full, base, inside].filter(Boolean);
}
function isDuplicate(list, cat, area) {
  const keys = areaKeys(area);
  return list.some(r => r.cat === cat && r.status !== 'resolved' &&
    areaKeys(r.area).some(k => keys.includes(k)));
}
function filterReports(list, query, status) {
  const q = norm(query);
  return list.filter(r => (status === 'all' || r.status === status) &&
    (!q || norm(r.area + ' ' + r.desc + ' ' + r.cat + ' ' + catLabel(r.cat, 'en') + ' ' + catLabel(r.cat, 'bn')).includes(q)));
}
function stats(list) {
  const s = { total: list.length, pending: 0, progress: 0, resolved: 0 };
  list.forEach(r => { if (s[r.status] !== undefined) s[r.status]++; });
  return s;
}
function categoryStats(list) {
  const total = list.length;
  const rows = CATEGORIES.map(cat => {
    const count = list.filter(r => r.cat === cat).length;
    const exact = total ? count / total * 100 : 0;
    return { cat, count, percent: Math.floor(exact), frac: exact - Math.floor(exact) };
  });
  // Hand the leftover points to the biggest remainders so percents sum to 100.
  let left = total ? 100 - rows.reduce((sum, r) => sum + r.percent, 0) : 0;
  rows.slice().sort((x, y) => y.frac - x.frac).forEach(r => { if (left > 0 && r.count) { r.percent++; left--; } });
  return rows.map(({ cat, count, percent }) => ({ cat, count, percent }));
}
function nextStatus(s) {
  const i = STATUSES.indexOf(s);
  return STATUSES[Math.min(i < 0 ? 0 : i + 1, STATUSES.length - 1)];
}
function validReport(cat, area, desc) {
  return Boolean(CATEGORIES.includes(cat) && norm(area).length >= 3 && norm(desc).length >= 5);
}
// Photo preview only (never uploaded/stored), but still cap it: a huge
// file decoded for preview can freeze or crash a low-end phone.
const MAX_PHOTO_BYTES = 15 * 1024 * 1024; // ~15 MB
function validatePhoto(file) {
  if (!file) return { ok: true, code: 'none' };
  if (typeof file.type !== 'string' || !file.type.toLowerCase().startsWith('image/')) {
    return { ok: false, code: 'not-image' };
  }
  if (!Number.isFinite(file.size) || file.size < 0 || file.size > MAX_PHOTO_BYTES) {
    return { ok: false, code: 'too-large' };
  }
  return { ok: true, code: 'ok' };
}
function photoErrorMessage(code, lang) {
  const bn = lang === 'bn';
  if (code === 'not-image') {
    return bn ? 'ওই ফাইলটা ছবি নয় — একটা ছবি বাছো।'
              : 'That file is not an image — please pick a photo.';
  }
  if (code === 'too-large') {
    return bn ? 'ছবিটা অনেক বড় — সর্বোচ্চ 15 MB সাইজের ছবি বাছো।'
              : 'That photo is too large — please pick an image up to 15 MB.';
  }
  return '';
}
// Stored data can be old or hand-edited, so never trust its shape.
function sanitizeReports(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(r => r && typeof r === 'object').map((r, i) => ({
    id: Number.isFinite(Number(r.id)) && Number(r.id) > 0 ? Number(r.id) : i + 1,
    cat: CATEGORIES.includes(r.cat) ? r.cat : 'other',
    area: String(r.area == null ? '' : r.area).trim().slice(0, 80),
    desc: String(r.desc == null ? '' : r.desc).trim().slice(0, 500),
    status: STATUSES.includes(r.status) ? r.status : 'pending',
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(r.date || '')) ? String(r.date) : ''
  })).filter(r => r.area && r.desc).map((r, i, all) => {
    while (all.slice(0, i).some(x => x.id === r.id)) r.id++;
    return r;
  });
}
function formatReport(r, lang) {
  const bn = lang === 'bn';
  const lines = [
    (bn ? 'এলাকার সমস্যা: ' : 'Elaka problem: ') + catLabel(r.cat, lang),
    (bn ? 'এলাকা: ' : 'Area: ') + String(r.area || '').trim(),
    (bn ? 'বিবরণ: ' : 'Details: ') + String(r.desc || '').trim(),
    (bn ? 'অবস্থা: ' : 'Status: ') + statusLabel(r.status, lang)
  ];
  if (r.date) lines.push((bn ? 'তারিখ: ' : 'Date: ') + r.date);
  return lines.join('\n');
}
function formatReports(list, lang) {
  const bn = lang === 'bn';
  const head = bn ? 'এলাকা রিপোর্ট BD — আমার রিপোর্ট (' + list.length + 'টি)'
                  : 'Elaka Report BD — my reports (' + list.length + ')';
  const foot = bn ? 'নোট: এটি শুধু নিজের নোট। কোনো কর্তৃপক্ষের কাছে পাঠানো হয়নি — ওয়ার্ড/সিটি অফিসে নিজে জানাতে হবে।'
                  : 'Note: personal notes only. Nothing was submitted to any authority — please inform your ward/city office yourself.';
  if (!list.length) return head + '\n' + (bn ? 'কোনো রিপোর্ট নেই।' : 'No reports yet.') + '\n' + foot;
  return head + '\n\n' + list.map(r => formatReport(r, lang)).join('\n---\n') + '\n\n' + foot;
}

if (typeof module !== 'undefined') {
  module.exports = { STATUSES, CATEGORIES, AREA_PRESETS, MAX_PHOTO_BYTES, norm, esc, areaKeys, catLabel, statusLabel,
    isDuplicate, filterReports, stats, categoryStats, nextStatus, validReport,
    validatePhoto, photoErrorMessage,
    sanitizeReports, formatReport, formatReports };
}

if (typeof document !== 'undefined') {
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  };
  let lang = store.get('elaka-lang') === 'bn' ? 'bn' : 'en';
  const $ = id => document.getElementById(id);
  const t = (en, bn) => (lang === 'bn' ? bn : en);

  function load() {
    try { return sanitizeReports(JSON.parse(store.get('elaka-reports') || '[]')); }
    catch (e) { return []; }
  }
  function save(list) {
    if (store.set('elaka-reports', JSON.stringify(list))) return true;
    say(t('Could not save — browser storage is full or blocked.',
          'সেভ করা গেল না — ব্রাউজারের স্টোরেজ ভরা বা বন্ধ।'));
    return false;
  }
  let sayTimer;
  function say(msg) {
    $('msg').textContent = msg;
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => { $('msg').textContent = ''; }, 4000);
  }
  function applyLang() {
    document.documentElement.lang = lang === 'bn' ? 'bn' : 'en';
    document.querySelectorAll('[data-en]').forEach(el => { el.textContent = el.dataset[lang]; });
    document.querySelectorAll('[data-ph-en]').forEach(el => {
      el.placeholder = lang === 'bn' ? el.dataset.phBn : el.dataset.phEn;
    });
    $('subtitle').textContent = t(
      'Report local civic problems — roads, water, electricity, waste and safety — track their status, and spot duplicates. Bangla and English, offline-first.',
      'এলাকার সমস্যা জানাও — রাস্তা, পানি, বিদ্যুৎ, ময়লা ও নিরাপত্তা — অবস্থা ট্র্যাক করো, ডুপ্লিকেট ধরো। বাংলা ও English, অফলাইনেও চলে।');
    $('langBtn').setAttribute('aria-pressed', String(lang === 'bn'));
    $('preview').alt = t('Preview of the photo you picked', 'তোমার বাছাই করা ছবির প্রিভিউ');
    store.set('elaka-lang', lang);
    document.title = t('Elaka Report BD', 'এলাকা রিপোর্ট BD');
  }
  $('langBtn').onclick = () => { lang = lang === 'en' ? 'bn' : 'en'; applyLang(); checkDup(); render(); };

  // Area quick-picks (datalist still allows any free text).
  $('areas').innerHTML = AREA_PRESETS.map(a => '<option value="' + esc(a) + '">').join('');

  let previewUrl = '';
  function clearPreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = '';
    $('preview').hidden = true;
    $('preview').removeAttribute('src');
  }
  $('photo').onchange = () => {
    const f = $('photo').files[0];
    if (!f) { clearPreview(); return; }
    const check = validatePhoto(f);
    if (!check.ok) {
      // Reject fully: clear the input AND any previous preview, so the
      // old photo is not left showing as if this file was accepted.
      $('photo').value = '';
      clearPreview();
      say(photoErrorMessage(check.code, lang));
      return;
    }
    clearPreview();
    previewUrl = URL.createObjectURL(f);
    $('preview').src = previewUrl;
    $('preview').hidden = false;
  };
  function checkDup() {
    const dup = $('area').value.trim() && isDuplicate(load(), $('cat').value, $('area').value);
    if (dup) $('dup').textContent = t('Heads up: a similar open report already exists for this area.',
                                      'খেয়াল করো: একই ধরনের খোলা রিপোর্ট এই এলাকায় আগেই আছে।');
    $('dup').hidden = !dup;
  }
  $('area').oninput = checkDup;
  $('cat').onchange = checkDup;

  $('addBtn').onclick = () => {
    if (!validReport($('cat').value, $('area').value, $('desc').value)) {
      $('formErr').textContent = t('Please add an area (3+ letters) and a short description (5+ letters).',
                                   'এলাকা (কমপক্ষে ৩ অক্ষর) আর ছোট বিবরণ (কমপক্ষে ৫ অক্ষর) দাও।');
      $('formErr').hidden = false;
      ($('area').value.trim().length < 3 ? $('area') : $('desc')).focus();
      return;
    }
    $('formErr').hidden = true;
    const list = load();
    list.unshift({ id: Math.max(Date.now(), ...list.map(r => r.id + 1)), cat: $('cat').value, area: $('area').value.trim().slice(0, 80),
      desc: $('desc').value.trim().slice(0, 500), status: 'pending',
      date: new Date().toISOString().slice(0, 10) });
    if (!save(list)) return;
    $('area').value = ''; $('desc').value = ''; $('photo').value = '';
    clearPreview();
    checkDup(); render();
    say(t('Report saved on this device.', 'রিপোর্ট এই ডিভাইসেই সেভ হলো।'));
  };
  $('search').oninput = render;
  $('filter').onchange = render;

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch (e) { // older browsers / no permission: fall back to a temp textarea
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
      ta.remove();
      return ok;
    }
  }
  async function shareText(text) {
    if (navigator.share) {
      try { await navigator.share({ title: 'Elaka Report BD', text }); return 'shared'; }
      catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
    }
    return (await copyText(text)) ? 'copied' : 'failed';
  }
  async function exportReports(list) {
    if (!list.length) { say(t('No reports to copy yet.', 'কপি করার মতো রিপোর্ট এখনো নেই।')); return; }
    const result = await shareText(formatReports(list, lang));
    if (result === 'copied') say(t('Report summary copied. Paste it anywhere.',
                                   'রিপোর্টের সারাংশ কপি হয়েছে। যেকোনো জায়গায় পেস্ট করো।'));
    else if (result === 'failed') say(t('Copy did not work in this browser.',
                                        'এই ব্রাউজারে কপি কাজ করল না।'));
  }
  $('copyAllBtn').onclick = () => exportReports(load());

  function render() {
    const all = load(), s = stats(all);
    $('stats').innerHTML =
      '<span class="pill">' + t('Total', 'মোট') + ' ' + s.total + '</span>' +
      '<span class="pill">' + statusLabel('pending', lang) + ' ' + s.pending + '</span>' +
      '<span class="pill">' + statusLabel('progress', lang) + ' ' + s.progress + '</span>' +
      '<span class="pill">' + statusLabel('resolved', lang) + ' ' + s.resolved + '</span>';
    $('catChart').innerHTML = '<h3>' + t('Reports by category', 'ধরন অনুযায়ী রিপোর্ট') + '</h3>' +
      categoryStats(all).map(c =>
        '<div class="bar-row"><span class="bar-label">' + esc(catLabel(c.cat, lang)) + '</span>' +
        '<span class="bar-track" aria-hidden="true"><span class="bar-fill" style="width:' + c.percent + '%"></span></span>' +
        '<span class="bar-num">' + c.count + ' (' + c.percent + '%)</span></div>').join('');
    $('copyAllBtn').disabled = !all.length;

    const list = filterReports(all, $('search').value, $('filter').value);
    $('list').innerHTML = list.length ? list.map(r =>
      '<div class="item"><strong>' + esc(catLabel(r.cat, lang)) + '</strong> · ' + esc(r.area) +
      '<br><span class="muted">' + esc(r.desc) +
      (r.date ? ' · ' + esc(r.date) : '') + ' · ' + esc(statusLabel(r.status, lang)) + '</span>' +
      '<div class="item-actions">' +
      (r.status !== 'resolved'
        ? '<button type="button" data-next="' + r.id + '">' + t('Next status', 'পরের অবস্থা') + '</button>' : '') +
      '<button type="button" class="small-ghost" data-copy="' + r.id + '">' +
        t('Copy / share', 'কপি / শেয়ার') + '</button>' +
      '<button type="button" class="small-ghost" data-del="' + r.id + '" aria-label="' +
        esc(t('Delete report for ', 'রিপোর্ট মুছো: ') + r.area) + '">✕</button>' +
      '</div></div>').join('')
      : '<p class="muted">' + t('No reports found.', 'কোনো রিপোর্ট পাওয়া গেল না।') + '</p>';

    document.querySelectorAll('[data-next]').forEach(b => b.onclick = () => {
      const l = load(), r = l.find(x => x.id === Number(b.dataset.next));
      if (r) { r.status = nextStatus(r.status); save(l); render(); }
    });
    document.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => {
      const r = load().find(x => x.id === Number(b.dataset.copy));
      if (r) return exportReports([r]);
    });
    document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      if (!confirm(t('Delete this report?', 'এই রিপোর্টটা মুছে ফেলবে?'))) return;
      save(load().filter(x => x.id !== Number(b.dataset.del)));
      render();
    });
  }
  applyLang();
  render();
}
