<script setup>
const props = defineProps({
  count: {
    type: Number,
    required: true,
  },
  label: {
    type: String,
    default: '',
  },
});
</script>

<template>
  <div class="tf3-stat">
    <span class="tf3-stat-label">{{ label }}</span>
    <strong>{{ props.count }}</strong>
  </div>
</template>
