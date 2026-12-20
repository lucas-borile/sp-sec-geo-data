/* One CSV contract for every export: UTF-8 BOM, semicolons, quoted cells. */
window.SPCsv = (() => {
  'use strict';

  function cell(value) {
    let text = String(value ?? '');
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  }

  function encode(rows) {
    return '\ufeff' + rows.map(row => row.map(cell).join(';')).join('\r\n');
  }

  function download(name, rows) {
    const csv = encode(rows);
    const url = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return csv;
  }

  return {cell, encode, download};
})();
