# Source in a local development shell with tracing disabled.
export WRITER="$(node -p 'crypto.randomUUID()')"
export READER="$(node -p 'crypto.randomUUID()')"
export DENIED="$(node -p 'crypto.randomUUID()')"
export FEMTO_ACTORS="$(node -e '
const actor = (id, key, allow) => ({id,key,grants:[{collection:"customers",allow}]});
console.log(JSON.stringify([
  actor("user_01",process.env.WRITER,["read","create","update"]),
  actor("agent_reader",process.env.READER,["read"]),
  actor("no_access",process.env.DENIED,[])
]))')"
