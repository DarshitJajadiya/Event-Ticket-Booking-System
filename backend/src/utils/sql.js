/**
 * SQL helpers shared by repositories.
 */

/** Escapes LIKE wildcards so user input is matched literally. */
function escapeLike(text) {
  return text.replace(/[\\%_]/g, '\\$&');
}

module.exports = { escapeLike };
