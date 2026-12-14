#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {performance} from 'node:perf_hooks';

const startMs = performance.now();
const ROOT = process.cwd();
const findings = [];

const SECRET_ENV_NAME_PATTERN =
  /^VITE_.*(SECRET|API_KEY|PRIVATE_KEY|ACCESS_KEY|TOKEN|PASSWORD|PASSCODE|CREDENTIAL|AUTH_KEY|SIGNING_KEY)/i;

const SECRET_VALUE_PATTERNS = [
  {name: 'Google API key', regex: /\bAIza[0-9A-Za-z\-_]{35}\b/g},
  {name: 'OpenAI/Stripe secret key', regex: /\bsk-[0-9A-Za-z]{20,}\b/g},
  {name: 'GitHub PAT', regex: /\bghp_[0-9A-Za-z]{30,}\b/g},
  {name: 'AWS Access Key', regex: /\bAKIA[0-9A-Z]{16}\b/g},
  {name: 'Private Key PEM', regex: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/g},
];

const UNSAFE_DOM_SINKS = [
  {name: 'dangerouslySetInnerHTML', regex: /\bdangerouslySetInnerHTML\b/g},
  {name: 'innerHTML assignment', regex: /\.innerHTML\s*=/g},
  {name: 'outerHTML assignment', regex: /\.outerHTML\s*=/g},
  {name: 'document.write', regex: /\bdocument\.write\s*\(/g},
  {name: 'eval call', regex: /\beval\s*\(/g},
];

// 1. Check runtime process.env for secret-like VITE_* keys
for (const [key, val] of Object.entries(process.env)) {
  if (SECRET_ENV_NAME_PATTERN.test(key) && String(val ?? '').trim() !== '') {
    findings.push(`Prohibited secret-like client env var in process.env: ${key}`);
  }
}

// 2. Check .env* files
const envFiles = fs
  .readdirSync(ROOT)
  .filter((name) => name === '.env' || name.startsWith('.env.'));

for (const file of envFiles) {
  const fullPath = path.join(ROOT, file);
  const content = fs.readFileSync(fullPath, 'utf8');
  const lines = content.split(/\r?\n/);
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) return;
    const varName = trimmed.slice(0, eqIndex).trim();
    if (SECRET_ENV_NAME_PATTERN.test(varName)) {
      findings.push(`${file}:${idx + 1} defines secret-like client variable "${varName}"`);
    }
  });
}

// 3. Scan src/, index.html, server.ts, and dist/ (if built)
function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, {withFileTypes: true});
  const out = [];
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full));
    } else if (/\.(ts|tsx|js|mjs|cjs|html)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const filesToScan = [
  ...walkFiles(path.join(ROOT, 'src')),
  ...walkFiles(path.join(ROOT, 'dist')),
  ...(fs.existsSync(path.join(ROOT, 'index.html')) ? [path.join(ROOT, 'index.html')] : []),
  ...(fs.existsSync(path.join(ROOT, 'server.ts')) ? [path.join(ROOT, 'server.ts')] : []),
];

for (const file of filesToScan) {
  const rel = path.relative(ROOT, file);
  const content = fs.readFileSync(file, 'utf8');

  for (const pat of SECRET_VALUE_PATTERNS) {
    if (pat.regex.test(content)) {
      findings.push(`${rel}: Potential hardcoded ${pat.name} detected`);
    }
    pat.regex.lastIndex = 0;
  }

  // Only check source files (not minified vendor chunks) for raw DOM sink names
  if (!rel.startsWith(`dist${path.sep}assets`)) {
    for (const sink of UNSAFE_DOM_SINKS) {
      if (sink.regex.test(content)) {
        findings.push(`${rel}: Unsafe DOM sink "${sink.name}" detected`);
      }
      sink.regex.lastIndex = 0;
    }

    // Detect any VITE_* secret-like reference in source code (excluding the pattern checker itself)
    if (rel !== path.join('src', 'lib', 'security.ts')) {
      const viteMatches = content.match(/\bVITE_[A-Z0-9_]+\b/g) ?? [];
      for (const match of viteMatches) {
        if (SECRET_ENV_NAME_PATTERN.test(match)) {
          findings.push(`${rel}: References prohibited secret-like client env "${match}"`);
        }
      }
    }
  }
}

const elapsedMs = (performance.now() - startMs).toFixed(2);

if (findings.length > 0) {
  console.error(`Security check FAILED in ${elapsedMs}ms with ${findings.length} finding(s):`);
  for (const item of findings) {
    console.error(`  - ${item}`);
  }
  process.exit(1);
}

console.log(
  `Security check PASSED (${filesToScan.length} file(s) scanned in ${elapsedMs}ms; 0 secret leaks, 0 unsafe sinks).`,
);
