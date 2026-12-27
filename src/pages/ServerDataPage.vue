<template>
  <f7-page name="server-data">
    <f7-navbar title="Серверні дані" back-link="Назад" />
    <f7-block class="server-data">
      <header class="intro">
        <div><span class="eyebrow">TASKFLOW / D1</span><h1>Серверні дані</h1><p>Проєкти й завдання у Cloudflare D1. Локальні дані TaskFlow не змінюються.</p></div>
        <button class="primary" :disabled="busy" @click="load">Оновити дані</button>
      </header>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-else-if="busy" class="notice" role="status">Завантаження...</p>
      <p v-else-if="message" class="notice" role="status">{{ message }}</p>
      <section class="stats" aria-label="Статистика">
        <div v-for="item in statItems" :key="item.key"><span>{{ item.label }}</span><strong>{{ stats[item.key] }}</strong></div>
      </section>
      <section class="d1-panel">
        <h2>Проєкти <span class="count">{{ projects.length }}</span></h2>
        <form @submit.prevent="saveProject">
          <label>Назва проєкту<input v-model="project.name" required maxlength="100" placeholder="Навчальний проєкт" /></label>
          <label>Опис проєкту<textarea v-model="project.description" maxlength="2000" rows="2" placeholder="Опис" /></label>
          <div class="actions"><button class="primary" type="submit" :disabled="busy">{{ projectId ? 'Зберегти проєкт' : 'Додати проєкт' }}</button><button type="button" :disabled="busy" @click="resetProject">Скасувати</button></div>
        </form>
        <p v-if="!projects.length" class="muted">Проєктів поки немає.</p>
        <div class="cards">
          <article v-for="p in projects" :key="p.id" data-kind="project">
            <h3>{{ p.name }}</h3><p v-if="p.description">{{ p.description }}</p>
            <div class="actions"><button :disabled="busy" @click="editProject(p)">Редагувати</button><button class="danger" :disabled="busy" @click="removeProject(p)">Видалити</button></div>
          </article>
        </div>
      </section>
      <section class="d1-panel">
        <h2>Завдання <span class="count">{{ tasks.length }}</span></h2>
        <form @submit.prevent="saveTask">
          <label>Назва завдання<input v-model="task.title" required maxlength="150" placeholder="Реалізувати CRUD" /></label>
          <label>Опис завдання<textarea v-model="task.description" maxlength="2000" rows="2" placeholder="Опис" /></label>
          <div class="fields">
            <label>Статус<select aria-label="Статус" v-model="task.status"><option v-for="(label, value) in statusLabels" :key="value" :value="value">{{ label }}</option></select></label>
            <label>Пріоритет<select aria-label="Пріоритет" v-model="task.priority"><option v-for="(label, value) in priorityLabels" :key="value" :value="value">{{ label }}</option></select></label>
            <label>Проєкт<select aria-label="Проєкт" v-model="task.projectId"><option :value="null">Без проєкту</option><option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option></select></label>
            <label>Термін виконання<input v-model="task.dueDate" type="date" /></label>
          </div>
          <div class="actions"><button class="primary" type="submit" :disabled="busy">{{ taskId ? 'Зберегти завдання' : 'Додати завдання' }}</button><button type="button" :disabled="busy" @click="resetTask">Скасувати</button></div>
        </form>
        <form class="filters" @submit.prevent="load">
          <label>Пошук за назвою<input v-model="filters.q" maxlength="150" placeholder="Назва завдання" /></label>
          <label>Фільтр за статусом<select aria-label="Фільтр за статусом" v-model="filters.status"><option value="">Усі статуси</option><option v-for="(label, value) in statusLabels" :key="value" :value="value">{{ label }}</option></select></label>
          <div class="actions"><button type="submit" :disabled="busy">Застосувати</button><button type="button" :disabled="busy" @click="clearFilters">Скинути</button></div>
        </form>
        <p v-if="!tasks.length" class="muted">Завдань за поточними умовами немає.</p>
        <div class="cards">
          <article v-for="t in tasks" :key="t.id" data-kind="task">
            <div class="task-head"><h3>{{ t.title }}</h3><span :class="['badge', t.status]">{{ statusLabels[t.status] }}</span></div>
            <p v-if="t.description">{{ t.description }}</p>
            <p class="muted">{{ priorityLabels[t.priority] }} · {{ projectName(t.projectId) }} · {{ t.dueDate || 'Без терміну' }}</p>
            <div class="actions"><button :disabled="busy" @click="editTask(t)">Редагувати</button><button class="danger" :disabled="busy" @click="removeTask(t)">Видалити</button></div>
          </article>
        </div>
      </section>
    </f7-block>
  </f7-page>
</template>
<script setup>
import { onMounted, ref } from 'vue';
import { projectsApi, tasksApi, statisticsApi } from '../services/d1-client.js';
const statusLabels = {todo:'Заплановано', in_progress:'У роботі', done:'Виконано'};
const priorityLabels = {low:'Низький', medium:'Середній', high:'Високий'};
const statItems = [{key:'total',label:'Усього завдань'},{key:'todo',label:'Заплановано'},{key:'in_progress',label:'У роботі'},{key:'done',label:'Виконано'}];
const stats = ref({total:0,todo:0,in_progress:0,done:0});
const projects = ref([]), tasks = ref([]), busy = ref(false), error = ref(''), message = ref('');
const projectId = ref(null), taskId = ref(null);
const newProject = () => ({name:'', description:''});
const newTask = () => ({title:'', description:'', status:'todo', priority:'medium', projectId:null, dueDate:''});
const project = ref(newProject()), task = ref(newTask());
const filters = ref({q:'', status:''});
async function execute(action, success) {
  if (busy.value) return;
  busy.value = true; error.value = ''; message.value = '';
  try { await action(); message.value = success; }
  catch (e) { error.value = e.message; }
  finally { busy.value = false; }
}
async function refresh() {
  const [p,t,s] = await Promise.all([projectsApi.list(), tasksApi.list(filters.value), statisticsApi()]);
  projects.value=p; tasks.value=t; stats.value=s;
  if (task.value.projectId && !p.some(x => x.id === task.value.projectId)) task.value.projectId = null;
}
const load = () => execute(refresh, 'Дані отримано з D1.');
onMounted(load);
function clearFilters() { filters.value = {q:'', status:''}; return load(); }
function resetProject() { projectId.value=null; project.value=newProject(); }
function resetTask() { taskId.value=null; task.value=newTask(); }
function editProject(p) { projectId.value=p.id; project.value={name:p.name, description:p.description}; }
function editTask(t) { taskId.value=t.id; task.value={title:t.title, description:t.description, status:t.status, priority:t.priority, projectId:t.projectId, dueDate:t.dueDate || ''}; }
function projectName(id) { return projects.value.find(p=>p.id===id)?.name || 'Без проєкту'; }
const saveProject = () => execute(async () => {
  if (projectId.value) await projectsApi.update(projectId.value, project.value);
  else await projectsApi.create(project.value);
  resetProject(); await refresh();
}, 'Проєкт збережено.');
const saveTask = () => execute(async () => {
  if (taskId.value) await tasksApi.update(taskId.value, task.value);
  else await tasksApi.create(task.value);
  resetTask(); await refresh();
}, 'Завдання збережено.');
function removeProject(p) {
  if (!window.confirm('Видалити проєкт «' + p.name + '»? Завдання залишаться.')) return;
  return execute(async()=>{await projectsApi.remove(p.id); if(projectId.value===p.id) resetProject(); await refresh();},'Проєкт видалено.');
}
function removeTask(t) {
  if (!window.confirm('Видалити завдання «' + t.title + '»?')) return;
  return execute(async()=>{await tasksApi.remove(t.id); if(taskId.value===t.id) resetTask(); await refresh();},'Завдання видалено.');
}
</script>
<style scoped>
.server-data{max-width:1100px;margin:18px auto;padding:0 16px 40px;color:#e9f1fb;font-size:14px}
.intro,.d1-panel,.stats>div{background:#142236;border:1px solid #294760;border-radius:14px;padding:18px}
.intro{background:linear-gradient(120deg,#17334d,#111c2e);display:flex;justify-content:space-between;align-items:center;gap:18px}
.eyebrow{color:#55c8e6;font-size:11px;font-weight:700;letter-spacing:.1em}
h1{font-size:27px;margin:7px 0}h2{font-size:19px;margin:0 0 14px}h3{font-size:16px;margin:0}p{margin:8px 0;color:#b9c9dc;overflow-wrap:anywhere}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:16px 0}
.stats span{display:block;color:#b9c9dc;font-size:12px}.stats strong{display:block;font-size:26px;margin-top:8px}
.d1-panel{margin:16px 0}.count{font-size:12px;color:#55c8e6}.server-data form{display:grid;gap:12px;margin:0 0 15px}
.server-data label{display:grid;gap:6px;font-weight:600;color:#cad8e7}
.server-data input,.server-data textarea,.server-data select,.server-data button{box-sizing:border-box;min-height:42px;width:100%;padding:9px 12px;border:1px solid #3b5770;border-radius:8px;background:#0e192a;color:#e9f1fb;font:inherit}
.server-data input[type=date]{color-scheme:dark}.server-data textarea{resize:vertical}
.server-data button{background:#20354b;font-weight:600;cursor:pointer}.server-data button.primary{background:#1387ac;color:white;border-color:#249bbd}.server-data button.danger{border-color:#b95768;color:#ffb2bc}
.server-data button:disabled{opacity:.5;cursor:default}.intro button{width:auto;white-space:nowrap}
.fields,.cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.actions{display:flex;gap:8px}.actions button{flex:1}.cards article{background:#101c2c;border:1px solid #2b465c;border-radius:10px;padding:14px;min-width:0}
.cards .actions{margin-top:12px}.task-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.badge{border-radius:20px;background:#29456e;color:#d9eaff;padding:5px 10px;font-size:11px;white-space:nowrap}.badge.in_progress{background:#65491e;color:#ffde9a}.badge.done{background:#1b5848;color:#a9f5d7}
.error,.notice{padding:12px;border:1px solid #2f857d;background:#143b40;color:#b6f5e4;border-radius:8px}.error{border-color:#c85e68;background:#492735;color:#ffd2d7}.muted{color:#9fb4cc}
.filters{border-top:1px solid #34506b;padding-top:14px}.server-data h3{overflow-wrap:anywhere}
@media(max-width:620px){.intro{align-items:stretch;flex-direction:column}.intro button{width:100%}.stats{grid-template-columns:repeat(2,1fr)}.fields,.cards{grid-template-columns:1fr}.actions{flex-wrap:wrap}.actions button{min-width:124px}.server-data{padding:0 10px 30px}}
</style>
