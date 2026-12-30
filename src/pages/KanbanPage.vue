<script setup>
import {ref,computed,onMounted,onUnmounted} from 'vue';
import {readBoard,enqueue,discard} from '../services/boardDb.js';
import {syncBoard} from '../services/syncBoard.js';
import {isStatusConflict} from '../services/statusConflict.js';
import {session} from '../services/secureApi.js';
const props=defineProps({owner:{type:String,required:true}});
const cards=ref([]),pending=ref([]),online=ref(navigator.onLine),busy=ref(false),error=ref('');
const labels={todo:'Нові',in_progress:'У роботі',done:'Виконано'};
const problems=computed(()=>pending.value.filter(x=>x.issue));
const conflictCount=computed(()=>pending.value.filter(isStatusConflict).length);
const visible=computed(()=>cards.value.map(card=>{
 const edit=pending.value.find(x=>x.taskId===card.id&&!x.issue);
 return edit?{...card,status:edit.status,waiting:true}:card;
}));
const locked=id=>pending.value.some(x=>x.taskId===id);
async function load(){const b=await readBoard(props.owner);cards.value=b.cards;pending.value=b.pending;}
async function synchronize(){
 if(!online.value||busy.value)return;
 busy.value=true;error.value='';
 try{await syncBoard(props.owner,session.get());await load();}
 catch(e){error.value=e.status===401?'Увійдіть повторно.':'Не вдалося синхронізувати. Повторіть після відновлення зв’язку.';}
 finally{busy.value=false;}
}
async function move(card,event){
 const status=event.target.value;if(status===card.status||locked(card.id)) return;
 try{await enqueue(props.owner,card,status);await load();if(online.value)await synchronize();}
 catch{error.value='Не вдалося записати намір.';await load();}
}
async function resolve(edit){await discard(props.owner,edit);await load();if(online.value)await synchronize();}
function network(){online.value=navigator.onLine;if(online.value)synchronize();}
onMounted(async()=>{window.addEventListener('online',network);window.addEventListener('offline',network);await load();await synchronize();});
onUnmounted(()=>{window.removeEventListener('online',network);window.removeEventListener('offline',network);});
</script>
<template>
 <div class="board">
   <header><h2>Kanban-дошка TaskFlow</h2><div class="tools"><span :class="online?'online':'offline'">{{online?'Онлайн':'Офлайн'}}</span><b>Черга: {{pending.length}}</b><b>Конфлікти: {{conflictCount}}</b><button class="button button-fill" :disabled="busy||!online" @click="synchronize">Синхронізувати</button></div></header>
   <div v-if="error" class="problem">{{error}}</div>
   <div class="problem" v-for="edit in problems" :key="edit.opId"><b>{{edit.title}} — {{edit.issue}}</b><p>Ваш вибір: {{labels[edit.status]}} · версія {{edit.version}}</p><button class="button" @click="resolve(edit)">{{isStatusConflict(edit)?'Прийняти стан сервера':'Прибрати намір'}}</button></div>
   <p v-if="!visible.length">Немає карток.</p>
   <div class="columns"><section v-for="(label,status) in labels" :key="status"><h3>{{label}} · {{visible.filter(c=>c.status===status).length}}</h3><article v-for="card in visible.filter(c=>c.status===status)" :key="card.id"><b>{{card.title}}</b><p>Версія: {{card.status_version}} <span v-if="card.waiting" class="offline">Очікує</span></p><label>Статус<select :value="card.status" :disabled="busy||locked(card.id)" @change="move(card,$event)"><option v-for="(name,value) in labels" :value="value" :key="value">{{name}}</option></select></label></article></section></div>
 </div>
</template>
<style scoped>
.board{max-width:1100px;margin:20px auto;padding:20px;border-radius:14px;background:var(--f7-block-strong-bg-color,#fff);box-shadow:0 1px 5px #64748b30}
header{display:flex;justify-content:space-between;align-items:center;gap:14px;margin-bottom:18px;flex-wrap:wrap}.tools{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.online,.offline{display:inline-block;border-radius:8px;padding:5px 9px;background:#d1fae5;color:#065f46}.offline{background:#fef3c7;color:#92400e}
.columns{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.columns section{border:1px solid #cbd5e1;padding:12px;border-radius:10px;background:var(--f7-page-bg-color,#f5f7fb);min-height:200px}.columns h3{margin:0 0 12px}article{padding:12px;border:1px solid #9ca3af;border-radius:8px;margin-bottom:12px;background:var(--f7-block-strong-bg-color,#fff)}select{display:block;width:100%;min-height:40px;padding:8px;border:1px solid #9ca3af;border-radius:6px;color:inherit;background:var(--f7-page-bg-color,#f5f7fb)}.problem{background:#ffe4e6;color:#9f1239;margin:10px 0;padding:12px;border-radius:8px}.problem button{border:1px solid #9f1239}@media(max-width:650px){.columns{grid-template-columns:1fr}}
</style>
