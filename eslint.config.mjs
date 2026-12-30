import tsParser from '@typescript-eslint/parser';
import communityNodesPlugin from '@n8n/eslint-plugin-community-nodes';

export default [
  {
    files: ['nodes/**/*.ts', 'credentials/**/*.ts'],
    languageOptions: {
      parser: tsParser,
      ecmaVersion: 2022,
      sourceType: 'module',
    },
    plugins: {
      '@n8n/community-nodes': communityNodesPlugin,
    },
    rules: {
      ...communityNodesPlugin.configs.recommended.rules,
    },
  },
];
