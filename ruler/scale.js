/* Works out how many CSS pixels make one real millimetre.

   Browsers don't report a screen's physical size, so there are two sources:
   - an estimate, from the device's screen size where we can recognise it
   - a match against a bank card, saved for this screen, which always wins

   Both are kept in "reference pixels" that page zoom doesn't change:
   device pixels where devicePixelRatio follows zoom (Chrome, Edge, Firefox),
   and unzoomed CSS pixels where it doesn't (phones, iPads, Safari). */
const Scale = (() => {
  const IN = 25.4, KEY = 'ruler.screens';
  const ua = navigator.userAgent;
  const ios = /iPhone|iPod/.test(ua);
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const phone = ios || (android && Math.min(screen.width, screen.height) < 600);
  const firefox = /Firefox\//.test(ua);
  const mac = /Macintosh/.test(ua) && !ipad;
  const safari = mac && /Safari\//.test(ua) && !/Chrom|Edg|Firefox/.test(ua);
  const followsZoom = !(ios || ipad || android || safari);

  // iPhones: points across x points tall, then points per inch, then whether
  // that size belongs to one kind of screen only.
  const IPHONES = {
    '320x568': [163, 1], '375x667': [163, 1], '414x736': [153.7, 1],
    '375x812': [152.7, 0],                       // also the minis, and Display Zoom
    '414x896': [screen.width && devicePixelRatio > 2 ? 152.7 : 163, 1],
    '390x844': [153.3, 1], '393x852': [153.3, 1], '402x874': [153.3, 1],
    '420x912': [153.3, 1], '428x926': [152.7, 1], '430x932': [153.3, 1],
    '440x956': [153.3, 1], '320x693': [125.8, 0]
  };
  const IPADS = {
    '744x1133': [163, 1], '768x1024': [132, 0], '810x1080': [132, 1],
    '820x1180': [132, 1], '834x1112': [132, 1], '834x1194': [132, 1],
    '834x1210': [132, 1], '1024x1366': [132, 1], '1032x1376': [132, 1]
  };
  // Built-in Mac displays: "looks like" size, then diagonal in inches.
  const MACS = {
    '1440x900': 13.3, '1680x1050': 13.3, '1280x800': 13.3,
    '1470x956': 13.6, '1280x832': 13.6,
    '1710x1107': 15.3, '1710x1112': 13.6, '1440x932': 15.3, '1920x1243': 15.3, '1280x828': 15.3,
    '1512x982': 14.2, '1800x1169': 14.2, '1352x878': 14.2, '1147x745': 14.2,
    '1728x1117': 16.2, '2056x1329': 16.2, '1496x967': 16.2, '1312x848': 16.2,
    '1792x1120': 16, '2240x1260': 23.5, '2560x1440': 27
  };
  const MAC_UNSURE = ['1440x900', '1680x1050', '1280x800', '1710x1107'];
  // Android phones by model number (Chrome shares it), diagonal in inches.
  const ANDROIDS = [
    [/^Pixel (6a|7a|8a)$/, 6.1], [/^Pixel 8$/, 6.2], [/^Pixel (7|9|9a|9 Pro|10|10 Pro)$/, 6.3],
    [/^Pixel 6$/, 6.4], [/^Pixel (6|7|8) Pro$/, 6.7], [/^Pixel (9|10) Pro XL$/, 6.8],
    [/^SM-S9[01]1/, 6.1], [/^SM-(G991|S9[23]1)/, 6.2], [/^SM-S942/, 6.3], [/^SM-(S711|A546)/, 6.4],
    [/^SM-(A536|A156)/, 6.5], [/^SM-(S9[01]6|A556|A146)/, 6.6],
    [/^SM-(G996|S9[234][67]|S721|A566|A166)/, 6.7], [/^SM-(G998|S9[012]8)/, 6.8], [/^SM-S9[34]8/, 6.9]
  ];
  let model = '';

  const near = (a, b, tol) => Math.abs(a / b - 1) <= tol;
  const ZOOMS = [.5, .75, .85, 1.15, 1.25, 1.5, 1.75, 2, 2.5, 3];
  let phoneZoom = 1;

  // Reference pixels per CSS pixel right now.
  function zoom() {
    if (followsZoom) return devicePixelRatio || 1;
    const w = document.documentElement.clientWidth;
    if (phone) {
      // Held upright, a phone's page is exactly as wide as its screen.
      if (innerHeight > innerWidth && w) {
        const z = Math.min(screen.width, screen.height) / w;
        phoneZoom = z > .25 && z < 4 && !near(z, 1, .01) ? z : 1;
      }
      return phoneZoom;
    }
    const z = window.outerWidth / w;
    return ZOOMS.find(s => near(z, s, .012)) || 1;
  }

  // Screen size, short side first for hand-held screens, free of page zoom.
  function size() {
    const f = firefox && followsZoom ? devicePixelRatio : 1;
    const s = [screen.width * f, screen.height * f];
    return mac || followsZoom ? s : s.sort((a, b) => a - b);
  }

  function estimate() {
    const [w, h] = size(), diag = Math.hypot(w, h);
    const id = Math.round(w) + 'x' + Math.round(h);
    if (ios) {
      const [ppi, sure] = IPHONES[id] || [153.3, 0];
      return { k: ppi / IN, sure: !!sure, name: 'an iPhone' };
    }
    if (ipad) {
      const [ppi, sure] = IPADS[id] || [132, 0];
      return { k: ppi / IN, sure: !!sure, name: 'an iPad' };
    }
    if (android) {
      const hit = ANDROIDS.find(([re]) => re.test(model));
      if (hit) return { k: diag / hit[1] / IN, sure: true, name: 'this phone' };
      return { k: diag / (!phone ? 10.9 : h / w < 1.5 ? 7.8 : 6.6) / IN, sure: false };
    }
    if (mac) {
      // Firefox sizes come in device pixels; built-in Mac screens are 2x.
      const f = firefox ? 2 : 1;
      const mid = Math.round(w / f) + 'x' + Math.round(h / f);
      const hit = Object.keys(MACS).find(m => {
        const [a, b] = m.split('x'), [c, d] = mid.split('x');
        return Math.abs(a - c) < 3 && Math.abs(b - d) < 3;
      });
      const ref = safari || firefox ? 1 : 2;
      if (hit) return { k: diag * ref / MACS[hit] / IN, sure: !MAC_UNSURE.includes(hit), name: 'this Mac’s screen' };
    }
    // Any other computer: a typical size for this many pixels.
    const chromeZoom = window.outerWidth && innerWidth ? outerWidth / innerWidth : 1;
    const base = firefox || safari ? 1 : Math.max(1, Math.round((devicePixelRatio / chromeZoom) * 4) / 4);
    const px = diag * base, wide = w * base;
    const inches = base >= 1.25 && !mac ? 15 : wide >= 2560 ? 27 : wide >= 1920 ? 24 : 15;
    return { k: px / inches / IN, sure: false };
  }

  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const same = s => { const [w, h] = size(); return near(s.w, w, .004) && near(s.h, h, .004); };

  return {
    // { mm: CSS px per mm, from: 'card' | 'device' | 'guess', name }
    get() {
      const saved = read().find(same), z = zoom();
      if (saved && saved.k > 0) return { mm: saved.k / z, from: 'card' };
      const e = estimate();
      return { mm: e.k / z, from: e.sure ? 'device' : 'guess', name: e.name };
    },
    save(mm) {
      const [w, h] = size();
      const all = read().filter(s => !same(s)).concat({ w, h, k: mm * zoom() });
      try { localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch { return false; }
    },
    // Changes whenever the answer might: zoom, another monitor, rotation.
    stamp: () => [screen.width, screen.height, devicePixelRatio, innerWidth, innerHeight, outerWidth].join(),
    ready: android && navigator.userAgentData
      ? navigator.userAgentData.getHighEntropyValues(['model']).then(v => { model = v.model || ''; }).catch(() => {})
      : Promise.resolve()
  };
})();
