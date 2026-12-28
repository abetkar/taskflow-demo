<script setup>
import { ref, onMounted } from 'vue';
import { api } from '../services/secureApi.js';
import { useAuthStore } from '../stores/auth.js';

const auth = useAuthStore();
const kind = ref('tasks');
const rows = ref([]);
const projects = ref([]);
const editing = ref(null);
const title = ref('');
const status = ref('todo');
const priority = ref('medium');
const description = ref('');
const projectId = ref(null);
const error = ref('');
const busy = ref(false);
const message = ref('');
const statusLabels = { todo: 'Нове', in_progress: 'У процесі', done: 'Виконано' };
const priorityLabels = { low: 'Низький', medium: 'Середній', high: 'Високий' };
const errorText = text => ({
  'Project is not empty': 'Проєкт не порожній. Спочатку видаліть його завдання.',
  'Project not found': 'Проєкт не знайдено.',
  'Not found': 'Запис не знайдено.',
  'Invalid text': 'Перевірте назву й опис.',
  'Invalid value': 'Некоректний статус або пріоритет.',
})[text] ?? text;

function reset() {
  editing.value = null;
  title.value = '';
  description.value = '';
  status.value = 'todo';
  priority.value = 'medium';
  projectId.value = null;
}

async function load() {
  const nextProjects = await api('/projects');
  const nextRows = kind.value === 'projects' ? nextProjects : await api('/tasks');
  projects.value = nextProjects;
  rows.value = nextRows;
}

async function run(action) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  message.value = '';
  try {
    await action();
  } catch (e) {
    error.value = e.status ? errorText(e.message) : 'Немає зв’язку із сервером.';
  } finally {
    busy.value = false;
  }
}

function changeKind() {
  rows.value = [];
  reset();
  return run(load);
}

function edit(row) {
  editing.value = row.id;
  title.value = row.title ?? row.name;
  description.value = row.description ?? '';
  status.value = row.status ?? 'todo';
  priority.value = row.priority ?? 'medium';
  projectId.value = row.project_id ?? row.projectId ?? null;
  error.value = '';
  message.value = '';
}

function save() {
  return run(async () => {
    const data = kind.value === 'projects' ? { name: title.value } : {
      title: title.value, description: description.value, status: status.value,
      priority: priority.value, project_id: projectId.value,
    };
    const base = `/${kind.value}`;
    await api(editing.value === null ? base : `${base}/${editing.value}`,
      editing.value === null ? 'POST' : 'PUT', data);
    reset();
    await load();
    message.value = 'Запис збережено.';
  });
}

function remove(id) {
  return run(async () => {
    await api(`/${kind.value}/${id}`, 'DELETE');
    reset();
    await load();
    message.value = 'Запис видалено.';
  });
}

function projectName(id) {
  return projects.value.find(p => p.id === id)?.name ?? 'Без проєкту';
}

onMounted(() => run(load));
</script>

<template>
  <div class="workspace">
    <f7-block strong class="workspace-panel">
      <div class="account">
        <div>
          <h2>Приватний робочий простір</h2>
          <p>{{ auth.user.email }}</p>
        </div>
        <f7-button :disabled="busy" @click="run(() => auth.logout())">Вийти</f7-button>
      </div>
      <label>Розділ
        <select v-model="kind" :disabled="busy" @change="changeKind">
          <option value="tasks">Завдання</option>
          <option value="projects">Проєкти</option>
        </select>
      </label>
      <form @submit.prevent="save">
        <fieldset :disabled="busy">
          <label>Назва
            <input v-model="title" required :maxlength="kind === 'projects' ? 100 : 150">
          </label>
          <template v-if="kind === 'tasks'">
            <label>Опис
              <textarea v-model="description" maxlength="2000" rows="2"></textarea>
            </label>
            <div class="fields">
              <label>Статус
                <select v-model="status">
                  <option value="todo">Нове</option>
                  <option value="in_progress">У процесі</option>
                  <option value="done">Виконано</option>
                </select>
              </label>
              <label>Пріоритет
                <select v-model="priority">
                  <option value="low">Низький</option>
                  <option value="medium">Середній</option>
                  <option value="high">Високий</option>
                </select>
              </label>
            </div>
            <label>Проєкт
              <select v-model="projectId">
                <option :value="null">Без проєкту</option>
                <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </label>
          </template>
          <div class="actions">
            <button class="button button-fill" type="submit">{{ editing === null ? 'Створити' : 'Зберегти' }}</button>
            <button class="button" type="button" @click="reset">Скасувати</button>
          </div>
        </fieldset>
      </form>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-else-if="busy" role="status">Зачекайте…</p>
      <p v-else-if="message" class="notice" role="status">{{ message }}</p>
      <p v-if="!busy && !rows.length" class="muted">Немає записів</p>
    </f7-block>
    <f7-list v-if="rows.length" strong inset>
      <f7-list-item v-for="row in rows" :key="row.id" :title="row.title ?? row.name"
        :subtitle="kind === 'tasks' ? (statusLabels[row.status] ?? row.status) + ' · ' + (priorityLabels[row.priority] ?? row.priority) : undefined"
        :text="kind === 'tasks' ? [row.description, projectName(row.project_id ?? row.projectId)].filter(Boolean).join(' · ') : undefined">
        <template #after>
          <div class="list-actions">
            <f7-button :disabled="busy" @click="edit(row)">Ред.</f7-button>
            <f7-button color="red" :disabled="busy" @click="remove(row.id)">Вид.</f7-button>
          </div>
        </template>
      </f7-list-item>
    </f7-list>
  </div>
</template>

<style scoped>
.workspace{max-width:800px;margin:20px auto;padding:0 14px 32px}
.workspace-panel{border-radius:14px}
.account{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:20px}
.account h2{font-size:19px;margin:0 0 6px}
.account p{margin:0;overflow-wrap:anywhere}
.account .button{flex:0 0 auto}
label{display:grid;gap:6px;font-weight:600}
input,textarea,select{display:block;width:100%;box-sizing:border-box;min-height:42px;padding:9px 12px;border:1px solid #9ca3af;border-radius:6px;background:var(--f7-page-bg-color,#f5f6fa);color:inherit;font:inherit}
textarea{resize:vertical}
fieldset{border:0;padding:0;margin:15px 0 0;min-width:0;display:grid;gap:12px}
.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.actions,.list-actions{display:flex;gap:8px}
.actions .button{flex:1;font-weight:600;cursor:pointer}
.notice,.error{padding:10px 12px;border-radius:6px;margin:14px 0 0}
.notice{color:#065f46;background:#d1fae5}
.error{color:#9f1239;background:#ffe4e6}
.muted{color:var(--f7-text-color-secondary,#64748b)}
@media(max-width:480px){.account{align-items:flex-start;flex-direction:column}.fields{grid-template-columns:1fr}.list-actions{gap:0}}
</style>
