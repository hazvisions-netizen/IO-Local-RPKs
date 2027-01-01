#!/usr/bin/env node
// Build a deterministic Lens hosted-app RPK. The format is a plain ZIP archive.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

export function pack(folder) {
  const files = fs.readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => {
      if (!entry.isFile() || entry.name.startsWith(".") || ["README.md", "TASKS.md"].includes(entry.name) || entry.name.includes(".test.")) return false;
      const relative = path.relative(folder, path.join(entry.parentPath, entry.name));
      return !relative.split(path.sep).includes("previous-versions");
    })
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)).split(path.sep).join("/"))
    .sort();
  if (!files.includes("manifest.json") || !files.includes("main.js")) throw new Error("App folder must contain manifest.json and main.js");
  const parts = [], index = [];
  let offset = 0;
  for (const name of files) {
    const data = fs.readFileSync(path.join(folder, name));
    const packed = zlib.deflateRawSync(data);
    const title = Buffer.from(name);
    const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0);
    common.writeUInt16LE(0x0800, 2);
    common.writeUInt16LE(8, 4);
    common.writeUInt16LE(0x21, 8);
    common.writeUInt32LE(zlib.crc32(data), 10);
    common.writeUInt32LE(packed.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(title.length, 22);
    const local = Buffer.alloc(14);
    local.writeUInt32LE(offset, 10);
    parts.push(Buffer.from("PK\x03\x04", "latin1"), common, title, packed);
    index.push(Buffer.from("PK\x01\x02\x14\x03", "latin1"), common, local, title);
    offset += 30 + title.length + packed.length;
  }
  const directory = Buffer.concat(index), end = Buffer.alloc(22);
  end.write("PK\x05\x06", "latin1");
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , appArg, outputArg] = process.argv;
  if (!appArg || !outputArg) {
    console.error("Usage: node tools/pack-rpk.mjs <app-folder> <output.rpk>");
    process.exitCode = 2;
  } else {
    const app = path.resolve(appArg), output = path.resolve(outputArg);
    const data = pack(app);
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, data);
    console.log(`${output}  ${data.length} bytes`);
  }
}
