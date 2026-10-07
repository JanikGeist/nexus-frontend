<script setup lang="ts">
import VueApexCharts from "vue3-apexcharts";
import type { ApexOptions } from "apexcharts";

defineProps<{
  type?: string;
  height?: number | string;
  options: ApexOptions;
  series: unknown[];
}>();
</script>

<template>
  <VueApexCharts v-bind="$props" />
</template>
