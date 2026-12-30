<script setup>
import {onMounted,onUnmounted,ref} from 'vue';
import {useAuthStore} from './stores/auth.js';
import AuthPage from './pages/AuthPage.vue';
import SecureWorkspace from './pages/SecureWorkspace.vue';
import KanbanPage from './pages/KanbanPage.vue';
const auth=useAuthStore(),error=ref(''),view=ref('board');
const unauthorized=()=>{auth.reset('Сесію завершено. Увійдіть повторно.');view.value='board';};
async function restore(){error.value='';try{await auth.restore();}catch{error.value='Не вдалося перевірити сесію. Відновіть зв’язок.';}}
async function logout(){try{await auth.logout();view.value='board';}catch{error.value='Не вдалося вийти. Відновіть зв’язок.';}}
onMounted(async()=>{window.addEventListener('taskflow:unauthorized',unauthorized);await restore();});
onUnmounted(()=>window.removeEventListener('taskflow:unauthorized',unauthorized));
</script>
<template><f7-app name="TaskFlow" id="com.taskflow.app" theme="auto"><f7-view main><f7-page>
<f7-navbar title="TaskFlow"/>
<f7-block v-if="!auth.ready">Перевірка сесії:</f7-block>
<f7-block v-else-if="error" role="alert">{{error}} <f7-button fill @click="restore">Повторити</f7-button></f7-block>
<template v-else-if="auth.authenticated">
 <div class="board-nav"><strong>{{auth.user.email}}</strong><div><f7-button @click="view='board'">Дошка</f7-button><f7-button @click="view='workspace'">Завдання і проєкти</f7-button><f7-button @click="logout">Вийти</f7-button></div></div>
 <KanbanPage v-if="view==='board'" :owner="auth.user.id" :key="auth.user.id"/>
 <SecureWorkspace v-else :key="auth.user.id"/>
</template><AuthPage v-else/>
</f7-page></f7-view></f7-app></template>
<style scoped>.board-nav{max-width:1100px;margin:20px auto;display:flex;align-items:center;justify-content:space-between;padding:14px 20px;border-radius:14px;background:var(--f7-block-strong-bg-color,#fff);gap:10px;flex-wrap:wrap}.board-nav>div{display:flex;flex-wrap:wrap;gap:8px}</style>
