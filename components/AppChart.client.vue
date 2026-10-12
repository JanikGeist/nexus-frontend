<script setup lang="ts">
import VueApexCharts from "vue3-apexcharts";
import type { ApexOptions } from "apexcharts";

defineProps<{
  type?: NonNullable<ApexOptions["chart"]>["type"];
  height?: number | string;
  options: ApexOptions;
  series: unknown[];
}>();
</script>

<template>
  <VueApexCharts v-bind="$props" />
</template>
