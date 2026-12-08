// Expo configures Metro for the pnpm monorepo itself; only Drizzle's .sql
// migrations need to be resolvable.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.sourceExts.push('sql');

module.exports = config;
