import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import hooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist', '**/.expo', '**/node_modules', 'supabase/.temp', 'packages/shared/src/database.generated.ts'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['apps/**/*.{ts,tsx}'], ...hooks.configs.flat.recommended },
  { languageOptions: { globals: { ...globals.node, ...globals.browser, Deno: 'readonly', EdgeRuntime: 'readonly' } } },
  {
    rules: {
      '@typescript-eslint/no-require-imports': ['error', { allow: ['\\.(ttf|webp)$'] }], // o Metro só carrega fontes e imagens por require
      '@typescript-eslint/no-unused-expressions': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { ignoreRestSiblings: true, varsIgnorePattern: '^_', argsIgnorePattern: '^_' },
      ],
    },
  },
  prettier,
);
