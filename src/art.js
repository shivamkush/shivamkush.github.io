// Small generated illustrations for the project cards and the footer.
const $ = (sel) => document.querySelector(sel);
const svg = (box, inner, attrs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" ${attrs}>${inner}</svg>`;

// Seven invoices, no two laid out the same way.
function invoice(k) {
  const ink = '#2b2118', soft = '#d8cbbb', hot = '#ff8420';
  const r = (x, y, w, h, f = soft) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`;
  const lines = (x, y, n, w, gap = 11) => Array.from({ length: n }, (_, i) => r(x, y + i * gap, w - ((i * 17 + k * 9) % 26), 4)).join('');
  const layouts = [
    r(12, 14, 42, 18, ink) + lines(96, 16, 3, 42) + r(12, 62, 126, 12, soft) + lines(12, 84, 6, 70) + lines(104, 84, 6, 34) + r(88, 166, 50, 14, hot),
    r(12, 12, 126, 30, ink) + lines(12, 54, 3, 60) + lines(84, 54, 3, 54) + lines(12, 100, 5, 126, 13) + r(12, 178, 60, 14, hot),
    lines(12, 16, 4, 52) + r(96, 14, 42, 42, ink) + r(12, 76, 126, 2, ink) + lines(12, 88, 7, 126) + r(88, 178, 50, 14, hot),
    r(0, 0, 26, 206, ink) + lines(38, 18, 3, 100) + lines(38, 70, 8, 64) + lines(112, 70, 8, 28) + r(84, 176, 54, 14, hot),
    r(54, 14, 42, 16, ink) + lines(30, 42, 2, 90) + r(12, 76, 60, 60, soft) + r(78, 76, 60, 60, soft) + lines(12, 148, 2, 126) + r(48, 178, 54, 14, hot),
    lines(12, 18, 10, 126, 13) + r(12, 160, 126, 2, ink) + r(12, 172, 40, 14, ink) + r(88, 172, 50, 14, hot),
    r(12, 14, 126, 8, hot) + r(12, 32, 50, 20, ink) + lines(12, 68, 4, 126) + r(12, 120, 126, 46, soft) + r(88, 176, 50, 14, hot),
  ];
  return layouts[k % layouts.length];
}

function orbit() {
  // Candidates sit closer to the job the better they fit.
  const cx = 165, cy = 190, dots = [];
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996, d = 34 + Math.sqrt(i / 46) * 150;
    const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.62;
    const fit = d < 82;
    if (fit) dots.push(`<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#fff" stroke-opacity=".5"/>`);
    dots.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${fit ? 6 : 3.4}" fill="${fit ? '#fff' : '#b9afff'}" fill-opacity="${fit ? 1 : Math.max(0.22, 0.95 - d / 230).toFixed(2)}"/>`);
  }
  const rings = [46, 82, 124, 170].map((r) => `<ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.62}" fill="none" stroke="#d6d0ff" stroke-opacity="${(0.5 - r / 460).toFixed(2)}"/>`);
  return svg('0 0 330 320', `${rings.join('')}${dots.join('')}<rect x="${cx - 22}" y="${cy - 14}" width="44" height="28" fill="#fff"/><path d="M${cx - 13} ${cy - 5}h26M${cx - 13} ${cy + 4}h16" stroke="#4a37d6" stroke-width="3"/>`, 'preserveAspectRatio="xMidYMax slice"');
}

function gate() {
  const card = (x, y, label) => `<g transform="translate(${x} ${y})"><rect width="92" height="46" fill="#021a10" stroke="#fff" stroke-opacity=".75"/><text x="46" y="30" text-anchor="middle" font-size="18" font-weight="700" fill="#fff">${label}</text></g>`;
  return svg('0 0 330 320', `
    <g font-family="Urbanist Variable, system-ui, sans-serif">
      <line x1="0" x2="330" y1="150" y2="150" stroke="#fff" stroke-dasharray="3 7" stroke-opacity=".9"/>
      <text x="20" y="138" font-size="16" font-weight="600" fill="#fff">₹50,000 limit</text>
      <path d="M112 246H330" stroke="#fff" stroke-width="2" stroke-opacity=".8"/><path d="m292 238 10 8-10 8" fill="none" stroke="#fff" stroke-width="2"/>
      <path d="M190 92H236" stroke="#fff" stroke-width="2" stroke-opacity=".8"/>
      ${card(20, 223, '₹12,390')}${card(98, 69, '₹84,960')}
      <text x="160" y="236" font-size="16" font-weight="600" fill="#fff">goes straight through</text>
      <circle cx="262" cy="80" r="10" fill="#ffe2bc"/><path d="M241 118c0-14 9-23 21-23s21 9 21 23z" fill="#ffe2bc"/>
    </g>`, 'preserveAspectRatio="xMidYMax meet"');
}

export function paintCards() {
  $('.sheets').innerHTML = [-3, 3, -2, 2, -1, 1, 0].map((i, k) =>
    svg('0 0 150 206', `<rect width="150" height="206" fill="#fff8ee"/>${invoice(k)}`, `style="--i:${i};--a:${Math.abs(i)}"`)).join('');
  $('.orbit').innerHTML = orbit();
  $('.gate').innerHTML = gate();
}

// Hollerith punch-card code: letters are a zone punch (12, 11 or 0) plus a digit.
export function punchName(host, name) {
  const rows = [12, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const code = (ch) => {
    const n = ch.charCodeAt(0) - 65;
    if (n < 0 || n > 25) return [];
    return n < 9 ? [12, n + 1] : n < 18 ? [11, n - 8] : [0, n - 16];
  };
  const cw = 34, rh = 17, top = 34;
  let out = '';
  [...name].forEach((ch, c) => {
    const on = code(ch), x = 22 + c * cw;
    out += `<text x="${x + 7}" y="22" text-anchor="middle" font-family="Urbanist Variable, sans-serif" font-weight="700" font-size="16" fill="#1a130c">${ch}</text>`;
    rows.forEach((r, i) => {
      out += `<rect x="${x + 3.5}" y="${top + i * rh}" width="7" height="12" ${on.includes(r) ? 'fill="#000"' : 'fill="#1a130c" fill-opacity=".13"'}/>`;
    });
  });
  const w = 22 * 2 + name.length * cw - 20, h = top + rows.length * rh + 12;
  host.innerHTML = svg(`0 0 ${w} ${h}`, `<path d="M18 0H${w}V${h}H0V18z" fill="#ffe2bc"/>${out}`);
}
