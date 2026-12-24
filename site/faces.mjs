// The plain colours of a look, and a face drawn from them. Apart from the figures of cubes, so that a page can show
// a face without loading what draws the world.
export const SKINS = ['#f3d3b8', '#e9c0a0', '#d9a883', '#c18a63', '#9c6b4a', '#7a5038', '#f8e0cf', '#b57c58'];
export const DYES = ['#2f2530', '#5a3a2e', '#8f5a38', '#d8a24e', '#b5482f', '#b9b4c4', '#5b6fa8', '#d98aa8', '#27406b', '#2f7a72', '#7b5ea8', '#c23b4e', '#f0e2c8', '#3f7a4c', '#e8762c', '#8fd0e8'];
export const TOPS = ['#5b86c4', '#d9604f', '#5f8f63', '#e9b44f', '#7b5ea8', '#3f8d84', '#f0e2c8', '#4a4868'];

// A face as small as a stamp, in the skin, hair and clothes of a look.
export function faceHtml(look) {
  const [skin, hair, dye, top, , hat] = [...look].map(digit => parseInt(digit, 36)), cells = [], put = (x, y, w, h, color) => cells.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}"/>`);
  const side = hair > 2 && hair < 16 ? 5 : 2;
  const shirt = TOPS[top] || '#8f4f7f', mane = DYES[dye];
  put(2, 9, 8, 3, shirt); put(3, 3, 6, 6, SKINS[skin]); if (hair) { put(2, 1, 8, 2, mane); put(2, 3, 1, side, mane); put(9, 3, 1, side, mane); } put(4, 5, 1, 2, '#2a2030'); put(7, 5, 1, 2, '#2a2030');
  if (hat === 4 || hat === 18) { const band = hat === 4 ? '#3c3a52' : '#f6ecd6', cup = hat === 4 ? '#e9695c' : '#5fc4b8'; put(2, 0, 8, 1, band); put(1, 1, 1, 3, band); put(10, 1, 1, 3, band); put(1, 4, 2, 3, cup); put(9, 4, 2, 3, cup); }
  else if (hat === 3) { put(3, 0, 2, 3, '#f6f0ea'); put(7, 0, 2, 3, '#f6f0ea'); } else if (hat) put(hat === 2 ? 1 : 2, 1, hat === 2 ? 10 : 8, 2, HATS[hat] || '#d9604f');
  return `<svg class="face" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">${cells.join('')}</svg>`;
}
const HATS = { 1:'#d9604f', 2:'#e0c38f', 5:'#ffd36e', 6:'#7b5ea8', 7:'#5b86c4', 8:'#f2c14e', 9:'#3c3a52', 16:'#c23b4e', 17:'#2f4f86' };
