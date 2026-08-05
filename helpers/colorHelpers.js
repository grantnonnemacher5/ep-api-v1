const epColors = [ 
  "#f4a717", // vibrant yellow
  "#de3163", // cerise
  "#0077FF", // azure
  "#00a693",  // persian green
  "#c2b280", // ecru
  "#cc83cd", // soft purple
  "#006d6f", // salmon pink
  "#e2758f", // muted pink
  "#F2C45A", // mustard yellow // 2024
  "#7A7F5B", // deep purple
  "#4d1618", // maroon
  "#243238", // dark slate gray
  "#54B2D2", // sky blue
  "#8B3F9F", // olive green // 2024
  "#8E44AD", // indigo
  "#FF99CC", // pastel pink
  "#33B5E5", // bright blue
  "#FF69B4", // hot pink
  "#0099CC", // teal blue
  "#66CC00", // lime green
  "#FFA07A", // light salmon
  "#8B0A1A", // dark red
  "#45B3FA", // cerulean
  "#F8E231", // lemon yellow
  "#C0392B", // crimson red
  "#d0ddb7", // pale olive
  "#FFC107", // amber
  "#483c32", // taupe
  "#9B59B6"  // amethyst
]

/**
 * Lightens a hex color by a given percentage.
 *
 * @param {string} hex - The hex color code to lighten.
 * @param {number} percent - The percentage to lighten the color (0-100).
 * @returns {string} - The lightened hex color code.
 */
function lightenColor(hex, percent) {
  // Remove the leading '#' if present
  hex = hex.replace(/^#/, '');

  // Parse the r, g, b values
  const num = parseInt(hex, 16);
  let r = (num >> 16) & 255;
  let g = (num >> 8) & 255;
  let b = num & 255;

  // Calculate the amount to lighten
  const amount = Math.round(2.55 * percent);

  // Increase the RGB values, ensuring they don't exceed 255
  r = Math.min(255, r + amount);
  g = Math.min(255, g + amount);
  b = Math.min(255, b + amount);

  // Convert back to a hex string
  return `#${(r << 16 | g << 8 | b).toString(16).padStart(6, '0')}`;
}

module.exports = {
  epColors,
  lightenColor
}