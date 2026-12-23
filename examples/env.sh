# Source in a local development shell with tracing disabled.
export WRITER="$(node -p 'crypto.randomUUID()')"
export READER="$(node -p 'crypto.randomUUID()')"
export DENIED="$(node -p 'crypto.randomUUID()')"
export SALES="$(node -p 'crypto.randomUUID()')"
export BOOKING="$(node -p 'crypto.randomUUID()')"
export AUTHOR="$(node -p 'crypto.randomUUID()')"
export PUBLISHER="$(node -p 'crypto.randomUUID()')"
export AUDIENCE="$(node -p 'crypto.randomUUID()')"
export APPLICANT="$(node -p 'crypto.randomUUID()')"
export REVIEWER="$(node -p 'crypto.randomUUID()')"
export FEMTO_ACTORS="$(node -e '
const customers = allow => [{collection:"customers",allow}];
const write = ["read","create","update","search","page"];
console.log(JSON.stringify({
  roles:{
    manager: customers(write),
    reader: customers(["read"]),
    sales: [{collection:"customers",allow:write,where:{assignedTo:"$user.id"},fields:["name","referrerId"]}]
  },
  actors:[
    {id:"user_01",key:process.env.WRITER,roles:["manager"]},
    {id:"agent_reader",key:process.env.READER,roles:["reader"]},
    {id:"no_access",key:process.env.DENIED,roles:[]},
    {id:"author",key:process.env.AUTHOR,roles:[],actions:["draft-news"]},
    {id:"publisher",key:process.env.PUBLISHER,roles:[],actions:["preview-news","publish-news"]},
    {id:"audience",key:process.env.AUDIENCE,roles:[],actions:["read-news"]},
    {id:"applicant",key:process.env.APPLICANT,roles:[],actions:["submit-form","resubmit-form","my-application"]},
    {id:"reviewer",key:process.env.REVIEWER,roles:[],actions:["review-inbox","review-page","review-form"]},
    {id:"booking_bot",key:process.env.BOOKING,roles:[],actions:["cancel-reservation"]},
    {id:"sales_01",key:process.env.SALES,roles:["sales"]}
  ]
}))')"
