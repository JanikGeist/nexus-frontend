import { prettier, sharedRules } from "@janikgeist/nexus-config/eslint";
import withNuxt from "./.nuxt/eslint.config.mjs";

// Nuxt's config plus the rules every Nexus TypeScript repo shares; Prettier last,
// so its formatting wins over any stylistic rule.
export default withNuxt({ rules: sharedRules }).append(prettier);
