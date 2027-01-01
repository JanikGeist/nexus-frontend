<script setup lang="ts">
import { ApiReference } from "@scalar/api-reference";
import "@scalar/api-reference/style.css";

// Each service serves its own auto-generated OpenAPI document at
// /api/<service>/openapi.json (behind the same oauth2-proxy gate). Listing them
// as sources gives Scalar a built-in document switcher. New endpoints/payloads
// appear automatically — the specs are generated from the live route table.
// withDefaultFonts off: Scalar would load Inter from fonts.scalar.com, which
// the CSP doesn't allow (TKT-127); it falls back to the system font.
const configuration = {
  withDefaultFonts: false,
  sources: [
    {
      title: "Files",
      slug: "files",
      url: "/api/files/openapi.json",
      default: true,
    },
    { title: "Sharing", slug: "sharing", url: "/api/sharing/openapi.json" },
    {
      title: "Notifications",
      slug: "notifications",
      url: "/api/notifications/openapi.json",
    },
    { title: "Meals", slug: "meals", url: "/api/meals/openapi.json" },
  ],
};
</script>

<template>
  <ApiReference :configuration="configuration" />
</template>
