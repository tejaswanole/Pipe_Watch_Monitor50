const Run = require('../models/Run');
const { computeSummaryStats } = require('../services/statsPure');

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildSvgBadge({ label, valueText, color }) {
  const leftWidth = Math.max(66, label.length * 7 + 16);
  const rightWidth = Math.max(66, valueText.length * 7 + 16);
  const totalWidth = leftWidth + rightWidth;
  const leftX = Math.round(leftWidth / 2);
  const rightX = Math.round(leftWidth + rightWidth / 2);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="20" role="img" aria-label="${escapeXml(label)}: ${escapeXml(valueText)}">
  <linearGradient id="pw-smooth" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="pw-clip">
    <rect width="${totalWidth}" height="20" rx="3" fill="#fff"/>
  </clipPath>
  <g clip-path="url(#pw-clip)">
    <rect width="${leftWidth}" height="20" fill="#555"/>
    <rect x="${leftWidth}" width="${rightWidth}" height="20" fill="${color}"/>
    <rect width="${totalWidth}" height="20" fill="url(#pw-smooth)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
    <text x="${leftX}" y="15" fill="#010101" fill-opacity=".3">${escapeXml(label)}</text>
    <text x="${leftX}" y="14">${escapeXml(label)}</text>
    <text x="${rightX}" y="15" fill="#010101" fill-opacity=".3">${escapeXml(valueText)}</text>
    <text x="${rightX}" y="14">${escapeXml(valueText)}</text>
  </g>
</svg>`;
}

async function getRepoBadge(req, res) {
  const owner = req.params.owner;
  const repoParam = req.params.repo || '';
  const repoName = repoParam.replace(/\.svg$/i, '');
  const repoFullName = `${owner}/${repoName}`;

  const runs = await Run.find({ repoFullName }).lean();
  const summary = computeSummaryStats(runs);
  const decided = summary.passedRuns + summary.failedRuns;

  let valueText = 'no data';
  let color = '#9f9f9f';

  if (decided > 0) {
    valueText = `${summary.successRate}% pass`;
    if (summary.successRate >= 85) color = '#2ea44f';
    else if (summary.successRate >= 60) color = '#dbab09';
    else color = '#d73a49';
  }

  const svg = buildSvgBadge({ label: 'pipewatch', valueText, color });
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  return res.status(200).send(svg);
}

module.exports = { getRepoBadge, buildSvgBadge };
