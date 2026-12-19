// Supabase Edge Function: snowballz-ai
// Configure provider secrets in Supabase Edge Function secrets; never put keys in GitHub.
// Supported secrets: GROQ_API_KEY, GEMINI_API_KEY, MISTRAL_API_KEY, OPENROUTER_API_KEY, DEEPSEEK_API_KEY, OPENAI_API_KEY, VENICE_API_KEY.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const providers: Record<string,{url:string;key:string;defaultModel:string}> = {
  groq:{url:"https://api.groq.com/openai/v1/chat/completions",key:"GROQ_API_KEY",defaultModel:"llama-3.3-70b-versatile"},
  gemini:{url:"https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",key:"GEMINI_API_KEY",defaultModel:"gemini-2.5-flash"},
  mistral:{url:"https://api.mistral.ai/v1/chat/completions",key:"MISTRAL_API_KEY",defaultModel:"mistral-small-latest"},
  openrouter:{url:"https://openrouter.ai/api/v1/chat/completions",key:"OPENROUTER_API_KEY",defaultModel:"deepseek/deepseek-chat-v3-0324:free"},
  deepseek:{url:"https://api.deepseek.com/chat/completions",key:"DEEPSEEK_API_KEY",defaultModel:"deepseek-chat"},
  chatgpt:{url:"https://api.openai.com/v1/chat/completions",key:"OPENAI_API_KEY",defaultModel:"gpt-4.1-mini"},
  venice:{url:"https://api.venice.ai/api/v1/chat/completions",key:"VENICE_API_KEY",defaultModel:"llama-3.3-70b"},
};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
Deno.serve(async(req)=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
  if(req.method!=="POST") return json({success:false,error:"Method not allowed."},405);
  try {
    const body=await req.json();
    if(body.action==="models") return json({success:true,configured:Object.keys(providers).filter((id)=>Boolean(Deno.env.get(providers[id].key)))});
    const provider=String(body.provider||"");
    const config=providers[provider];
    if(!config) return json({success:false,error:"That AI provider is not supported."},400);
    const key=Deno.env.get(config.key);
    if(!key) return json({success:false,error:config.key+" is not configured in Supabase Edge Function secrets."},503);
    const model=String(body.model||config.defaultModel).slice(0,120);
    const messages=Array.isArray(body.messages)?body.messages.slice(-12):[];
    if(!messages.length) return json({success:false,error:"Add a message first."},400);
    const upstream=await fetch(config.url,{method:"POST",headers:{
      "Authorization":"Bearer "+key,"Content-Type":"application/json",
      ...(provider==="openrouter"?{"HTTP-Referer":"https://googleclassroom1234.github.io/SnowballzV2/","X-Title":"Snowballz"}:{})
    },body:JSON.stringify({model,messages,temperature:0.7,max_tokens:1800})});
    const raw=await upstream.text();
    let data:any=null;try{data=raw?JSON.parse(raw):null}catch{}
    if(!upstream.ok) return json({success:false,error:String(data?.error?.message||data?.message||("Provider returned "+upstream.status)).slice(0,260)},upstream.status===429?429:502);
    const reply=data?.choices?.[0]?.message?.content;
    if(!reply) return json({success:false,error:"The AI provider returned an empty response."},502);
    return json({success:true,reply:String(reply),modelLabel:provider+" · "+model});
  } catch(e) { return json({success:false,error:e instanceof Error?e.message:"AI request failed."},500); }
});
