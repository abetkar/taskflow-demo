<script setup>
import { ref } from 'vue';
import { useAuthStore } from '../stores/auth.js';

const auth = useAuthStore();
const mode = ref('login');
const email = ref('');
const password = ref('');
const error = ref('');
const busy = ref(false);
const errorText = message => ({
  'Invalid credentials': 'Неправильний email або пароль.',
  'Invalid email or password': 'Некоректний email або пароль.',
  'Email already registered': 'Цю електронну адресу вже зареєстровано.',
  'Too many login attempts. Try again later': 'Забагато спроб входу. Спробуйте пізніше.',
})[message] ?? message;

async function submit() {
  error.value = '';
  busy.value = true;
  try {
    await auth.authenticate(mode.value, email.value, password.value);
  } catch (e) {
    error.value = e.status ? errorText(e.message) : 'Немає зв’язку із сервером.';
  } finally {
    busy.value = false;
    password.value = '';
  }
}

function changeMode() {
  mode.value = mode.value === 'login' ? 'register' : 'login';
  error.value = '';
  password.value = '';
}
</script>

<template>
  <div class="auth-page">
    <f7-block-title>{{ mode === 'login' ? 'Вхід' : 'Реєстрація' }}</f7-block-title>
    <f7-block strong class="auth-form">
      <p v-if="auth.notice" class="notice" role="status">{{ auth.notice }}</p>
      <form @submit.prevent="submit">
        <label>Email
          <input v-model="email" type="email" autocomplete="email" required maxlength="254" :disabled="busy">
        </label>
        <label>Пароль
          <input v-model="password" type="password" :autocomplete="mode === 'login' ? 'current-password' : 'new-password'" required minlength="12" maxlength="128" :disabled="busy">
        </label>
        <p v-if="mode === 'register'" class="hint">Пароль — від 12 до 128 символів.</p>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <button class="button button-fill" :disabled="busy" type="submit">
          {{ busy ? 'Зачекайте…' : mode === 'login' ? 'Увійти' : 'Створити акаунт' }}
        </button>
      </form>
      <f7-button :disabled="busy" @click="changeMode">
        {{ mode === 'login' ? 'Реєстрація' : 'Вже маю акаунт' }}
      </f7-button>
    </f7-block>
  </div>
</template>

<style scoped>
.auth-page{max-width:420px;margin:24px auto;padding:0 12px}
.auth-form{border-radius:14px}
form{display:grid;gap:14px}
label{display:grid;gap:6px;font-weight:600}
input{box-sizing:border-box;display:block;width:100%;padding:10px 12px;border:1px solid #9ca3af;border-radius:6px;color:inherit;background:var(--f7-page-bg-color,#f5f6fa);font:inherit;min-height:42px}
button{font-weight:600;cursor:pointer}
.hint{font-size:12px;margin:0;color:var(--f7-text-color-secondary,#64748b)}
.notice,.error{padding:10px 12px;border-radius:6px;margin:0 0 12px}
.notice{background:#e0eafc;color:#1d4ed8}
.error{color:#9f1239;background:#ffe4e6}
</style>
