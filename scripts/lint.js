const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");

const files = [
  "server.js",
  ...["lib", "public/js", "test", "scripts"].flatMap((dir) => {
    const full = path.join(root, dir);

    if (!fs.existsSync(full)) return [];

    return fs
      .readdirSync(full)
      .filter((file) => file.endsWith(".js"))
      .map((file) => path.join(dir, file));
  }),
];

let failed = false;

for (const file of files) {
  const result = spawnSync(
    process.execPath,
    ["--check", path.join(root, file)],
    { encoding: "utf8" },
  );

  if (result.status !== 0) {
    failed = true;
    console.error(`\nSyntax error in: ${file}`);
    if (result.stderr) console.error(result.stderr);
    if (result.stdout) console.error(result.stdout);
  } else {
    console.log(`OK: ${file}`);
  }
}

if (failed) {
  console.error("\nLint failed. Fix the errors above.");
  process.exit(1);
}

console.log(`\nLint passed! Checked ${files.length} JavaScript files.`);
