import js from "@eslint/js";
import hooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

// Le code d'avant ESLint donne 48 avertissements. « npm run lint » en fixe le nombre maximal
// (--max-warnings) : le baisser à chaque correction, ne jamais l'augmenter.
export default tseslint.config(
  { ignores: ["dist", "src-tauri", "relais", "scripts"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  hooks.configs.flat.recommended,
  {
    rules: {
      "react-hooks/purity": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/static-components": "warn",
      "react-hooks/use-memo": "warn",
      "@typescript-eslint/no-unused-expressions": "warn",
      "@typescript-eslint/no-unused-vars": "warn",
      "no-useless-assignment": "warn",
      "prefer-const": "warn",
    },
  },
);
