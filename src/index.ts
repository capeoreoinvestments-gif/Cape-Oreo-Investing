import { bitcoinRpc, isBitcoinTestnet4Address, parseBitcoinHeight, scanBitcoinTestnet4 } from "./bitcoin-testnet4";
import { bitcoinMainnetRpc, isBitcoinMainnetAddress, normalizeBitcoinMainnetAddress, parseBitcoinMainnetHeight, scanBitcoinMainnet, testBitcoinMainnetRpc, validateBitcoinMainnetAddress } from "./bitcoin-mainnet";
import { getEthereumTipHeight, isEthereumAddress, normalizeEthereumAddress, scanEthereumMainnet, testEthereumRpc } from "./ethereum-monitor";
import { getTronTipHeight, isTronAddress, scanTronMainnet, testTronRpc } from "./tron-monitor";
import { boundedFormData } from "./bounded-form-data";
export interface Env {
  DB: D1Database;
  SUPABASE_S3_ACCESS_KEY_ID?: string;
  SUPABASE_S3_SECRET_ACCESS_KEY?: string;
  ADMIN_BOOTSTRAP_SECRET?: string;
  BITCOIN_ALCHEMY_API_KEY?: string;
  BITCOIN_MAINNET_MONITOR_ENABLED?: string;
  ETHEREUM_MAINNET_MONITOR_ENABLED?: string;
  ETHEREUM_RPC_URL?: string;
  ETHEREUM_USDT_CONTRACT?: string;
  TRON_MAINNET_MONITOR_ENABLED?: string;
  TRON_SOLIDITY_API_URL?: string;
  TRON_API_KEY?: string;
  TRON_USDT_CONTRACT?: string;
}
const cors={"access-control-allow-origin":"https://cape-oreo-securities-crypto.onrender.com","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":"authorization, content-type, x-bootstrap-secret, x-chain-monitor-secret","access-control-max-age":"86400","vary":"Origin","strict-transport-security":"max-age=31536000","x-frame-options":"DENY","x-content-type-options":"nosniff","referrer-policy":"no-referrer","permissions-policy":"camera=(), microphone=(), geolocation=()"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","content-security-policy":"default-src 'none'; frame-ancestors 'none'",...cors}});
const fail=(error:string,status=400)=>json({error},status);
const id=()=>crypto.randomUUID();
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,"0")).join("");
const hash=async(s:string)=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
const randomToken=()=>{const b=new Uint8Array(32);crypto.getRandomValues(b);return Array.from(b).map(x=>x.toString(16).padStart(2,"0")).join("");};
const DUMMY_PASSWORD_HASH="0000000000000000000000000000000000000000000000000000000000000000$0000000000000000000000000000000000000000000000000000000000000000";
function constantTimeEqual(a:string,b:string){const x=new TextEncoder().encode(a),y=new TextEncoder().encode(b);let diff=x.length^y.length;for(let i=0;i<Math.max(x.length,y.length);i++)diff|=(x[i]||0)^(y[i]||0);return diff===0;}
const clientIp=(req:Request)=>req.headers.get("cf-connecting-ip")||"unknown";
async function rateLimitKey(env:Env,scope:string,subject:string){const pepper=env.ADMIN_BOOTSTRAP_SECRET||env.SUPABASE_S3_SECRET_ACCESS_KEY||"rate-limit";return await hash(pepper+"|"+scope+"|"+subject);}
async function rateLimitState(env:Env,scope:string,subject:string,limit:number,windowSeconds:number,increment=false){
 const key=await rateLimitKey(env,scope,subject),now=Math.floor(Date.now()/1000);
 if(increment)await env.DB.prepare("INSERT INTO security_rate_limits(scope,subject_hash,window_start,attempts) VALUES(?,?,?,1) ON CONFLICT(scope,subject_hash) DO UPDATE SET window_start=CASE WHEN security_rate_limits.window_start+?<=? THEN ? ELSE security_rate_limits.window_start END,attempts=CASE WHEN security_rate_limits.window_start+?<=? THEN 1 ELSE security_rate_limits.attempts+1 END").bind(scope,key,now,windowSeconds,now,now,windowSeconds,now).run();
 const row=await env.DB.prepare("SELECT window_start,attempts FROM security_rate_limits WHERE scope=? AND subject_hash=?").bind(scope,key).first<{window_start:number,attempts:number}>();
 if(!row||Number(row.window_start)+windowSeconds<=now)return 0;
 return Number(row.attempts)>=limit?Math.max(1,Number(row.window_start)+windowSeconds-now):0;
}
function rateLimited(retryAfter:number){return new Response(JSON.stringify({error:"too_many_attempts"}),{status:429,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","retry-after":String(Math.max(1,retryAfter)),"content-security-policy":"default-src 'none'; frame-ancestors 'none'",...cors}});}

// Cloudflare Workers rejects PBKDF2 iteration counts above 100,000; migrate to Argon2id or an external auth service for a stronger production work factor.
async function derivePasswordBits(password:string,salt:string){const material=new TextEncoder().encode(password);let key:CryptoKey;try{key=await crypto.subtle.importKey("raw",material,"PBKDF2",false,["deriveBits"]);}catch(error){throw new Error("pbkdf2_import_"+String((error as Error)?.name||"UnknownError"));}try{return await crypto.subtle.deriveBits({name:"PBKDF2",salt:new TextEncoder().encode(salt),iterations:100000,hash:"SHA-256"},key,256);}catch(error){throw new Error("pbkdf2_derive_"+String((error as Error)?.name||"UnknownError"));}}
async function passwordHash(password:string){const salt=randomToken();const bits=await derivePasswordBits(password,salt);return salt+"$"+hex(bits);}
async function verifyPassword(password:string,stored:string){const [saltRaw,wantRaw]=String(stored||"").split("$");const validFormat=/^[0-9a-f]{64}$/i.test(saltRaw||"")&&/^[0-9a-f]{64}$/i.test(wantRaw||"");const salt=validFormat?saltRaw:"0".repeat(64),want=validFormat?wantRaw:"0".repeat(64);const bits=await derivePasswordBits(password,salt);return validFormat&&constantTimeEqual(hex(bits),want);}
async function bodyJson(req:Request){try{const declared=Number(req.headers.get("content-length")||0);if(declared>65536)return null;const raw=await req.text();if(new TextEncoder().encode(raw).byteLength>65536)return null;return JSON.parse(raw) as Record<string,any>}catch{return null}}
async function session(req:Request,env:Env){const token=req.headers.get("authorization")?.replace(/^Bearer\s+/i,"");if(!token||!/^[0-9a-f]{64}$/i.test(token))return null;return await env.DB.prepare("SELECT u.id,u.email,u.full_name,u.role FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.status='active'").bind(await hash(token),new Date().toISOString()).first<{id:string,email:string,full_name:string|null,role:string}>();}
async function audit(env:Env,actor:string,action:string,type:string,target:string,meta={}){await env.DB.prepare("INSERT INTO admin_audit_log(id,actor_id,action,target_type,target_id,metadata_json) VALUES(?,?,?,?,?,?)").bind(id(),actor,action,type,target,JSON.stringify(meta)).run();}
async function notifyUser(env:Env,userId:string,kind:"kyc_submitted"|"kyc_approved"|"kyc_rejected"|"system",title:string,message:string,relatedType:string,relatedId:string){
 await env.DB.prepare("INSERT OR IGNORE INTO user_notifications(id,user_id,kind,title,message,related_type,related_id,dedupe_key) VALUES(?,?,?,?,?,?,?,?)").bind(id(),userId,kind,title,message,relatedType,relatedId,kind+":"+relatedId).run();
}
const KYC_BUCKET="cape-oreo-kyc-private";
const S3_HOST="gigpuswnmzycqbsuxjxk.storage.supabase.co";
const S3_REGION="eu-central-1";
const S3_BASE_PATH="/storage/v1/s3";
const storageReady=(env:Env)=>Boolean(env.SUPABASE_S3_ACCESS_KEY_ID&&env.SUPABASE_S3_SECRET_ACCESS_KEY);
const awsEncode=(value:string)=>encodeURIComponent(value).replace(/[!'()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase());
const bytesHex=(value:ArrayBuffer|Uint8Array)=>Array.from(value instanceof Uint8Array?value:new Uint8Array(value)).map(x=>x.toString(16).padStart(2,"0")).join("");
async function sha256Hex(value:string|ArrayBuffer|Uint8Array){const input=typeof value==="string"?new TextEncoder().encode(value):value;return bytesHex(await crypto.subtle.digest("SHA-256",input));}
async function hmacSha256(key:Uint8Array,value:string){const cryptoKey=await crypto.subtle.importKey("raw",key,{name:"HMAC",hash:"SHA-256"},false,["sign"]);return new Uint8Array(await crypto.subtle.sign("HMAC",cryptoKey,new TextEncoder().encode(value)));}
async function s3Request(env:Env,method:"PUT"|"GET"|"DELETE",key:string,body?:ArrayBuffer,contentType?:string){
 const accessKey=env.SUPABASE_S3_ACCESS_KEY_ID,secretKey=env.SUPABASE_S3_SECRET_ACCESS_KEY;
 if(!accessKey||!secretKey)throw new Error("supabase_s3_credentials_missing");
 const amzDate=new Date().toISOString().replace(/[:-]|\.\d{3}/g,"");
 const dateStamp=amzDate.slice(0,8);
 const canonicalUri=S3_BASE_PATH+"/"+awsEncode(KYC_BUCKET)+"/"+key.split("/").map(awsEncode).join("/");
 const payload=body??new ArrayBuffer(0);
 const payloadHash=await sha256Hex(payload);
 const headerPairs:[string,string][]=[["host",S3_HOST],["x-amz-content-sha256",payloadHash],["x-amz-date",amzDate]];
 if(contentType)headerPairs.push(["content-type",contentType]);
 headerPairs.sort((a,b)=>a[0].localeCompare(b[0]));
 const canonicalHeaders=headerPairs.map(([name,value])=>name+":"+value.trim()+"\n").join("");
 const signedHeaders=headerPairs.map(([name])=>name).join(";");
 const canonicalRequest=[method,canonicalUri,"",canonicalHeaders,signedHeaders,payloadHash].join("\n");
 const scope=dateStamp+"/"+S3_REGION+"/s3/aws4_request";
 const stringToSign="AWS4-HMAC-SHA256\n"+amzDate+"\n"+scope+"\n"+await sha256Hex(canonicalRequest);
 const kDate=await hmacSha256(new TextEncoder().encode("AWS4"+secretKey),dateStamp);
 const kRegion=await hmacSha256(kDate,S3_REGION);
 const kService=await hmacSha256(kRegion,"s3");
 const kSigning=await hmacSha256(kService,"aws4_request");
 const signature=bytesHex(await hmacSha256(kSigning,stringToSign));
 const headers:Record<string,string>={"x-amz-content-sha256":payloadHash,"x-amz-date":amzDate,"authorization":"AWS4-HMAC-SHA256 Credential="+accessKey+"/"+scope+", SignedHeaders="+signedHeaders+", Signature="+signature};
 if(contentType)headers["content-type"]=contentType;
 const url="https://"+S3_HOST+canonicalUri;
 return await fetch(url,{method,headers,body:method==="PUT"?payload:undefined});
}
async function s3Failure(response:Response,operation:string){const detail=await response.text();const code=detail.match(/<Code>([^<]{1,80})<\/Code>/)?.[1]||detail.match(/"code"\s*:\s*"([^"]{1,80})"/)?.[1]||"unknown";console.error("supabase_s3_"+operation+"_failed",response.status,code);return new Error("supabase_s3_"+operation+"_http_"+response.status+"_"+code.replace(/[^A-Za-z0-9_]/g,""));}
async function storeKycFile(env:Env,key:string,file:File){const r=await s3Request(env,"PUT",key,await file.arrayBuffer(),file.type);if(!r.ok)throw await s3Failure(r,"upload");}
async function removeKycFile(env:Env,key:string){const r=await s3Request(env,"DELETE",key);if(!r.ok&&r.status!==404)throw await s3Failure(r,"delete");}
async function readKycFile(env:Env,key:string){return await s3Request(env,"GET",key);}
async function testKycStorage(env:Env){
 const key="system-checks/"+id()+".txt";
 const objects=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Kids [3 0 R] /Count 1 >>","<< /Type /Page /Parent 2 0 R /MediaBox [0 0 1 1] /Resources << >> >>"];
 let pdf="%PDF-1.4\n";const offsets:number[]=[];
 for(let i=0;i<objects.length;i++){offsets.push(new TextEncoder().encode(pdf).length);pdf+=(i+1)+" 0 obj\n"+objects[i]+"\nendobj\n";}
 const xrefOffset=new TextEncoder().encode(pdf).length;
 pdf+="xref\n0 4\n0000000000 65535 f \n"+offsets.map(n=>String(n).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n"+xrefOffset+"\n%%EOF\n";
 const payload=new TextEncoder().encode(pdf);
 let created=false;
 try{
  const put=await s3Request(env,"PUT",key,payload.buffer as ArrayBuffer,"application/pdf");
  if(!put.ok)throw await s3Failure(put,"upload");
  created=true;
  const get=await s3Request(env,"GET",key);
  if(!get.ok)throw await s3Failure(get,"download");
  const downloaded=new Uint8Array(await get.arrayBuffer());
  if(await sha256Hex(downloaded)!==await sha256Hex(payload))throw new Error("supabase_s3_self_test_content_mismatch");
  const del=await s3Request(env,"DELETE",key);
  if(!del.ok&&del.status!==404)throw await s3Failure(del,"delete");
  created=false;
  return {provider:"supabase_storage_s3",upload:"passed",download:"passed",contentVerification:"passed",cleanup:"passed"};
 }catch(error){
  if(created){try{await s3Request(env,"DELETE",key);}catch(cleanupError){console.error("s3_self_test_cleanup_failed",String((cleanupError as Error)?.message||"unknown"));}}
  throw error;
 }
}
async function validKycFile(file:File){const b=new Uint8Array(await file.slice(0,8).arrayBuffer());if(file.type==="image/jpeg")return b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255;if(file.type==="image/png")return b.length===8&&b[0]===137&&b[1]===80&&b[2]===78&&b[3]===71&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10;if(file.type==="application/pdf")return b.length>=5&&b[0]===37&&b[1]===80&&b[2]===68&&b[3]===70&&b[4]===45;return false;}
const assets={USDT:["TRC20","ERC20"],BTC:["BITCOIN"],ETH:["ETHEREUM"]} as Record<string,string[]>;
const assetDecimals:Record<string,number>={USDT:6,BTC:8,ETH:18};
function toAtomicAmount(value:string,decimals:number):string|null{
 const v=value.trim();if(!/^(?:0|[1-9][0-9]*)(?:[.][0-9]+)?$/.test(v))return null;
 const [whole,fraction=""]=v.split(".");if(fraction.length>decimals)return null;
 return (BigInt(whole)*10n**BigInt(decimals)+BigInt((fraction+"0".repeat(decimals)).slice(0,decimals)||"0")).toString();
}
function fromAtomicAmount(value:string,decimals:number):string{
 const n=BigInt(value),unit=10n**BigInt(decimals),whole=n/unit,frac=(n%unit).toString().padStart(decimals,"0").replace(/0+$/,"");
 return frac?whole.toString()+"."+frac:whole.toString();
}
function validDestination(network:string,address:string):boolean{
 if(network==="ERC20"||network==="ETHEREUM")return /^0x[a-fA-F0-9]{40}$/.test(address);
 if(network==="TRC20")return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address);
 if(network==="BITCOIN")return /^(bc1[ac-hj-np-z02-9]{11,71}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/.test(address);
 return false;
}
export default {async scheduled(_controller:ScheduledController,env:Env){
  try{await env.DB.prepare("DELETE FROM security_rate_limits WHERE window_start<?").bind(Math.floor(Date.now()/1000)-86400).run();}catch(cleanupError){console.error("security_rate_limit_cleanup_failed",String((cleanupError as Error)?.message||"unknown"));}
  try{
    const result=await scanBitcoinTestnet4(env,2);
    console.log("bitcoin_testnet4_monitor_ok",JSON.stringify(result));
  }catch(error){
    const message=String((error as Error)?.message||"bitcoin_testnet4_monitor_failed").replace(/[^A-Za-z0-9_]/g,"").slice(0,100);
    try{await env.DB.prepare("UPDATE bitcoin_testnet4_monitor_state SET last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id='bitcoin-testnet4'").bind(message).run();}catch{}
    console.error("bitcoin_testnet4_monitor_failed",message);
    throw error;
  }
  if(env.BITCOIN_MAINNET_MONITOR_ENABLED==="true"){
    try{
      const result=await scanBitcoinMainnet(env,2);
      console.log("bitcoin_mainnet_monitor_ok",JSON.stringify(result));
    }catch(error){
      const message=String((error as Error)?.message||"bitcoin_mainnet_monitor_failed").replace(/[^A-Za-z0-9_]/g,"").slice(0,100);
      try{await env.DB.prepare("UPDATE bitcoin_mainnet_monitor_state SET last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id='bitcoin-mainnet'").bind(message).run();}catch{}
      console.error("bitcoin_mainnet_monitor_failed",message);
      throw error;
    }
  }
  if(env.ETHEREUM_MAINNET_MONITOR_ENABLED==="true"){
    try{
      const result=await scanEthereumMainnet(env,10);
      console.log("ethereum_mainnet_monitor_ok",JSON.stringify(result));
    }catch(error){
      const message=String((error as Error)?.message||"ethereum_mainnet_monitor_failed").replace(/[^A-Za-z0-9_]/g,"").slice(0,100);
      try{await env.DB.prepare("UPDATE ethereum_monitor_state SET last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id='ethereum-mainnet'").bind(message).run();}catch{}
      console.error("ethereum_mainnet_monitor_failed",message);
    }
  }
  if(env.TRON_MAINNET_MONITOR_ENABLED==="true"){
    try{
      const result=await scanTronMainnet(env,25);
      console.log("tron_mainnet_monitor_ok",JSON.stringify(result));
    }catch(error){
      const message=String((error as Error)?.message||"tron_mainnet_monitor_failed").replace(/[^A-Za-z0-9_]/g,"").slice(0,100);
      try{await env.DB.prepare("UPDATE tron_monitor_state SET last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id='tron-mainnet'").bind(message).run();}catch{}
      console.error("tron_mainnet_monitor_failed",message);
    }
  }
},async fetch(req:Request,env:Env):Promise<Response>{
 const u=new URL(req.url),p=u.pathname,m=req.method;
 if(m==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(p==="/"||p==="/health")return json({service:"cape-oreo-securities-and-crypto-api",status:"ok",version:"0.3.0",capabilities:{databaseConfigured:Boolean(env.DB),privateDocumentStorageConfigured:storageReady(env),privateDocumentStorageProvider:"supabase_storage_s3",authentication:"enabled",kyc:storageReady(env)?"enabled":"awaiting_supabase_s3_credentials",depositAddressIssuance:"admin_controlled",chainCredit:"disabled_until_mainnet_reconciliation",bitcoinMainnetMonitorConfigured:env.BITCOIN_MAINNET_MONITOR_ENABLED==="true"&&Boolean(env.BITCOIN_ALCHEMY_API_KEY),ethereumMonitorEnabled:env.ETHEREUM_MAINNET_MONITOR_ENABLED==="true",tronMonitorEnabled:env.TRON_MAINNET_MONITOR_ENABLED==="true"&&Boolean(env.TRON_API_KEY),ledger:"double_entry_reserved_balance",withdrawals:"review_and_manual_signing",automatedSigning:false}});
 if(!env.DB)return fail("database_unavailable",503);
 if(p==="/api/v1/auth/register"&&m==="POST"){const b=await bodyJson(req);if(!b||typeof b.email!=="string"||typeof b.password!=="string"||b.password.length<12||b.password.length>200||typeof b.full_name!=="string")return fail("full_name_email_and_password_required");const fullName=b.full_name.trim().replace(/\s+/g," ");if(fullName.length<2||fullName.length>100||/[\u0000-\u001f\u007f]/.test(fullName))return fail("valid_full_name_required");const email=b.email.trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail("invalid_email");const ip=clientIp(req);const wait=await rateLimitState(env,"register-ip",ip,5,3600);if(wait)return rateLimited(wait);await rateLimitState(env,"register-ip",ip,5,3600,true);const existing=await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first<{id:string}>();if(existing)return fail("account_already_exists",409);const uid=id();let pwdHash:string;try{pwdHash=await passwordHash(b.password);}catch(error){const diagnostic=String((error as Error)?.message||"unknown").replace(/[^A-Za-z0-9_]/g,"").slice(0,80);console.error("customer_password_hash_failed",diagnostic);return fail("password_hash_failed_"+diagnostic,500)}try{await env.DB.prepare("INSERT INTO users(id,email,full_name,password_hash) VALUES(?,?,?,?)").bind(uid,email,fullName,pwdHash).run();}catch(error){const message=String((error as Error)?.message||error);console.error("customer_user_insert_failed",message);if(/unique constraint failed:\s*users\.email/i.test(message))return fail("account_already_exists",409);return fail("user_record_insert_failed",500)}const token=randomToken();await env.DB.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").bind(id(),uid,await hash(token),new Date(Date.now()+7*86400000).toISOString()).run();return json({user:{id:uid,email,full_name:fullName,role:"customer"},token},201);}
 if(p==="/api/v1/auth/login"&&m==="POST"){const b=await bodyJson(req);if(!b||typeof b.email!=="string"||typeof b.password!=="string")return fail("email_and_password_required");const email=b.email.trim().toLowerCase(),ip=clientIp(req);const ipWait=await rateLimitState(env,"login-ip",ip,30,900),identityWait=await rateLimitState(env,"login-identity",ip+"|"+email,8,900);if(ipWait||identityWait)return rateLimited(Math.max(ipWait,identityWait));const user=await env.DB.prepare("SELECT id,email,full_name,password_hash,role FROM users WHERE email=?").bind(email).first<any>();const valid=await verifyPassword(b.password,user?.password_hash||DUMMY_PASSWORD_HASH);if(!user||!valid){await rateLimitState(env,"login-ip",ip,30,900,true);await rateLimitState(env,"login-identity",ip+"|"+email,8,900,true);return fail("invalid_credentials",401);}await env.DB.prepare("DELETE FROM security_rate_limits WHERE scope='login-identity' AND subject_hash=?").bind(await rateLimitKey(env,"login-identity",ip+"|"+email)).run();const token=randomToken(),ttl=user.role==="admin"?12*3600000:7*86400000;await env.DB.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").bind(id(),user.id,await hash(token),new Date(Date.now()+ttl).toISOString()).run();return json({user:{id:user.id,email:user.email,full_name:user.full_name||null,role:user.role},token});}
 if(p==="/api/v1/admin/bootstrap"&&m==="POST"){if(!env.ADMIN_BOOTSTRAP_SECRET)return fail("admin_bootstrap_not_configured",503);const ip=clientIp(req),wait=await rateLimitState(env,"bootstrap-ip",ip,5,3600);if(wait)return rateLimited(wait);if(!constantTimeEqual(req.headers.get("x-bootstrap-secret")||"",env.ADMIN_BOOTSTRAP_SECRET)){await rateLimitState(env,"bootstrap-ip",ip,5,3600,true);return fail("unauthorized",401);}const b=await bodyJson(req);if(!b||typeof b.email!=="string"||typeof b.password!=="string"||b.password.length<16)return fail("email_and_password_min_16_chars_required");const email=b.email.trim().toLowerCase();if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail("invalid_email");const uid=id();let pwdHash:string;try{pwdHash=await passwordHash(b.password);}catch(error){console.error("admin_bootstrap_password_hash_failed",String((error as Error)?.name||"unknown"));return fail("password_hash_failed",500);}try{const created=await env.DB.prepare("INSERT INTO users(id,email,password_hash,role) SELECT ?,?, ?, 'admin' WHERE NOT EXISTS(SELECT 1 FROM users WHERE role='admin')").bind(uid,email,pwdHash).run();if(!created.meta.changes)return fail("admin_already_bootstrapped",409);}catch(error){const message=String((error as Error)?.message||"");if(/unique constraint failed/i.test(message))return fail("account_already_exists",409);console.error("admin_bootstrap_insert_failed",message.slice(0,100));return fail("admin_bootstrap_failed",500);}await audit(env,uid,"admin_bootstrap","user",uid);return json({created:true,user:{id:uid,email,role:"admin"}},201);}
 if(p==="/api/v1/chain/deposit-event"&&m==="POST")return fail("trusted_chain_monitor_not_deployed",503);
 const who=await session(req,env);if(!who)return fail("authentication_required",401);
 if(p==="/api/v1/notifications"&&m==="GET"){
  const rows=await env.DB.prepare("SELECT id,kind,title,message,related_type,related_id,read_at,created_at FROM user_notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 50").bind(who.id).all();
  const unread=await env.DB.prepare("SELECT COUNT(*) AS total FROM user_notifications WHERE user_id=? AND read_at IS NULL").bind(who.id).first<{total:number}>();
  return json({notifications:rows.results,unread_count:unread?.total||0});
 }
 if(p==="/api/v1/notifications/read-all"&&m==="POST"){
  await env.DB.prepare("UPDATE user_notifications SET read_at=CURRENT_TIMESTAMP WHERE user_id=? AND read_at IS NULL").bind(who.id).run();
  return json({read:true});
 }
 const notificationRead=p.match(/^\/api\/v1\/notifications\/([^/]+)\/read$/);
 if(notificationRead&&m==="POST"){
  const update=await env.DB.prepare("UPDATE user_notifications SET read_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=? AND read_at IS NULL").bind(notificationRead[1],who.id).run();
  if(!update.meta.changes){const exists=await env.DB.prepare("SELECT id FROM user_notifications WHERE id=? AND user_id=?").bind(notificationRead[1],who.id).first<{id:string}>();if(!exists)return fail("notification_not_found",404);}
  return json({read:true});
 }
 if(p==="/api/v1/auth/me"&&m==="GET")return json({user:who});
 if(p==="/api/v1/auth/logout"&&m==="POST"){const token=req.headers.get("authorization")?.replace(/^Bearer\s+/i,"")||"";await env.DB.prepare("DELETE FROM auth_sessions WHERE token_hash=?").bind(await hash(token)).run();return json({loggedOut:true});}
 if(p==="/api/v1/kyc"&&m==="POST"){if(!storageReady(env))return fail("private_supabase_storage_not_configured",503);const uploadWait=await rateLimitState(env,"kyc-upload",who.id,3,86400);if(uploadWait)return rateLimited(uploadWait);await rateLimitState(env,"kyc-upload",who.id,3,86400,true);let form:FormData;try{form=await boundedFormData(req,22*1024*1024);}catch(error){const code=(error as Error)?.message;if(code==="kyc_upload_too_large")return fail("kyc_upload_too_large",413);return fail("invalid_multipart_form_data",400);}const country=String(form.get("document_country")||"").trim();const type=String(form.get("document_type")||"").trim();if(!country||!type)return fail("document_country_and_type_required");const files:{kind:string,file:File}[]=[];for(const kind of ["id_front","id_back","selfie_with_id","proof_of_address"]){const file=form.get(kind);if(!(file instanceof File)){if(kind==="proof_of_address")continue;return fail("missing_"+kind);}if(file.size<1||file.size>5242880||!["image/jpeg","image/png","application/pdf"].includes(file.type)||!await validKycFile(file))return fail("invalid_file_"+kind);files.push({kind,file});}const sub=id();const uploaded:string[]=[];try{await env.DB.prepare("INSERT INTO kyc_submissions(id,user_id,document_country,document_type) VALUES(?,?,?,?)").bind(sub,who.id,country,type).run();for(const item of files){const key="kyc/"+who.id+"/"+sub+"/"+item.kind+"/"+id();await storeKycFile(env,key,item.file);uploaded.push(key);await env.DB.prepare("INSERT INTO kyc_documents(id,submission_id,document_kind,object_key,content_type,byte_size) VALUES(?,?,?,?,?,?)").bind(id(),sub,item.kind,key,item.file.type,item.file.size).run();}try{await notifyUser(env,who.id,"kyc_submitted","Verification submitted","We received your identity documents. Your verification is awaiting review.","kyc_submission",sub);}catch(notificationError){console.error("kyc_submission_notification_failed",String((notificationError as Error)?.message||"unknown"));}return json({submission_id:sub,status:"pending"},201);}catch(error){console.error("kyc_submission_failed",String((error as Error)?.message||"unknown"));for(const key of uploaded){try{await removeKycFile(env,key)}catch(cleanupError){console.error("kyc_storage_cleanup_failed",String((cleanupError as Error)?.message||"unknown"));}}await env.DB.prepare("DELETE FROM kyc_documents WHERE submission_id=?").bind(sub).run();await env.DB.prepare("DELETE FROM kyc_submissions WHERE id=?").bind(sub).run();return fail("kyc_upload_failed_"+String((error as Error)?.message||"unknown").replace(/[^A-Za-z0-9_]/g,"").slice(0,80),503);}}
 if(p==="/api/v1/kyc/status"&&m==="GET"){const rows=await env.DB.prepare("SELECT id,status,document_country,document_type,rejection_reason,submitted_at,reviewed_at FROM kyc_submissions WHERE user_id=? ORDER BY submitted_at DESC").bind(who.id).all();return json({submissions:rows.results});}
 if(p==="/api/v1/wallet/addresses"&&m==="GET"){
  const columns=await env.DB.prepare("PRAGMA table_info(deposit_addresses)").all<{name:string}>();
  const hasChain=(columns.results||[]).some(x=>x.name==="chain");
  const sql=hasChain
   ? "SELECT wa.asset,wa.network,da.address,da.chain,da.status FROM wallet_accounts wa LEFT JOIN deposit_addresses da ON da.wallet_account_id=wa.id AND da.status='active' WHERE wa.user_id=? ORDER BY wa.asset,wa.network"
   : "SELECT wa.asset,wa.network,da.address,'testnet4' AS chain,da.status FROM wallet_accounts wa LEFT JOIN deposit_addresses da ON da.wallet_account_id=wa.id AND da.status='active' WHERE wa.user_id=? ORDER BY wa.asset,wa.network";
  const rows=await env.DB.prepare(sql).bind(who.id).all();
  return json({addresses:rows.results,notice:"Only use the exact asset/network/chain shown. Deposits credit after independent blockchain verification and required confirmations."});
 }
 if(p==="/api/v1/wallet/balances"&&m==="GET"){
  const rows=await env.DB.prepare("SELECT wa.id AS wallet_account_id,wa.asset,wa.network,COALESCE(wb.available_atomic,'0') AS available_atomic,COALESCE(wb.reserved_atomic,'0') AS reserved_atomic FROM wallet_accounts wa LEFT JOIN wallet_balances wb ON wb.wallet_account_id=wa.id WHERE wa.user_id=? ORDER BY wa.asset,wa.network").bind(who.id).all<any>();
  return json({balances:rows.results.map((r:any)=>({...r,available:fromAtomicAmount(r.available_atomic,assetDecimals[r.asset]??0),reserved:fromAtomicAmount(r.reserved_atomic,assetDecimals[r.asset]??0),decimals:assetDecimals[r.asset]??0}))});
 }
 if(p==="/api/v1/transactions"&&m==="GET"){
  const rows=await env.DB.prepare("SELECT id,reference_type,status,asset,network,amount_atomic,description,tx_hash,created_at FROM ledger_transactions WHERE user_id=? ORDER BY created_at DESC LIMIT 100").bind(who.id).all<any>();
  return json({transactions:rows.results.map((r:any)=>({...r,amount:r.amount_atomic?fromAtomicAmount(r.amount_atomic,assetDecimals[r.asset]??0):null}))});
 }
 if(p==="/api/v1/deposits"&&m==="GET"){
  const rows=await env.DB.prepare("SELECT cd.id,wa.asset,wa.network,cd.tx_hash,cd.output_reference,cd.amount_atomic,cd.confirmations,cd.status,cd.detected_at,cd.confirmed_at,cd.credited_at FROM chain_deposits cd JOIN wallet_accounts wa ON wa.id=cd.wallet_account_id WHERE wa.user_id=? ORDER BY cd.detected_at DESC LIMIT 100").bind(who.id).all<any>();
  return json({deposits:rows.results.map((r:any)=>({...r,amount:fromAtomicAmount(r.amount_atomic,assetDecimals[r.asset]??0)}))});
 }
 if(p==="/api/v1/wallet/address-requests"&&m==="POST"){const b=await bodyJson(req);if(!b||!assets[b.asset]?.includes(b.network))return fail("unsupported_asset_network");if(b.network==="TRC20"&&(env.TRON_MAINNET_MONITOR_ENABLED!=="true"||!env.TRON_API_KEY))return fail("network_disabled",409);const kyc=await env.DB.prepare("SELECT status FROM kyc_submissions WHERE user_id=? ORDER BY submitted_at DESC LIMIT 1").bind(who.id).first<any>();if(kyc?.status!=="approved")return fail("kyc_approval_required",403);const rid=id();await env.DB.prepare("INSERT INTO wallet_address_requests(id,user_id,asset,network) VALUES(?,?,?,?)").bind(rid,who.id,b.asset,b.network).run();return json({request_id:rid,status:"pending"},201);}
 if(p==="/api/v1/withdrawals"&&m==="POST"){
  const b=await bodyJson(req);
  if(!b||!assets[b.asset]?.includes(b.network)||typeof b.destination_address!=="string"||!validDestination(b.network,b.destination_address.trim()))return fail("valid_asset_network_and_destination_address_required");
  if(b.network==="TRC20"&&(env.TRON_MAINNET_MONITOR_ENABLED!=="true"||!env.TRON_API_KEY))return fail("network_disabled",409);
  const amountAtomic=typeof b.amount==="string"?toAtomicAmount(b.amount,assetDecimals[b.asset]):typeof b.amount_atomic==="string"&&/^[0-9]{1,78}$/.test(b.amount_atomic)?BigInt(b.amount_atomic).toString():null;
  if(!amountAtomic||BigInt(amountAtomic)<=0n)return fail("invalid_withdrawal_amount_or_precision");
  const kyc=await env.DB.prepare("SELECT status FROM kyc_submissions WHERE user_id=? ORDER BY submitted_at DESC LIMIT 1").bind(who.id).first<any>();
  if(kyc?.status!=="approved")return fail("kyc_approval_required",403);
  const wa=await env.DB.prepare("SELECT id FROM wallet_accounts WHERE user_id=? AND asset=? AND network=?").bind(who.id,b.asset,b.network).first<any>();
  if(!wa)return fail("wallet_not_available",404);
  const key=typeof b.idempotency_key==="string"&&/^[A-Za-z0-9_-]{16,80}$/.test(b.idempotency_key)?b.idempotency_key:id();
  const prior=await env.DB.prepare("SELECT id,status FROM withdrawal_requests WHERE user_id=? AND idempotency_key=?").bind(who.id,key).first<any>();
  if(prior)return json({withdrawal_id:prior.id,status:prior.status,idempotent_replay:true});
  const balance=await env.DB.prepare("SELECT available_atomic,reserved_atomic,version FROM wallet_balances WHERE wallet_account_id=? AND user_id=?").bind(wa.id,who.id).first<any>();
  if(!balance)return fail("wallet_balance_not_initialized",409);
  const available=BigInt(balance.available_atomic),reserved=BigInt(balance.reserved_atomic),amount=BigInt(amountAtomic),fee=0n,total=amount+fee;
  if(available<total)return fail("insufficient_available_balance",409);
  const wid=id(),operation=id(),txid=id(),nextAvailable=(available-total).toString(),nextReserved=(reserved+total).toString();
  const result=await env.DB.batch([
   env.DB.prepare("UPDATE wallet_balances SET available_atomic=?,reserved_atomic=?,version=version+1,last_operation_id=?,updated_at=CURRENT_TIMESTAMP WHERE wallet_account_id=? AND user_id=? AND version=? AND available_atomic=? AND reserved_atomic=?").bind(nextAvailable,nextReserved,operation,wa.id,who.id,balance.version,balance.available_atomic,balance.reserved_atomic),
   env.DB.prepare("INSERT INTO withdrawal_requests(id,user_id,wallet_account_id,destination_address,amount_atomic,fee_atomic,idempotency_key) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM wallet_balances WHERE wallet_account_id=? AND last_operation_id=?)").bind(wid,who.id,wa.id,b.destination_address.trim(),amountAtomic,"0",key,wa.id,operation),
   env.DB.prepare("INSERT INTO ledger_transactions(id,reference_type,reference_id,status,user_id,asset,network,amount_atomic,description) SELECT ?, 'withdrawal_reserve', ?, 'posted', ?, ?, ?, ?, 'Withdrawal funds reserved pending review' WHERE EXISTS(SELECT 1 FROM withdrawal_requests WHERE id=?)").bind(txid,wid,who.id,b.asset,b.network,total.toString(),wid),
   env.DB.prepare("INSERT INTO ledger_entries(id,transaction_id,account_code,asset,direction,amount_atomic) SELECT ?,?,?,?,'debit',? WHERE EXISTS(SELECT 1 FROM ledger_transactions WHERE id=?)").bind(id(),txid,"customer:"+who.id+":available",b.asset,total.toString(),txid),
   env.DB.prepare("INSERT INTO ledger_entries(id,transaction_id,account_code,asset,direction,amount_atomic) SELECT ?,?,?,?,'credit',? WHERE EXISTS(SELECT 1 FROM ledger_transactions WHERE id=?)").bind(id(),txid,"customer:"+who.id+":reserved",b.asset,total.toString(),txid)
  ]);
  if(!result[0]?.meta?.changes||!result[1]?.meta?.changes)return fail("balance_changed_or_insufficient_retry",409);
  await audit(env,who.id,"withdrawal_funds_reserved","withdrawal",wid,{asset:b.asset,network:b.network,amount_atomic:amountAtomic});
  return json({withdrawal_id:wid,status:"pending_review",amount_atomic:amountAtomic,fee_atomic:"0",available_atomic:nextAvailable,reserved_atomic:nextReserved},201);
 }
 if(p==="/api/v1/withdrawals"&&m==="GET"){const rows=await env.DB.prepare("SELECT w.id,w.destination_address,w.amount_atomic,w.fee_atomic,w.status,w.tx_hash,w.created_at,wa.asset,wa.network FROM withdrawal_requests w JOIN wallet_accounts wa ON wa.id=w.wallet_account_id WHERE w.user_id=? ORDER BY w.created_at DESC").bind(who.id).all<any>();return json({withdrawals:rows.results.map((r:any)=>({...r,amount:fromAtomicAmount(r.amount_atomic,assetDecimals[r.asset]??0),fee:fromAtomicAmount(r.fee_atomic,assetDecimals[r.asset]??0)}))});}
 if(who.role!=="admin")return fail("admin_required",403);
 if(p==="/api/v1/admin/chain/ethereum-monitor"&&m==="GET"){
  const [state,watch,counts]=await Promise.all([
   env.DB.prepare("SELECT last_scanned_height,last_scanned_hash,last_tip_height,last_success_at,last_error,updated_at FROM ethereum_monitor_state WHERE id='ethereum-mainnet'").first<any>(),
   env.DB.prepare("SELECT COUNT(*) AS total FROM chain_monitor_watchlist WHERE network IN ('ETHEREUM','ERC20') AND status='active'").first<{total:number}>(),
   env.DB.prepare("SELECT status,COUNT(*) AS total FROM ethereum_transfers GROUP BY status").all<{status:string,total:number}>()
  ]);
  const transfers={detected:0,confirming:0,confirmed:0,orphaned:0};
  for(const row of counts.results||[])if(row.status in transfers)transfers[row.status as keyof typeof transfers]=Number(row.total);
  return json({state:state||null,watched_addresses:Number(watch?.total||0),transfers,confirmations_required:12,ledger_crediting:"disabled"});
 }
 if(p==="/api/v1/admin/chain/ethereum-scan"&&m==="POST"){
  try{
   const result=await scanEthereumMainnet(env,10);
   await audit(env,who.id,"ethereum_mainnet_manual_scan","chain_monitor","ethereum-mainnet",{tip_height:result.tip_height,last_scanned_height:result.last_scanned_height,blocks_scanned:result.blocks_scanned,transfers:result.transfers});
   return json({...result,ledger_crediting:"disabled"});
  }catch(error){
   const message=String((error as Error)?.message||"ethereum_mainnet_scan_failed").replace(/[^A-Za-z0-9_]/g,"").slice(0,100);
   try{await env.DB.prepare("UPDATE ethereum_monitor_state SET last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id='ethereum-mainnet'").bind(message).run();}catch{}
   return fail(message||"ethereum_mainnet_scan_failed",502);
  }
 }
 if(p==="/api/v1/admin/chain/ethereum-rpc-test"&&m==="POST"){
  try{
   const result=await testEthereumRpc(env);
   await audit(env,who.id,"ethereum_mainnet_rpc_test","chain_monitor","ethereum-mainnet",{block_height:result.block_height,provider:result.provider});
   return json(result);
  }catch(error){
   const message=String((error as Error)?.message||"ethereum_rpc_test_failed").replace(/[^A-Za-z0-9_]/g,"").slice(0,100);
   return fail(message||"ethereum_rpc_test_failed",502);
  }
 }
 if(p==="/api/v1/admin/chain/tron-monitor"&&m==="GET"){
  const [state,watch,counts]=await Promise.all([
   env.DB.prepare("SELECT last_scanned_height,last_scanned_hash,last_tip_height,last_success_at,last_error,updated_at FROM tron_monitor_state WHERE id='tron-mainnet'").first<any>(),
   env.DB.prepare("SELECT COUNT(*) AS total FROM chain_monitor_watchlist WHERE network='TRC20' AND status='active'").first<{total:number}>(),
   env.DB.prepare("SELECT status,COUNT(*) AS total FROM tron_transfers GROUP BY status").all<{status:string,total:number}>()
  ]);
  const transfers={detected:0,confirming:0,confirmed:0,orphaned:0};
  for(const row of counts.results||[])if(row.status in transfers)transfers[row.status as keyof typeof transfers]=Number(row.total);
  return json({state:state||null,watched_addresses:Number(watch?.total||0),transfers,confirmation_source:"TRON SolidityNode",ledger_crediting:"disabled"});
 }
 if(p==="/api/v1/admin/chain/tron-scan"&&m==="POST"){
  try{
   const result=await scanTronMainnet(env,25);
   await audit(env,who.id,"tron_mainnet_manual_scan","chain_monitor","tron-mainnet",{tip_height:result.tip_height,last_scanned_height:result.last_scanned_height,blocks_scanned:result.blocks_scanned,transfers:result.transfers});
   return json({...result,ledger_crediting:"disabled"});
  }catch(error){
   const message=String((error as Error)?.message||"tron_mainnet_scan_failed").replace(/[^A-Za-z0-9_]/g,"").slice(0,100);
   try{await env.DB.prepare("UPDATE tron_monitor_state SET last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id='tron-mainnet'").bind(message).run();}catch{}
   return fail(message||"tron_mainnet_scan_failed",502);
  }
 }
 if(p==="/api/v1/admin/chain/tron-rpc-test"&&m==="POST"){
  try{
   const result=await testTronRpc(env);
   await audit(env,who.id,"tron_mainnet_rpc_test","chain_monitor","tron-mainnet",{block_height:result.block_height,provider:result.provider});
   return json(result);
  }catch(error){
   const message=String((error as Error)?.message||"tron_rpc_test_failed").replace(/[^A-Za-z0-9_]/g,"").slice(0,100);
   return fail(message||"tron_rpc_test_failed",502);
  }
 }
 if(p==="/api/v1/admin/chain/bitcoin-monitor"&&m==="GET"){
  const [state,watch,counts]=await Promise.all([
   env.DB.prepare("SELECT last_scanned_height,last_scanned_hash,last_tip_height,last_success_at,last_error,updated_at FROM bitcoin_testnet4_monitor_state WHERE id='bitcoin-testnet4'").first<any>(),
   env.DB.prepare("SELECT COUNT(*) AS total FROM bitcoin_testnet4_watchlist WHERE status='active'").first<{total:number}>(),
   env.DB.prepare("SELECT status,COUNT(*) AS total FROM bitcoin_testnet4_outputs GROUP BY status").all<{status:string,total:number}>()
  ]);
  const outputs={detected:0,confirming:0,confirmed:0,orphaned:0};
  for(const row of counts.results||[])if(row.status in outputs)outputs[row.status as keyof typeof outputs]=Number(row.total);
  return json({state:state||null,watched_addresses:Number(watch?.total||0),outputs,ledger_crediting:"disabled"});
 }
 if(p==="/api/v1/admin/chain/bitcoin-outputs"&&m==="GET"){
  const rows=await env.DB.prepare("SELECT o.tx_hash,o.output_index,o.address,o.amount_sats,o.block_height,o.confirmations,o.status,o.detected_at,o.confirmed_at FROM bitcoin_testnet4_outputs o ORDER BY o.detected_at DESC LIMIT 100").all();
  return json({network:"Bitcoin Testnet4",outputs:rows.results||[],ledger_crediting:"disabled"});
 }
 if(p==="/api/v1/admin/chain/bitcoin-scan"&&m==="POST"){
  try{
   const result=await scanBitcoinTestnet4(env,2);
   await audit(env,who.id,"bitcoin_testnet4_manual_scan","chain_monitor","bitcoin-testnet4",{tip_height:result.tip_height,last_scanned_height:result.last_scanned_height,blocks_scanned:result.blocks_scanned,outputs:result.outputs});
   return json({...result,ledger_crediting:"disabled"});
  }catch(error){
   const message=String((error as Error)?.message||"bitcoin_testnet4_scan_failed").replace(/[^A-Za-z0-9_]/g,"").slice(0,100);
   try{await env.DB.prepare("UPDATE bitcoin_testnet4_monitor_state SET last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id='bitcoin-testnet4'").bind(message).run();}catch{}
   return fail(message||"bitcoin_testnet4_scan_failed",502);
  }
 }
 if(p==="/api/v1/admin/chain/bitcoin-rpc-test"&&m==="POST"){
  try{
   const tip=parseBitcoinHeight(await bitcoinRpc(env,"getblockcount"));
   const blockHash=await bitcoinRpc(env,"getblockhash",[tip]);
   if(typeof blockHash!=="string"||!/^[0-9a-f]{64}$/i.test(blockHash))throw new Error("bitcoin_rpc_invalid_block_hash");
   const block=await bitcoinRpc(env,"getblock",[blockHash,2]) as {height?:unknown;hash?:unknown;tx?:unknown[]}|null;
   if(!block||Number(block.height)!==tip||String(block.hash||"").toLowerCase()!==blockHash.toLowerCase()||!Array.isArray(block.tx))throw new Error("bitcoin_rpc_unexpected_block_shape");
   const result={connectivity:"passed",provider:"Alchemy",network:"Bitcoin Testnet4",block_height:tip,transactions_in_tip_block:block.tx.length};
   await audit(env,who.id,"bitcoin_testnet4_rpc_test","chain_monitor","bitcoin-testnet4",result);
   return json(result);
  }catch(error){
   const message=String((error as Error)?.message||"bitcoin_rpc_test_failed").replace(/[^A-Za-z0-9_]/g,"").slice(0,100);
   return fail(message||"bitcoin_rpc_test_failed",502);
  }
 }

 if(p==="/api/v1/admin/chain/bitcoin-mainnet/rpc-test"&&m==="POST"){
  try{
   const result=await testBitcoinMainnetRpc(env);
   await audit(env,who.id,"bitcoin_mainnet_rpc_test","chain_monitor","bitcoin-mainnet",result);
   return json(result);
  }catch(error){
   const message=String((error as Error)?.message||"bitcoin_mainnet_rpc_test_failed").replace(/[^A-Za-z0-9_]/g,"").slice(0,100);
   return fail(message||"bitcoin_mainnet_rpc_test_failed",502);
  }
 }
 if(p==="/api/v1/admin/chain/bitcoin-mainnet/monitor"&&m==="GET"){
  const tables=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('bitcoin_mainnet_monitor_state','bitcoin_mainnet_scanned_blocks','bitcoin_mainnet_watchlist','bitcoin_mainnet_outputs')").all<{name:string}>();
  const columns=await env.DB.prepare("PRAGMA table_info(deposit_addresses)").all<{name:string}>();
  const schemaReady=(tables.results||[]).length===4&&(columns.results||[]).some(x=>x.name==="chain");
  if(!schemaReady)return json({schema_ready:false,monitor_enabled:env.BITCOIN_MAINNET_MONITOR_ENABLED==="true",rpc_configured:Boolean(env.BITCOIN_ALCHEMY_API_KEY),network:"Bitcoin Mainnet",ledger_crediting:"disabled",note:"Production D1 migration 0006 is not applied."});
  const [state,watch,counts]=await Promise.all([
   env.DB.prepare("SELECT last_scanned_height,last_scanned_hash,last_tip_height,last_success_at,last_error,updated_at FROM bitcoin_mainnet_monitor_state WHERE id='bitcoin-mainnet'").first<any>(),
   env.DB.prepare("SELECT COUNT(*) AS total FROM bitcoin_mainnet_watchlist WHERE status='active'").first<{total:number}>(),
   env.DB.prepare("SELECT status,COUNT(*) AS total FROM bitcoin_mainnet_outputs GROUP BY status").all<{status:string,total:number}>()
  ]);
  const outputs={detected:0,confirming:0,confirmed:0,orphaned:0};
  for(const row of counts.results||[])if(row.status in outputs)outputs[row.status as keyof typeof outputs]=Number(row.total);
  return json({schema_ready:true,monitor_enabled:env.BITCOIN_MAINNET_MONITOR_ENABLED==="true",rpc_configured:Boolean(env.BITCOIN_ALCHEMY_API_KEY),network:"Bitcoin Mainnet",state:state||null,watched_addresses:Number(watch?.total||0),outputs,ledger_crediting:"disabled"});
 }
 if(p==="/api/v1/admin/chain/bitcoin-mainnet/outputs"&&m==="GET"){
  const table=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='bitcoin_mainnet_outputs'").first<{name:string}>();
  if(!table)return fail("bitcoin_mainnet_schema_not_applied",503);
  const rows=await env.DB.prepare("SELECT tx_hash,output_index,address,amount_sats,block_height,block_hash,confirmations,status,detected_at,confirmed_at FROM bitcoin_mainnet_outputs ORDER BY detected_at DESC LIMIT 100").all();
  return json({network:"Bitcoin Mainnet",outputs:rows.results||[],ledger_crediting:"disabled"});
 }
 if(p==="/api/v1/admin/chain/bitcoin-mainnet/scan"&&m==="POST"){
  if(env.BITCOIN_MAINNET_MONITOR_ENABLED!=="true")return fail("bitcoin_mainnet_monitor_disabled",409);
  const schema=await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='bitcoin_mainnet_monitor_state'").first<{name:string}>();
  if(!schema)return fail("bitcoin_mainnet_schema_not_applied",503);
  try{
   const result=await scanBitcoinMainnet(env,2);
   await audit(env,who.id,"bitcoin_mainnet_manual_scan","chain_monitor","bitcoin-mainnet",{tip_height:result.tip_height,last_scanned_height:result.last_scanned_height,blocks_scanned:result.blocks_scanned,outputs:result.outputs});
   return json({...result,ledger_crediting:"disabled"});
  }catch(error){
   const message=String((error as Error)?.message||"bitcoin_mainnet_scan_failed").replace(/[^A-Za-z0-9_]/g,"").slice(0,100);
   try{await env.DB.prepare("UPDATE bitcoin_mainnet_monitor_state SET last_error=?,updated_at=CURRENT_TIMESTAMP WHERE id='bitcoin-mainnet'").bind(message).run();}catch{}
   return fail(message||"bitcoin_mainnet_scan_failed",502);
  }
 }
 if(p==="/api/v1/admin/chain/bitcoin-mainnet/watch"&&m==="POST"){
  if(env.BITCOIN_MAINNET_MONITOR_ENABLED!=="true")return fail("bitcoin_mainnet_monitor_disabled",409);
  const columns=await env.DB.prepare("PRAGMA table_info(deposit_addresses)").all<{name:string}>();
  if(!(columns.results||[]).some(x=>x.name==="chain"))return fail("bitcoin_mainnet_schema_not_applied",503);
  const b=await bodyJson(req);
  if(!b||typeof b.wallet_account_id!=="string"||typeof b.address!=="string")return fail("wallet_account_id_and_bitcoin_address_required");
  const account=await env.DB.prepare("SELECT id FROM wallet_accounts WHERE id=? AND asset='BTC' AND network='BITCOIN'").bind(b.wallet_account_id).first<{id:string}>();
  if(!account)return fail("bitcoin_wallet_account_not_found",404);
  const address=normalizeBitcoinMainnetAddress(b.address);
  if(!isBitcoinMainnetAddress(address)||!await validateBitcoinMainnetAddress(env,address))return fail("invalid_bitcoin_mainnet_address");
  const existing=await env.DB.prepare("SELECT wallet_account_id,chain FROM deposit_addresses WHERE network='BITCOIN' AND address=?").bind(address).first<{wallet_account_id:string,chain:string}>();
  if(existing&&(existing.wallet_account_id!==account.id||existing.chain!=="mainnet"))return fail("bitcoin_address_already_assigned",409);
  const existingWatch=await env.DB.prepare("SELECT activation_height FROM bitcoin_mainnet_watchlist WHERE wallet_account_id=? AND address=? AND status='active'").bind(account.id,address).first<{activation_height:number}>();
  if(existingWatch)return json({wallet_account_id:account.id,address,network:"BITCOIN",chain:"mainnet",activation_height:Number(existingWatch.activation_height),already_watched:true,ledger_crediting:"disabled"});
  const tip=parseBitcoinMainnetHeight(await bitcoinMainnetRpc(env,"getblockcount"));
  const activation=tip+1,addressId=id();
  try{
   const result=await env.DB.batch([
    env.DB.prepare("INSERT OR IGNORE INTO deposit_addresses(id,wallet_account_id,network,address,chain) VALUES(?,?,'BITCOIN',?,'mainnet')").bind(addressId,account.id,address),
    env.DB.prepare("INSERT INTO bitcoin_mainnet_watchlist(wallet_account_id,address,activation_height,status) SELECT ?,?,?, 'active' WHERE EXISTS(SELECT 1 FROM deposit_addresses WHERE wallet_account_id=? AND address=? AND chain='mainnet' AND status='active') ON CONFLICT(wallet_account_id,address) DO UPDATE SET activation_height=excluded.activation_height,status='active'").bind(account.id,address,activation,account.id,address)
   ]);
   if(!result[0]?.meta?.changes&&!existing)return fail("bitcoin_mainnet_address_assignment_failed",409);
   if(!result[1]?.meta?.changes)return fail("bitcoin_mainnet_watch_registration_failed",409);
  }catch(error){return fail("bitcoin_mainnet_address_assignment_conflict",409);}
  await audit(env,who.id,"bitcoin_mainnet_address_watch_enabled","wallet_account",account.id,{address,activation_height:activation});
  return json({wallet_account_id:account.id,address,network:"BITCOIN",chain:"mainnet",activation_height:activation,ledger_crediting:"disabled"},201);
 }
 if(p==="/api/v1/admin/kyc/storage-test"&&m==="POST"){
  if(!storageReady(env))return fail("private_supabase_storage_not_configured",503);
  try{const result=await testKycStorage(env);await audit(env,who.id,"kyc_storage_self_test","storage_bucket",KYC_BUCKET,result);return json(result);}
  catch(error){const message=String((error as Error)?.message||"storage_self_test_failed").replace(/[^A-Za-z0-9_]/g,"").slice(0,100);console.error("kyc_storage_self_test_failed",message);return fail(message||"storage_self_test_failed",502);}
 }
 
 if(p==="/api/v1/admin/customers"&&m==="GET"){const q=(u.searchParams.get("q")||"").trim().toLowerCase().slice(0,100);const rows=await env.DB.prepare("SELECT u.id,u.email,u.full_name,u.role,u.status,u.created_at,(SELECT k.status FROM kyc_submissions k WHERE k.user_id=u.id ORDER BY k.submitted_at DESC LIMIT 1) AS kyc_status,(SELECT COUNT(*) FROM wallet_accounts w WHERE w.user_id=u.id) AS wallet_count FROM users u WHERE (?='' OR lower(u.email) LIKE ? OR lower(COALESCE(u.full_name,'')) LIKE ?) ORDER BY u.created_at DESC LIMIT 200").bind(q,"%"+q+"%","%"+q+"%").all();return json({customers:rows.results});}
 if(p==="/api/v1/admin/kyc"&&m==="GET"){const rows=await env.DB.prepare("SELECT k.id,k.user_id,u.email,k.status,k.document_country,k.document_type,k.rejection_reason,k.submitted_at FROM kyc_submissions k JOIN users u ON u.id=k.user_id ORDER BY k.submitted_at DESC LIMIT 200").all();return json({submissions:rows.results});}
 const doc=p.match(/^\/api\/v1\/admin\/kyc\/([^/]+)\/documents$/);if(doc&&m==="GET"){if(!storageReady(env))return fail("private_supabase_storage_not_configured",503);const rows=await env.DB.prepare("SELECT id,document_kind,object_key,content_type,byte_size FROM kyc_documents WHERE submission_id=?").bind(doc[1]).all();return json({documents:rows.results.map((x:any)=>({id:x.id,kind:x.document_kind,content_type:x.content_type,byte_size:x.byte_size,download_path:"/api/v1/admin/kyc/documents/"+x.id}))});}
 const download=p.match(/^\/api\/v1\/admin\/kyc\/documents\/([^/]+)$/);if(download&&m==="GET"){if(!storageReady(env))return fail("private_supabase_storage_not_configured",503);const row=await env.DB.prepare("SELECT d.object_key,d.content_type FROM kyc_documents d JOIN kyc_submissions s ON s.id=d.submission_id WHERE d.id=?").bind(download[1]).first<any>();if(!row)return fail("document_not_found",404);const obj=await readKycFile(env,row.object_key);if(obj.status===404)return fail("document_not_found",404);if(!obj.ok)return fail("private_storage_download_failed",502);return new Response(obj.body,{headers:{"content-type":row.content_type,"cache-control":"private, no-store","content-disposition":"attachment",...cors}});}
 const review=p.match(/^\/api\/v1\/admin\/kyc\/([^/]+)\/review$/);if(review&&m==="POST"){const b=await bodyJson(req);if(!b||!["approved","rejected"].includes(b.status)||(b.status==="rejected"&&typeof b.reason!=="string"))return fail("valid_review_status_and_rejection_reason_required");const target=await env.DB.prepare("SELECT user_id FROM kyc_submissions WHERE id=?").bind(review[1]).first<{user_id:string}>();if(!target)return fail("submission_not_found",404);const res=await env.DB.prepare("UPDATE kyc_submissions SET status=?,rejection_reason=?,reviewer_id=?,reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(b.status,b.status==="rejected"?b.reason:null,who.id,review[1]).run();if(!res.meta.changes)return fail("submission_not_found",404);await audit(env,who.id,"kyc_"+b.status,"kyc_submission",review[1]);try{const approved=b.status==="approved";const reason=typeof b.reason==="string"?b.reason.trim():"";const message=approved?"Your identity verification has been approved. You can now request eligible deposit wallets.":"Your identity verification was not approved. Please review the administrator's feedback and resubmit the required documents."+(reason?" Reason: "+reason:"");await notifyUser(env,target.user_id,approved?"kyc_approved":"kyc_rejected",approved?"Identity verification approved":"Identity verification needs attention",message,"kyc_submission",review[1]);}catch(notificationError){console.error("kyc_review_notification_failed",String((notificationError as Error)?.message||"unknown"));}return json({submission_id:review[1],status:b.status});}
 if(p==="/api/v1/admin/wallet/assign-address"&&m==="POST"){
  const b=await bodyJson(req);
  if(!b||typeof b.user_id!=="string"||!assets[b.asset]?.includes(b.network)||typeof b.address!=="string"||b.address.length<10)return fail("invalid_address_assignment");
  if(b.network==="TRC20"&&(env.TRON_MAINNET_MONITOR_ENABLED!=="true"||!env.TRON_API_KEY))return fail("network_disabled",409);
  const address=b.address.trim();
  let activationHeight:number|null=null;
  if(b.asset==="BTC"&&b.network==="BITCOIN"){
   if(!isBitcoinTestnet4Address(address))return fail("valid_bitcoin_testnet4_address_required");
   try{activationHeight=parseBitcoinHeight(await bitcoinRpc(env,"getblockcount"))+1;}
   catch(error){const message=String((error as Error)?.message||"bitcoin_rpc_unavailable").replace(/[^A-Za-z0-9_]/g,"").slice(0,80);return fail(message||"bitcoin_rpc_unavailable",503);}
  }
  if(b.asset==="ETH"&&b.network==="ETHEREUM"){
   if(!isEthereumAddress(address))return fail("valid_ethereum_address_required");
   try{activationHeight=await getEthereumTipHeight(env)+1;}
   catch(error){const message=String((error as Error)?.message||"ethereum_rpc_unavailable").replace(/[^A-Za-z0-9_]/g,"").slice(0,80);return fail(message||"ethereum_rpc_unavailable",503);}
  }
  if(b.asset==="USDT"&&b.network==="ERC20"){
   if(!isEthereumAddress(address))return fail("valid_ethereum_address_required");
   try{activationHeight=await getEthereumTipHeight(env)+1;}
   catch(error){const message=String((error as Error)?.message||"ethereum_rpc_unavailable").replace(/[^A-Za-z0-9_]/g,"").slice(0,80);return fail(message||"ethereum_rpc_unavailable",503);}
  }
  if(b.asset==="USDT"&&b.network==="TRC20"){
   if(!await isTronAddress(address))return fail("valid_tron_address_required");
   try{activationHeight=await getTronTipHeight(env)+1;}
   catch(error){const message=String((error as Error)?.message||"tron_rpc_unavailable").replace(/[^A-Za-z0-9_]/g,"").slice(0,80);return fail(message||"tron_rpc_unavailable",503);}
  }
  const reqRow=await env.DB.prepare("SELECT id FROM wallet_address_requests WHERE user_id=? AND asset=? AND network=? AND status='pending' ORDER BY created_at LIMIT 1").bind(b.user_id,b.asset,b.network).first<{id:string}>();
  if(!reqRow)return fail("pending_address_request_not_found",404);
  const wa=id(),addressId=id();
  const statements:D1PreparedStatement[]=[
   env.DB.prepare("INSERT INTO wallet_accounts(id,user_id,asset,network) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM wallet_address_requests WHERE id=? AND status='pending')").bind(wa,b.user_id,b.asset,b.network,reqRow.id),
   env.DB.prepare("INSERT INTO deposit_addresses(id,wallet_account_id,network,address) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM wallet_accounts WHERE id=?)").bind(addressId,wa,b.network,address,wa),
   env.DB.prepare("INSERT OR IGNORE INTO wallet_balances(wallet_account_id,user_id,asset,network) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM wallet_accounts WHERE id=?)").bind(wa,b.user_id,b.asset,b.network,wa)
  ];
  if(activationHeight!==null&&b.network==="BITCOIN")statements.push(env.DB.prepare("INSERT INTO bitcoin_testnet4_watchlist(wallet_account_id,address,activation_height,status) SELECT ?,?,?, 'active' WHERE EXISTS(SELECT 1 FROM deposit_addresses WHERE id=? AND status='active')").bind(wa,address,activationHeight,addressId));
  if(activationHeight!==null&&["ETHEREUM","ERC20","TRC20"].includes(b.network))statements.push(env.DB.prepare("INSERT INTO chain_monitor_watchlist(wallet_account_id,network,address,activation_height,status) SELECT ?,?,?,?,'active' WHERE EXISTS(SELECT 1 FROM deposit_addresses WHERE id=? AND status='active') ON CONFLICT(wallet_account_id,network,address) DO UPDATE SET activation_height=excluded.activation_height,status='active'").bind(wa,b.network,address,activationHeight,addressId));
  statements.push(env.DB.prepare("UPDATE wallet_address_requests SET status='assigned' WHERE id=? AND status='pending' AND EXISTS(SELECT 1 FROM deposit_addresses WHERE id=? AND status='active')").bind(reqRow.id,addressId));
  const result=await env.DB.batch(statements);
  if(!result[0]?.meta?.changes||!result[result.length-1]?.meta?.changes)return fail("address_request_changed_retry",409);
  await audit(env,who.id,"deposit_address_assigned","wallet_account",wa,{asset:b.asset,network:b.network,activation_height:activationHeight,chain_monitor_registered:["ETHEREUM","ERC20","TRC20","BITCOIN"].includes(b.network)});
  return json({wallet_account_id:wa,asset:b.asset,network:b.network,address,activation_height:activationHeight},201);
 }
 if(p==="/api/v1/admin/chain/bitcoin-mainnet/wallet-accounts"&&m==="GET"){
  const columns=await env.DB.prepare("PRAGMA table_info(deposit_addresses)").all<{name:string}>();
  if(!(columns.results||[]).some(x=>x.name==="chain"))return fail("bitcoin_mainnet_schema_not_applied",503);
  const rows=await env.DB.prepare("SELECT wa.id AS wallet_account_id,u.email,EXISTS(SELECT 1 FROM bitcoin_mainnet_watchlist w WHERE w.wallet_account_id=wa.id AND w.status='active') AS mainnet_watched FROM wallet_accounts wa JOIN users u ON u.id=wa.user_id WHERE wa.asset='BTC' AND wa.network='BITCOIN' ORDER BY u.email").all<any>();
  return json({wallet_accounts:rows.results||[]});
 }
 if(p==="/api/v1/admin/wallet/requests"&&m==="GET"){const rows=await env.DB.prepare("SELECT r.id,r.user_id,u.email,r.asset,r.network,r.status,r.created_at FROM wallet_address_requests r JOIN users u ON u.id=r.user_id ORDER BY r.created_at DESC LIMIT 200").all();return json({requests:rows.results});}
 if(p==="/api/v1/admin/withdrawals"&&m==="GET"){const rows=await env.DB.prepare("SELECT w.id,w.user_id,u.email,wa.asset,wa.network,w.destination_address,w.amount_atomic,w.fee_atomic,w.status,w.tx_hash,w.created_at FROM withdrawal_requests w JOIN users u ON u.id=w.user_id JOIN wallet_accounts wa ON wa.id=w.wallet_account_id ORDER BY w.created_at DESC LIMIT 200").all<any>();return json({withdrawals:rows.results.map((r:any)=>({...r,amount:fromAtomicAmount(r.amount_atomic,assetDecimals[r.asset]??0),fee:fromAtomicAmount(r.fee_atomic,assetDecimals[r.asset]??0)}))});}
 const wr=p.match(/^\/api\/v1\/admin\/withdrawals\/([^/]+)\/review$/);
 if(wr&&m==="POST"){
  const b=await bodyJson(req);if(!b||!["approved","rejected"].includes(b.status))return fail("review_status_required");
  const w=await env.DB.prepare("SELECT w.id,w.user_id,w.wallet_account_id,w.amount_atomic,w.fee_atomic,w.status,wa.asset,wa.network FROM withdrawal_requests w JOIN wallet_accounts wa ON wa.id=w.wallet_account_id WHERE w.id=?").bind(wr[1]).first<any>();
  if(!w||w.status!=="pending_review")return fail("pending_withdrawal_not_found",404);
  if(b.status==="approved"){
   const res=await env.DB.prepare("UPDATE withdrawal_requests SET status='approved',reviewer_id=?,reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending_review'").bind(who.id,wr[1]).run();
   if(!res.meta.changes)return fail("pending_withdrawal_not_found",404);
   await audit(env,who.id,"withdrawal_approved_for_manual_signing","withdrawal",wr[1]);
   return json({withdrawal_id:wr[1],status:"approved",notice:"Approved for manual signing from your own wallet infrastructure. Funds remain reserved; no transaction has been broadcast."});
  }
  const balance=await env.DB.prepare("SELECT available_atomic,reserved_atomic,version FROM wallet_balances WHERE wallet_account_id=?").bind(w.wallet_account_id).first<any>();
  if(!balance)return fail("wallet_balance_not_found",409);
  const amount=BigInt(w.amount_atomic)+BigInt(w.fee_atomic),reserved=BigInt(balance.reserved_atomic);
  if(reserved<amount)return fail("reserved_balance_inconsistent",409);
  const op=id(),txid=id(),newAvailable=(BigInt(balance.available_atomic)+amount).toString(),newReserved=(reserved-amount).toString();
  const results=await env.DB.batch([
   env.DB.prepare("UPDATE wallet_balances SET available_atomic=?,reserved_atomic=?,version=version+1,last_operation_id=?,updated_at=CURRENT_TIMESTAMP WHERE wallet_account_id=? AND version=? AND reserved_atomic=? AND EXISTS(SELECT 1 FROM withdrawal_requests WHERE id=? AND status='pending_review')").bind(newAvailable,newReserved,op,w.wallet_account_id,balance.version,balance.reserved_atomic,wr[1]),
   env.DB.prepare("UPDATE withdrawal_requests SET status='rejected',reviewer_id=?,reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending_review' AND EXISTS(SELECT 1 FROM wallet_balances WHERE wallet_account_id=? AND last_operation_id=?)").bind(who.id,wr[1],w.wallet_account_id,op),
   env.DB.prepare("INSERT INTO ledger_transactions(id,reference_type,reference_id,status,user_id,asset,network,amount_atomic,description) SELECT ?, 'withdrawal_release', w.id, 'posted', w.user_id, wa.asset, wa.network, ?, 'Rejected withdrawal funds returned to available balance' FROM withdrawal_requests w JOIN wallet_accounts wa ON wa.id=w.wallet_account_id WHERE w.id=? AND w.status='rejected' AND EXISTS(SELECT 1 FROM wallet_balances WHERE wallet_account_id=? AND last_operation_id=?)").bind(txid,amount.toString(),wr[1],w.wallet_account_id,op),
   env.DB.prepare("INSERT INTO ledger_entries(id,transaction_id,account_code,asset,direction,amount_atomic) SELECT ?,?,?,?,'debit',? WHERE EXISTS(SELECT 1 FROM ledger_transactions WHERE id=?)").bind(id(),txid,"customer:"+w.user_id+":reserved",w.asset,amount.toString(),txid),
   env.DB.prepare("INSERT INTO ledger_entries(id,transaction_id,account_code,asset,direction,amount_atomic) SELECT ?,?,?,?,'credit',? WHERE EXISTS(SELECT 1 FROM ledger_transactions WHERE id=?)").bind(id(),txid,"customer:"+w.user_id+":available",w.asset,amount.toString(),txid)
  ]);
  if(!results[0]?.meta?.changes||!results[1]?.meta?.changes)return fail("withdrawal_state_changed_retry",409);
  await audit(env,who.id,"withdrawal_rejected_and_funds_released","withdrawal",wr[1]);
  return json({withdrawal_id:wr[1],status:"rejected",available_atomic:newAvailable,reserved_atomic:newReserved});
 }
 const wb=p.match(/^\/api\/v1\/admin\/withdrawals\/([^/]+)\/broadcast$/);
 if(wb&&m==="POST"){
  const b=await bodyJson(req);if(!b||typeof b.tx_hash!=="string"||!/^0x?[a-fA-F0-9]{64}$/.test(b.tx_hash.trim()))return fail("valid_transaction_hash_required");
  const row=await env.DB.prepare("SELECT id,status FROM withdrawal_requests WHERE id=?").bind(wb[1]).first<any>();
  if(!row||row.status!=="approved")return fail("withdrawal_not_approved_for_broadcast",409);
  const hashValue=b.tx_hash.trim().replace(/^0x/,"").toLowerCase();
  const result=await env.DB.prepare("UPDATE withdrawal_requests SET status='broadcast',tx_hash=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='approved'").bind(hashValue,wb[1]).run();
  if(!result.meta.changes)return fail("withdrawal_state_changed_retry",409);
  await audit(env,who.id,"withdrawal_broadcast_recorded","withdrawal",wb[1],{tx_hash:hashValue});
  return json({withdrawal_id:wb[1],status:"broadcast",tx_hash:hashValue,notice:"Broadcast recorded. Funds remain reserved until independent node confirmation."});
 }

 return fail("not_found",404);
}};
