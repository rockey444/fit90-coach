// Staging module: no automatic writes, no credentials embedded.
// Pass an authenticated Supabase JS v2 client from the future login UI.
export function createFit90Sync(client) {
  async function owner() {
    const {data,error}=await client.auth.getUser();
    if(error || !data?.user) throw error || new Error("Sign in first");
    return data.user.id;
  }
  async function read() {
    const userId=await owner();
    const {data,error}=await client.from("fit90_state").select("state,revision,updated_at").eq("user_id",userId).maybeSingle();
    if(error) throw error;
    return {userId,row:data};
  }
  async function write(snapshot, expectedRevision, expectedUserId) {
    const userId=await owner();
    if(userId!==expectedUserId) throw new Error("Account changed; sync cancelled");
    if(!snapshot || typeof snapshot.profile!=="object" || !snapshot.profile || typeof snapshot.days!=="object" || !snapshot.days || Array.isArray(snapshot.days)) throw new Error("Invalid Fit90 snapshot");
    // Explicit allowlist of top-level app data; credentials and photos are separate.
    const state=JSON.parse(JSON.stringify({profile:snapshot.profile,days:snapshot.days}));
    const row={state,updated_at:new Date().toISOString()};
    const table=client.from("fit90_state");
    let result;
    if(expectedRevision===null) {
      result=await table.insert({...row,user_id:userId,revision:1}).select("revision,updated_at").single();
    } else {
      if(!Number.isSafeInteger(expectedRevision)||expectedRevision<1) throw new Error("Invalid revision");
      result=await table.update({...row,revision:expectedRevision+1}).eq("user_id",userId).eq("revision",expectedRevision).select("revision,updated_at").maybeSingle();
    }
    if(result.error) {
      if(result.error.code==="23505") throw new Error("Cloud data already exists; reload before merging");
      throw result.error;
    }
    if(!result.data) throw new Error("Cloud data changed; reload before merging");
    return result.data;
  }
  return {read,write};
}
