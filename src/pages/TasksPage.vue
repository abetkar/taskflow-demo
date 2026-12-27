<script setup>
import { computed, nextTick, ref } from 'vue';
import { storeToRefs } from 'pinia';
import AppTabbar from '../components/AppTabbar.vue';
import TaskCard from '../components/TaskCard.vue';
import TaskForm from '../components/TaskForm.vue';
import TaskListControls from '../components/TaskListControls.vue';
import { useTasksStore } from '../store/tasks';
import { useProjectsStore } from '../store/projects';
import { persistenceState, retrySave } from '../services/persistence';
import '../css/task-components.css';
import '../css/task-form.css';
import '../css/task-list.css';
import '../css/persistence.css';

const saveMessage = computed(() => {
  switch (persistenceState.status) {
    case 'saving':
      return 'Зберігаємо зміни…';
    case 'saved':
      return 'Усі зміни збережено.';
    case 'error':
      return persistenceState.error;
    default:
      return 'Завантажуємо локальні дані…';
  }
});

const taskStore = useTasksStore();
const projectStore = useProjectsStore();

const {
  tasks,
  visibleTasks,
  searchText,
  selectedStatus,
  selectedPriority,
  selectedProject,
  sortOrder,
} = storeToRefs(taskStore);

const { projects } = storeToRefs(projectStore);

const formVisible = ref(false);
const editingId = ref(null);
const formAnchor = ref(null);
const selectedTaskId = ref(null);
const feedback = ref('');
const newProjectTitle = ref('');
const newProjectError = ref('');

const editingTask = computed(
  () => tasks.value.find((task) => task.id === editingId.value) ?? null,
);

const projectStats = computed(() =>
  projects.value.map((project) => ({
    ...project,
    taskCount: tasks.value.filter((task) => task.projectId === project.id).length,
  })),
);

function handleTaskSelect(id) {
  selectedTaskId.value = id;
}

async function scrollToForm() {
  await nextTick();
  formAnchor.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function createTask() {
  editingId.value = null;
  formVisible.value = true;
  feedback.value = '';
  await scrollToForm();
}

async function editTask(id) {
  editingId.value = id;
  formVisible.value = true;
  feedback.value = '';
  await scrollToForm();
}

function cancelForm() {
  formVisible.value = false;
  editingId.value = null;
}

function saveTask(values) {
  const isEditing = editingId.value !== null;
  const saved = isEditing
    ? taskStore.updateTask({ ...values, id: editingId.value })
    : taskStore.addTask(values);

  if (!saved) {
    feedback.value = 'Не вдалося зберегти завдання. Перевірте дані форми.';
    return;
  }

  const action = isEditing ? 'оновлено' : 'створено';
  feedback.value = 'Завдання «' + values.title + '» ' + action + '.';
  cancelForm();
}

function handleDelete(id) {
  const task = tasks.value.find((item) => item.id === id);
  if (!task) return;

  const confirmed = window.confirm('Видалити завдання «' + task.title + '»?');
  if (!confirmed || !taskStore.deleteTask(id)) return;

  if (editingId.value === id) cancelForm();
  if (selectedTaskId.value === id) selectedTaskId.value = null;

  feedback.value = 'Завдання «' + task.title + '» видалено.';
}

function createProject() {
  const project = projectStore.addProject(newProjectTitle.value);

  if (!project) {
    newProjectError.value = 'Введіть унікальну назву від 3 до 40 символів.';
    return;
  }

  newProjectTitle.value = '';
  newProjectError.value = '';
  selectedProject.value = project.id;
}
</script>

<template>
  <f7-page name="tasks" class="tf3-page">
    <f7-navbar title="Мої завдання" />

    <div class="tf3-container">
      <section class="tf3-hero">
        <div class="tf3-eyebrow">TASKFLOW / TASK MANAGER</div>
        <h1>Керування завданнями і проєктами</h1>
        <p>Створюйте проєкти й упорядковуйте завдання.</p>
        <button type="button" class="tf5-btn tf5-btn--primary tf5-new" @click="createTask">
          + Додати завдання
        </button>
      </section>

      <section class="tf5-panel tf6-project-panel" aria-label="Проєкти">
        <h2>Мої проєкти</h2>

        <div class="tf6-project-list">
          <span v-for="project in projectStats" :key="project.id" class="tf6-project-pill">
            {{ project.title }} <strong>{{ project.taskCount }}</strong>
          </span>
        </div>

        <form class="tf6-project-form" @submit.prevent="createProject">
          <label>
            Назва нового проєкту
            <input
              v-model="newProjectTitle"
              type="text"
              maxlength="40"
              placeholder="Наприклад: Лабораторні"
              @input="newProjectError = ''"
            />
          </label>
          <button type="submit" class="tf5-btn tf5-btn--primary">
            Створити проєкт
          </button>
        </form>

        <p v-if="newProjectError" class="tf5-error" role="alert">
          {{ newProjectError }}
        </p>
      </section>

      <p v-if="feedback" class="tf4-feedback" role="status">{{ feedback }}</p>

      <section v-if="formVisible" ref="formAnchor" class="tf4-form-section">
        <TaskForm
          :key="editingId ?? 'new'"
          :task="editingTask"
          :projects="projects"
          @save="saveTask"
          @cancel="cancelForm"
        />
      </section>

      <TaskListControls
        v-model:search="searchText"
        v-model:status="selectedStatus"
        v-model:priority="selectedPriority"
        v-model:project="selectedProject"
        v-model:sort="sortOrder"
        :projects="projects"
        @reset="taskStore.resetFilters"
      />

<section
  class="tf7-persistence"
  :class="'tf7-persistence--' + persistenceState.status"
  role="status"
>
  <strong>Локальне збереження</strong>
  <span>{{ saveMessage }}</span>

  <button
    v-if="persistenceState.canRetry"
    type="button"
    class="tf5-btn"
    @click="retrySave"
  >
    Повторити збереження
  </button>
</section>

      <section class="tf3-section">
        <div class="tf3-section-heading">
          <div>
            <div class="tf3-eyebrow">TASK LIST</div>
            <h2>Список завдань</h2>
          </div>
          <div class="tf3-counter">
            Показано: {{ visibleTasks.length }} із {{ tasks.length }}
          </div>
        </div>

        <div v-if="visibleTasks.length" class="tf3-task-grid">
          <TaskCard
            v-for="task in visibleTasks"
            :key="task.id"
            :task="task"
            :project-title="projectStore.projectTitle(task.projectId)"
            :editable="true"
            :selected="selectedTaskId === task.id"
            @status-change="taskStore.setTaskStatus"
            @priority-change="taskStore.setTaskPriority"
            @task-select="handleTaskSelect"
            @edit="editTask"
            @delete="handleDelete"
          />
        </div>

        <div v-else class="tf5-empty">
          <p>За поточними умовами завдань не знайдено.</p>
          <button type="button" class="tf5-btn" @click="taskStore.resetFilters">
            Показати всі завдання
          </button>
        </div>
      </section>
    </div>

    <template #fixed>
      <AppTabbar active="tasks" />
    </template>
  </f7-page>
</template>