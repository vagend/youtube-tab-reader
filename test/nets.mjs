import fs from 'fs'; import { loadNets } from '../web/reader.js';
const W = new URL('../web/', import.meta.url).pathname;
export const nets = await loadNets(n => { const b = fs.readFileSync(W + n + '.bin'); return [JSON.parse(fs.readFileSync(W + n + '.json')), b.buffer.slice(b.byteOffset, b.byteOffset + b.length)]; });
