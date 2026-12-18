const fs = require("fs");
const path = require("path");

function loadState(file) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    console.warn("Could not read state file; starting fresh:", error.message);
  }
  return {
    after: 0,
    seenEvents: [],
    repliedMessages: [],
    cleanedRooms: [],
    repairRooms: [],
    activeCleanings: [],
    activeRepairs: [],
    handledNotices: []
  };
}

function saveState(file, state) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(state, null, 2));
}

function remember(list, value, max = 2000) {
  if (value === undefined || value === null) return;
  const key = String(value);
  if (!list.includes(key)) list.push(key);
  if (list.length > max) list.splice(0, list.length - max);
}

module.exports = { loadState, saveState, remember };
