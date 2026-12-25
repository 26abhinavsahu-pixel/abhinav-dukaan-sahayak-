/* Dukaan Sahayak - Lightweight Inline SVG Charts (Zero Dependencies) */
(function (root) {
  "use strict";
  const DS = (root.DS = root.DS || {});

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  }

  function barChart(data, opts) {
    opts = opts || {};
    const width = opts.width || 460;
    const height = opts.height || 185;
    const color = opts.color || "#4073B6";
    const highlightLast = opts.highlightLast !== false;
    const highlightColor = opts.highlightColor || "#E87F24";
    const padL = 46;
    const padR = 14;
    const padT = 22;
    const padB = 34;
    const innerW = width - padL - padR;
    const innerH = height - padT - padB;

    if (!data || !data.length) {
      return `<div class="muted" style="padding:18px;text-align:center;">No data yet</div>`;
    }

    const maxVal = Math.max(...data.map((d) => Number(d.value) || 0), 1);
    const barSlot = innerW / data.length;
    const barW = Math.min(44, Math.max(12, barSlot * 0.6));

    const yTicks = [0, 0.5, 1].map((frac) => {
      const y = padT + innerH * (1 - frac);
      const val = Math.round(maxVal * frac);
      const label = val >= 1000 ? `₹${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k` : `₹${val}`;
      return (
        `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="#E8E2D0" stroke-dasharray="3,3" />` +
        `<text x="${padL - 6}" y="${(y + 4).toFixed(1)}" font-size="10.5" fill="#5D6B7E" text-anchor="end">${esc(label)}</text>`
      );
    }).join("");

    const bars = data.map((d, idx) => {
      const val = Number(d.value) || 0;
      const h = (val / maxVal) * innerH;
      const x = padL + idx * barSlot + (barSlot - barW) / 2;
      const y = padT + innerH - h;
      const fill = highlightLast && idx === data.length - 1 ? highlightColor : color;
      const valText = val > 0 ? (val >= 1000 ? `₹${(val / 1000).toFixed(1)}k` : `₹${Math.round(val)}`) : "";
      return (
        `<g>` +
        `<title>${esc(d.label)}: ${esc(DS.fmtINR(val))}</title>` +
        `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, h).toFixed(1)}" rx="6" fill="${val > 0 ? fill : "#EFEAD9"}" />` +
        (valText
          ? `<text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(12, y - 5).toFixed(1)}" font-size="10" font-weight="700" fill="#25344A" text-anchor="middle">${esc(valText)}</text>`
          : "") +
        `<text x="${(x + barW / 2).toFixed(1)}" y="${(height - 12).toFixed(1)}" font-size="10.5" fill="#5D6B7E" text-anchor="middle">${esc(d.label)}</text>` +
        `</g>`
      );
    }).join("");

    return `<svg viewBox="0 0 ${width} ${height}" width="100%" style="max-height:${height}px;display:block;" role="img" aria-label="${esc(opts.ariaLabel || "Sales chart")}">${yTicks}${bars}</svg>`;
  }

  function splitBarChart(parts, opts) {
    opts = opts || {};
    const total = parts.reduce((s, p) => s + Math.max(0, Number(p.value) || 0), 0);
    if (total <= 0) {
      return `<div class="muted" style="padding:10px 0;">No sales recorded in this period.</div>`;
    }
    const segs = parts
      .filter((p) => p.value > 0)
      .map((p) => {
        const pct = (p.value / total) * 100;
        return `<div title="${esc(p.label)}: ${esc(DS.fmtINR(p.value))}" style="width:${pct.toFixed(2)}%;background:${esc(p.color)};height:20px;"></div>`;
      })
      .join("");
    const legend = parts
      .map((p) => {
        const pct = total > 0 ? Math.round((p.value / total) * 100) : 0;
        return `<span><i class="legend-swatch" style="background:${esc(p.color)}"></i>${esc(p.label)}: <b>${esc(DS.fmtINR(p.value))}</b> (${pct}%)</span>`;
      })
      .join("");
    return `<div style="display:flex;width:100%;border-radius:999px;overflow:hidden;background:#EFEAD9;">${segs}</div><div class="chart-legend">${legend}</div>`;
  }

  DS.charts = { barChart, splitBarChart };
})(typeof window !== "undefined" ? window : globalThis);
