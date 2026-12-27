import { reactive } from 'vue';
import { useTasksStore } from '../store/tasks';
import { useProjectsStore } from '../store/projects';
import { readSnapshot, writeSnapshot } from './database';

export const persistenceState = reactive({
  status: 'loading',
  error: '',
  canRetry: false,
  lastSavedAt: null,
});

let taskStore;
let projectStore;
let enabled = false;
let writing = false;
let scheduled = false;
let revision = 0;
let savedRevision = 0;
let lastRequestedSnapshot = '';

function serializeSnapshot() {
  return JSON.stringify({
    tasks: taskStore.tasks,
    projects: projectStore.projects,
    nextProjectId: projectStore.nextProjectId,
  });
}

async function flushChanges() {
  if (!enabled || writing) return;
  writing = true;

  try {
    while (savedRevision < revision) {
      const targetRevision = revision;
      const snapshot = JSON.parse(lastRequestedSnapshot);

      await writeSnapshot(snapshot);
      savedRevision = targetRevision;
      persistenceState.lastSavedAt = new Date();
    }

    persistenceState.status = 'saved';
    persistenceState.error = '';
    persistenceState.canRetry = false;
  } catch (error) {
    console.error('TaskFlow: збереження не вдалося:', error);
    persistenceState.status = 'error';
    persistenceState.error = 'Не вдалося записати зміни. Поки що вони є лише в пам’яті.';
    persistenceState.canRetry = true;
  } finally {
    writing = false;
  }
}

function requestSave(force = false) {
  if (!enabled) return;

  const snapshot = serializeSnapshot();
  if (!force && snapshot === lastRequestedSnapshot) return;

  lastRequestedSnapshot = snapshot;
  revision += 1;
  persistenceState.status = 'saving';
  persistenceState.error = '';
  persistenceState.canRetry = false;

  void flushChanges();
}

function onStoreChanged() {
  if (scheduled) return;
  scheduled = true;

  queueMicrotask(() => {
    scheduled = false;
    requestSave();
  });
}

export function retrySave() {
  if (!enabled || !persistenceState.canRetry) return;
  requestSave(true);
}

export async function initializePersistence(pinia) {
  taskStore = useTasksStore(pinia);
  projectStore = useProjectsStore(pinia);

  try {
    const snapshot = await readSnapshot();

    if (snapshot.initialized) {
      const nextAvailableId = snapshot.projects.reduce((nextId, project) => {
        const match = /^project-(\d+)$/.exec(String(project.id));
        return match ? Math.max(nextId, Number(match[1]) + 1) : nextId;
      }, 1);

      const nextProjectId =
        Number.isSafeInteger(snapshot.nextProjectId) &&
        snapshot.nextProjectId >= nextAvailableId
          ? snapshot.nextProjectId
          : nextAvailableId;

      projectStore.$patch({ projects: snapshot.projects, nextProjectId });
      taskStore.$patch({ tasks: snapshot.tasks });
    } else {
      await writeSnapshot(JSON.parse(serializeSnapshot()));
      persistenceState.lastSavedAt = new Date();
    }

    lastRequestedSnapshot = serializeSnapshot();
    enabled = true;
    persistenceState.status = 'saved';

    const options = { detached: true, flush: 'sync' };
    taskStore.$subscribe(onStoreChanged, options);
    projectStore.$subscribe(onStoreChanged, options);
  } catch (error) {
    console.error('TaskFlow: IndexedDB недоступна:', error);
    enabled = false;
    persistenceState.status = 'error';
    persistenceState.error =
      'Не вдалося відкрити або відновити локальні дані. Застосунок працює в тимчасовому режимі.';
    persistenceState.canRetry = false;
  }
}