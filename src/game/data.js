// Static game data: actions, stations, recipes, levels.

export const ACTIONS = {
  cut: { word: 'לחתוך', icon: 'knife' },
  cook: { word: 'לבשל', icon: 'pot' },
  assemble: { word: 'להרכיב', icon: 'hands' },
  bake: { word: 'לאפות', icon: 'oven' },
  serve: { word: 'להגיש', icon: 'bell' },
  wash: { word: 'לשטוף', icon: 'sponge' },
};

// Short Hebrew names, shown on the stations the first time they appear and on hover.
export const STATION_NAMES = {
  board: 'קרש חיתוך', stove: 'כיריים', assembly: 'הרכבה', oven: 'תנור', window: 'הגשה', sink: 'כיור', pantry: 'מזווה',
};

export const STATION_TYPES = {
  board: { action: 'cut' },
  stove: { action: 'cook' },
  assembly: { action: 'assemble' },
  oven: { action: 'bake' },
  window: { action: 'serve' },
  sink: { action: 'wash' },
};

// How much work each action needs.
export const WORK = {
  cut: 3, // presses
  wash: 2, // presses
  assemble: 1,
  serve: 1,
  cookTime: 3.2, // seconds on the heat
  bakeTime: 3.6,
  stirBoost: 0.35, // seconds shaved off per stir press
  burnAfter: 6.5, // seconds a ready item may wait before burning (normal mode only)
};

export const RECIPES = {
  salad: {
    ingredients: [
      { type: 'tomato', steps: ['cut', 'assemble'] },
      { type: 'lettuce', steps: ['cut', 'assemble'] },
    ],
    after: ['serve'],
  },
  soup: {
    ingredients: [{ type: 'tomato', steps: ['cut', 'cook', 'assemble'] }],
    after: ['serve'],
  },
  burger: {
    ingredients: [
      { type: 'bun', steps: ['assemble'] },
      { type: 'patty', steps: ['cook', 'assemble'] },
      { type: 'lettuce', steps: ['cut', 'assemble'] },
    ],
    after: ['serve'],
  },
  pizza: {
    ingredients: [
      { type: 'dough', steps: ['assemble'] },
      { type: 'sauce', steps: ['assemble'] },
      { type: 'cheese', steps: ['assemble'] },
    ],
    after: ['bake', 'serve'],
  },
};

// Stars thresholds are dishes served. Durations are seconds in "רגיל"; "קל" gets +50%.
export const LEVELS = [
  { id: 1, kind: 'belt', recipes: ['salad'], stations: ['board', 'assembly', 'window'], maxOrders: 2, duration: 120, stars: [2, 4, 6] },
  { id: 2, kind: 'belt', recipes: ['salad', 'soup'], stations: ['board', 'stove', 'assembly', 'window'], maxOrders: 2, duration: 120, stars: [3, 5, 8] },
  { id: 3, kind: 'belt', recipes: ['soup', 'burger'], stations: ['board', 'stove', 'assembly', 'window', 'sink'], maxOrders: 2, duration: 130, stars: [3, 5, 8] },
  { id: 4, kind: 'belt', recipes: ['burger', 'salad'], stations: ['board', 'stove', 'assembly', 'window', 'sink'], maxOrders: 3, duration: 140, stars: [3, 5, 8] },
  { id: 5, kind: 'belt', recipes: ['pizza', 'burger'], stations: ['board', 'stove', 'assembly', 'oven', 'window', 'sink'], maxOrders: 3, duration: 150, stars: [3, 6, 9] },
  { id: 6, kind: 'carousel', recipes: ['salad', 'soup'], stations: ['board', 'stove', 'assembly', 'window', 'board', 'stove', 'assembly', 'sink'], maxOrders: 2, duration: 140, rotateEvery: 7, stars: [2, 5, 7] },
  { id: 7, kind: 'carousel', recipes: ['burger', 'pizza'], stations: ['board', 'stove', 'assembly', 'oven', 'window', 'sink', 'stove', 'assembly'], maxOrders: 3, duration: 150, rotateEvery: 6, stars: [2, 4, 6] },
  { id: 8, kind: 'carousel', recipes: ['salad', 'soup', 'burger', 'pizza'], stations: ['board', 'stove', 'assembly', 'oven', 'window', 'sink', 'board', 'assembly'], maxOrders: 3, duration: 160, rotateEvery: 5.5, stars: [3, 5, 8] },
];

export const CHEFS = [
  { id: 0, kind: 'bear', name: 'דובי', color: '#e8483b', dark: '#a8281f', light: '#ffd0c8' },
  { id: 1, kind: 'chick', name: 'אפרוחי', color: '#f2b318', dark: '#b07a00', light: '#fff0b8' },
  { id: 2, kind: 'frog', name: 'צפרדי', color: '#3dbb7b', dark: '#1f7e4e', light: '#c9f2dc' },
  { id: 3, kind: 'cat', name: 'חתולי', color: '#3c94dd', dark: '#1f5e99', light: '#cfe6fb' },
];
