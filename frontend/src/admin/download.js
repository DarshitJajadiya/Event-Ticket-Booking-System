// Byte order mark, so Excel reads the file as UTF-8 (names, ₹).
const BOM = '﻿';

/** Saves `text` as a CSV file called `filename`, without a round trip to the server. */
export function downloadCsv(filename, text) {
  const url = URL.createObjectURL(new Blob([BOM, text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
