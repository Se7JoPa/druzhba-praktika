import { createApp } from 'vue';
import { Quasar, QBtn, QCard, QDialog, QForm, QInput, QSelect, QSpinner } from 'quasar';
import iconSet from 'quasar/icon-set/svg-material-icons';
import lang from 'quasar/lang/ru';
import 'quasar/dist/quasar.css';
import './style.css';
import App from './App.vue';

createApp(App)
  .use(Quasar, {
    iconSet,
    lang,
    components: { QBtn, QCard, QDialog, QForm, QInput, QSelect, QSpinner },
    config: { brand: { primary: '#076a58', negative: '#b5283d' } },
  })
  .mount('#app');
