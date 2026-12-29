import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const inputDirectory = process.env.MAKEFUN_INPUT_DIR || "/input";
const outputDirectory = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const inputName = readdirSync(inputDirectory)[0];
const data = readFileSync(join(inputDirectory, inputName));

// Walk the bytes backwards once, hashing each line as it is crossed.
// The first time a line is met on this walk is its last occurrence, so
// kept lines are copied into the tail of the output buffer as they are
// found and end up in input order. Lines of one or two bytes have exact
// bitmap tables; longer lines use an open-addressing table whose slots
// hold a kept line's start, length and hash, with equality always
// confirmed byte for byte so crafted hash collisions cannot fool it.
let tableSize = 1024;
while (tableSize < (1 << 21) && tableSize * 4 < data.length) tableSize <<= 1;
const mask = tableSize - 1;
const slots = new Int32Array(tableSize);
const lengths = new Int32Array(tableSize);
const hashes = new Uint32Array(tableSize);
const oneByte = new Uint8Array(256);
const twoBytes = new Uint8Array(65536);
const output = Buffer.allocUnsafe(data.length);
let writePosition = data.length;

function keepLine(start: number, end: number, hash: number) {
  const length = end - start;
  if (length === 1) {
    if (oneByte[data[start]]) return;
    oneByte[data[start]] = 1;
  } else if (length === 2) {
    const key = (data[start] << 8) | data[start + 1];
    if (twoBytes[key]) return;
    twoBytes[key] = 1;
  } else {
    const mixed = (hash ^ length ^ (hash >>> 13)) >>> 0;
    let slot = mixed & mask;
    while (slots[slot] !== 0) {
      if (hashes[slot] === mixed && lengths[slot] === length) {
        const other = slots[slot] - 1;
        let same = true;
        for (let i = 0; i < length; i++) {
          if (data[start + i] !== data[other + i]) {
            same = false;
            break;
          }
        }
        if (same) return;
      }
      slot = (slot + 1) & mask;
    }
    slots[slot] = start + 1;
    lengths[slot] = length;
    hashes[slot] = mixed;
  }
  writePosition -= length + 1;
  for (let i = 0; i <= length; i++) {
    output[writePosition + i] = data[start + i];
  }
}

let end = data.length - 1;
let hash = 2166136261;
for (let i = end - 1; i >= 0; i--) {
  const byte = data[i];
  if (byte === 10) {
    keepLine(i + 1, end, hash);
    end = i;
    hash = 2166136261;
  } else {
    hash = Math.imul(hash ^ byte, 16777619);
  }
}
keepLine(0, end, hash);

writeFileSync(
  join(outputDirectory, inputName.replace(/\.in$/, ".out")),
  output.subarray(writePosition),
);
