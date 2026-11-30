const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const srcDir = 'C:\\Users\\USER\\Documents\\grosir-app';
const destDir = 'C:\\Users\\USER\\.gemini\\antigravity\\scratch\\grosir-app';
const zipPath = 'C:\\Users\\USER\\.gemini\\antigravity\\scratch\\grosir-app.zip';

function copyDirRecursive(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

console.log('Copying to scratch...');
copyDirRecursive(srcDir, destDir);
console.log('Copied files to scratch directory.');

if (fs.existsSync(zipPath)) {
  fs.unlinkSync(zipPath);
}

console.log('Compressing zip archive...');
execSync(`powershell -NoProfile -Command "Compress-Archive -Path '${destDir}\\*' -DestinationPath '${zipPath}' -Force"`);
console.log('Zip created successfully at', zipPath);
