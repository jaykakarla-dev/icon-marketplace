// Tiny JSON-collection helper built on top of store.js.
// Each "collection" is a JSON file in /data holding an array of records.
const store = require('./store');

function all(file) {
  const data = store.read(file, []);
  return Array.isArray(data) ? data : [];
}

function save(file, arr) {
  store.write(file, arr);
  return arr;
}

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function create(file, obj) {
  const arr = all(file);
  const item = { id: genId(), createdAt: new Date().toISOString(), ...obj };
  arr.unshift(item);
  save(file, arr);
  return item;
}

function update(file, id, patch) {
  const arr = all(file);
  const i = arr.findIndex((x) => x.id === id);
  if (i < 0) return null;
  arr[i] = { ...arr[i], ...patch, id: arr[i].id, createdAt: arr[i].createdAt };
  save(file, arr);
  return arr[i];
}

function remove(file, id) {
  const arr = all(file);
  const next = arr.filter((x) => x.id !== id);
  save(file, next);
  return next.length !== arr.length;
}

function find(file, id) {
  return all(file).find((x) => x.id === id) || null;
}

module.exports = { all, save, create, update, remove, find, genId };
