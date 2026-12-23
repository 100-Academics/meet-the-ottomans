#!/usr/bin/env node
/**
 * Weapon & KPI balance audit CLI.
 *
 * Usage:
 *   npm run balance           # Print full balance tables for player weapons, troops, bosses, and battle KPIs
 *   npm run balance -- --check  # Also exit non-zero if any entry falls outside its target band
 */
import { createServer } from 'vite';

const checkOnly = process.argv.includes('--check');

const server = await createServer({
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true },
  optimizeDeps: { noDiscovery: true },
});

try {
  const mod = await server.ssrLoadModule('/src/util/weaponBalance.ts');
  const audit = mod.evaluateAllWeaponBalance();
  console.log(mod.formatWeaponBalanceReport(audit));
  if (checkOnly && !audit.passed) {
    process.exitCode = 1;
  }
} finally {
  await server.close();
}
