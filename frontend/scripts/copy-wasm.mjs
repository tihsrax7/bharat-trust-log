import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public/scan", { recursive: true });
copyFileSync("node_modules/zxing-wasm/dist/reader/zxing_reader.wasm", "public/scan/zxing_reader.wasm");
