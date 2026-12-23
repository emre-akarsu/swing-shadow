// Outfits of the mannequin figure. Plain colour combinations of our own: no player names, no brand marks.
export const OUTFITS = [
  { id: 'red-navy', name: 'Red and navy', colors: { shirt: '#c8323a', shorts: '#1f2c55', shoes: '#f2f4f7', socks: '#f2f4f7', band: '#c8323a' } },
  { id: 'yellow-black', name: 'Yellow and black', colors: { shirt: '#f4c61f', shorts: '#202228', shoes: '#33363d', socks: '#f2f4f7', band: '#202228' } },
  { id: 'blue-white', name: 'Blue and white', colors: { shirt: '#1f6fd0', shorts: '#f4f6f9', shoes: '#1f6fd0', socks: '#f4f6f9', band: '#f4f6f9' } },
  { id: 'all-white', name: 'All white', colors: { shirt: '#f7f9fc', shorts: '#eef1f5', shoes: '#f7f9fc', socks: '#f7f9fc', band: '#dfe4ea' } },
  { id: 'green-grey', name: 'Green and grey', colors: { shirt: '#237a50', shorts: '#8b929b', shoes: '#d8dce1', socks: '#f2f4f7', band: '#237a50' } },
];

export const outfitById = (id) => OUTFITS.find((o) => o.id === id) ?? OUTFITS[0];
