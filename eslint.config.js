// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // supabase/ holds Deno edge functions and SQL, not app code.
    ignores: ['dist/*', 'supabase/*'],
  },
  {
    rules: {
      // TypeScript already checks namespace members (tsc --noEmit); this rule
      // misses enums re-exported by expo-notifications.
      'import/namespace': 'off',
      // React Compiler rules, new in this ESLint config. The app predates them
      // (Date.now() in render, the "latest ref" pattern, loading state set in
      // effects). Kept as warnings to fix screen by screen, with device tests.
      'react-hooks/purity': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
]);
