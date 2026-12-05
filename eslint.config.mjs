import { prettier, sharedRules } from "@nexusofconstructs/config/eslint";
import withNuxt from "./.nuxt/eslint.config.mjs";

// Nuxt's config plus the rules every Nexus TypeScript repo shares; Prettier last,
// so its formatting wins over any stylistic rule.
export default withNuxt(
  { rules: sharedRules },
  // Plain Node scripts have no type information, and the TypeScript rule then
  // reports every variable as "only used as a type"; ESLint's own rule checks them.
  {
    files: ["scripts/**/*.mjs"],
    rules: {
      "@typescript-eslint/no-unused-vars": "off",
      "no-unused-vars": "error",
    },
  },
).append(prettier);
