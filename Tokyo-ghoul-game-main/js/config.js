/* Общий лидерборд и аккаунты — Firebase-проект tokyoghoul-d9ad9.
   LEADERBOARD_URL: Realtime Database (пустые кавычки '' = таблица только на этом устройстве).
   FIREBASE_CONFIG: настройки веб-приложения для входа через Google (ключ apiKey не секретный). */
window.LEADERBOARD_URL = 'https://tokyoghoul-d9ad9-default-rtdb.europe-west1.firebasedatabase.app';
window.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCcRHtdRs0_8VjpV-m2eP-EZWYDOZ8xbqc',
  // На сайте вход идёт через этот же адрес (vercel.json пересылает /__/auth на Firebase),
  // иначе браузеры блокируют обмен данными между vercel.app и firebaseapp.com.
  authDomain: /\.vercel\.app$/.test(location.hostname) ? location.host : 'tokyoghoul-d9ad9.firebaseapp.com',
  databaseURL: 'https://tokyoghoul-d9ad9-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'tokyoghoul-d9ad9',
  storageBucket: 'tokyoghoul-d9ad9.firebasestorage.app',
  messagingSenderId: '458863545100',
  appId: '1:458863545100:web:1cc3a18f332b9bbfeb5729'
};
