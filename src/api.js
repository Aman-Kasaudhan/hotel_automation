const axios = require("axios");

function createApi() {
  const baseURL = process.env.API_BASE_URL;
  const key = process.env.API_KEY;

  if (!baseURL || !key) {
    throw new Error("Set API_BASE_URL and API_KEY in your .env file.");
  }

  return axios.create({
    baseURL,
    timeout: 15000,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json"
    }
  });
}

async function getJson(api, path) {
  const response = await api.get(path);
  return response.data;
}

// async function postJson(api, path, body, dryRun) {
//   if (dryRun) {
//     console.log(`[DRY RUN] POST ${path}`, JSON.stringify(body));
//     return { dry_run: true };
//   }
//   const response = await api.post(path, body);
//   return response.data;
// }


async function postJson(api,path,body,dryRun){
  console.log("POST REQUEST:",path,JSON.stringify(body));

  if(dryRun){
    console.log("[DRY RUN] Request skipped");
    return {dry_run:true};
  }

  try{
    const response=await api.post(path,body);
    console.log("POST SUCCESS:",path,response.status);
    console.log("RESPONSE:",JSON.stringify(response.data));
    return response.data;
  }catch(error){
    console.error("POST FAILED:",path);
    console.error("STATUS:",error.response?.status);
    console.error("ERROR:",error.response?.data||error.message);
    throw error;
  }
}


module.exports = { createApi, getJson, postJson };
