// Настройки праздника. Меняйте здесь.
window.PARTY_CONFIG = {
  url: "https://tnybxjsgampmfunvsqfr.supabase.co",
  key: "sb_publishable_Jjr2Uix1gHFdGWCNFBGY9g_E93YyTUZ",
  room: "prazdnik-2026",          // название комнаты (канала)
  title: "С Новым годом!",        // заголовок на экране входа
  // сколько украшений каждого вида может повесить один гость
  limits: { total: 8 },          // сколько украшений всего может повесить один гость (любых: игрушки, гирлянды, надписи, фонарики, подарки)
  bannerChoices: [10, 11, 4, 7, 5], // надписи в карусели: 3 позитивные (b10, b11, b04) и 2 с подколкой (b07, b05)
  snowRoundSeconds: 20,           // длительность раунда «Снежный шар» (секунды)
  fireworksForHappy: 50,          // после стольких залпов от гостей само появится «С Новым годом!» и финальный салют (0 — выключить)
  knocksPerPerson: 80,            // сколько ударов в дверь нужно на одного гостя
  // музыка для каждой сцены (файлы в assets/music)
  music: {
    lobby: "assets/music/lobby.mp3",       // Holiday Cocktail Hour
    tree: "assets/music/tree.mp3",         // Cozy Christmas Eve
    door: "assets/music/door.mp3",         // Cozy Christmas Eve (короткая)
    dedmoroz: "assets/music/dedmoroz.mp3", // Mid-Century Christmas Swing — когда дверь открылась
    room: "assets/music/room.mp3",         // Cocktail Hour Carol
    snow: "assets/music/snow.mp3",         // Новогодний вальс
    window: "assets/music/window.mp3"      // Toast to the New Year
  },
  musicVolume: 0.32
};
