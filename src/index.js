require("dotenv").config();

const { createApi } = require("./api");
const { loadState } = require("./state");
const { HotelAgent } = require("./agent");

async function main() {
  const api = createApi();
  const stateFile = process.env.STATE_FILE || "./data/state.json";
  const intervalMs = Math.max(2000, Number(process.env.POLL_INTERVAL_MS || 3000));
  const dryRun = String(process.env.DRY_RUN || "true").toLowerCase() !== "false";
  const state = loadState(stateFile);

  const agent = new HotelAgent(api, state, stateFile, dryRun);
  await agent.run(intervalMs);
}

main().catch(error => {
  console.error("Fatal error:", error.response?.data || error.message);
  process.exitCode = 1;
});
