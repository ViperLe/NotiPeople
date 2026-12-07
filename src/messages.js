'use strict';

/**
 * Thay cac bien {user}, {channel}, {from}, {to} trong mau tin nhan.
 */
function render(template, vars) {
  if (typeof template !== 'string' || template.length === 0) return '';
  return template.replace(/\{(\w+)\}/g, (match, key) => {
    const value = vars[key];
    return value === undefined || value === null ? match : String(value);
  });
}

/**
 * Rut gon ten kenh / ten nguoi de tin nhan khong bi qua dai.
 */
function short(text, max = 80) {
  const s = String(text || '');
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

module.exports = { render, short };
