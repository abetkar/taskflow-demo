<script setup>
import { computed, ref } from 'vue';
import { storeToRefs } from 'pinia';
import AppTabbar from '../components/AppTabbar.vue';
import TaskCard from '../components/TaskCard.vue';
import { useTasksStore } from '../store/tasks';
import { useProjectsStore } from '../store/projects';
import '../css/task-components.css';
import '../css/task-list.css';

const taskStore = useTasksStore();
const projectStore = useProjectsStore();

const { totalTasks, completedTasks, progressTasks, activeTasks } = storeToRefs(taskStore);
const { projectCount } = storeToRefs(projectStore);

const selectedTaskId = ref(null);

const plannedTasks = computed(
  () => totalTasks.value - progressTasks.value - completedTasks.value,
);

const completionPercent = computed(() => {
  if (!totalTasks.value) return 0;
  return Math.round((completedTasks.value / totalTasks.value) * 100);
});

function handleTaskSelect(id) {
  selectedTaskId.value = id;
}
</script>

<template>
  <f7-page name="home" class="tf3-page">
    <f7-navbar title="TaskFlow">
      <f7-nav-right>
        <f7-link href="/about/">Про застосунок</f7-link>
      </f7-nav-right>
    </f7-navbar>
    <f7-block><f7-link href="/server-data/" class="button button-fill">Серверні дані</f7-link></f7-block>

    <div class="tf3-container">
      <section class="tf3-hero">
        <div class="tf3-eyebrow">TASKFLOW / DASHBOARD</div>
        <h1>Панель керування</h1>
        <p>Контролюйте виконання завдань і пріоритети. Проєктів: {{ projectCount }}.</p>

        <label class="dashboard-progress">
          <span>Виконано: {{ completionPercent }}%</span>
          <progress :value="completionPercent" max="100"></progress>
        </label>
      </section>

      <section class="tf3-stat-grid" aria-label="Статистика завдань">
        <div class="tf3-stat">
          <span class="tf3-stat-label">Усього завдань</span>
          <strong>{{ totalTasks }}</strong>
        </div>
        <div class="tf3-stat">
          <span class="tf3-stat-label">У роботі</span>
          <strong>{{ progressTasks }}</strong>
        </div>
        <div class="tf3-stat">
          <span class="tf3-stat-label">Виконано</span>
          <strong>{{ completedTasks }}</strong>
        </div>
        <div class="tf3-stat">
          <span class="tf3-stat-label">Заплановано</span>
          <strong>{{ plannedTasks }}</strong>
        </div>
      </section>

      <section class="tf3-section">
        <div class="tf3-section-heading">
          <div>
            <div class="tf3-eyebrow">PRIORITY TASKS</div>
            <h2>Актуальні завдання</h2>
          </div>
          <f7-button href="/tasks/" outline small>Переглянути всі</f7-button>
        </div>

        <div v-if="activeTasks.length" class="tf3-task-grid">
          <TaskCard
            v-for="task in activeTasks"
            :key="task.id"
            :task="task"
            :project-title="projectStore.projectTitle(task.projectId)"
            :selected="selectedTaskId === task.id"
            @task-select="handleTaskSelect"
            @status-change="taskStore.setTaskStatus"
            @priority-change="taskStore.setTaskPriority"
          />
        </div>

        <div v-else class="tf3-empty">Наразі всі завдання виконані.</div>
      </section>
    </div>

    <template #fixed>
      <AppTabbar active="home" />
    </template>
  </f7-page>
</template>

<style scoped>
.dashboard-progress {
  display: grid;
  gap: 8px;
  margin-top: 20px;
}

.dashboard-progress progress {
  width: 100%;
  height: 12px;
  accent-color: #56d9c4;
}
</style>