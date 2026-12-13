export interface Env {
  DB: D1Database;
  SUPABASE_S3_ACCESS_KEY_ID?: string;
  SUPABASE_S3_SECRET_ACCESS_KEY?: string;
  ADMIN_BOOTSTRAP_SECRET?: string;
}
const cors={"access-control-allow-origin":"https://cape-oreo-securities-crypto.onrender.com","access-control-allow-methods":"GET, POST, OPTIONS","access-control-allow-headers":"authorization, content-type, x-bootstrap-secret, x-chain-monitor-secret","access-control-max-age":"86400","vary":"Origin"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer","content-security-policy":"default-src 'none'; frame-ancestors 'none'",...cors}});
const fail=(error:string,status=400)=>json({error},status);
const id=()=>crypto.randomUUID();
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,"0")).join("");
const hash=async(s:string)=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
const randomToken=()=>{const b=new Uint8Array(32);crypto.getRandomValues(b);return Array.from(b).map(x=>x.toString(16).padStart(2,"0")).join("");};
// Cloudflare Workers rejects PBKDF2 iteration counts above 100,000; migrate to Argon2id or an external auth service for a stronger production work factor.
async function derivePasswordBits(password:string,salt:string){const material=new TextEncoder().encode(password);let key:CryptoKey;try{key=await crypto.subtle.importKey("raw",material,"PBKDF2",false,["deriveBits"]);}catch(error){throw new Error("pbkdf2_import_"+String((error as Error)?.name||"UnknownError"));}try{return await crypto.subtle.deriveBits({name:"PBKDF2",salt:new TextEncoder().encode(salt),iterations:100000,hash:"SHA-256"},key,256);}catch(error){throw new Error("pbkdf2_derive_"+String((error as Error)?.name||"UnknownError"));}}
async function passwordHash(password:string){const salt=randomToken();const bits=await derivePasswordBits(password,salt);return salt+"$"+hex(bits);}
async function verifyPassword(password:string,stored:string){const [salt,want]=stored.split("$");const bits=await derivePasswordBits(password,salt);return hex(bits)===want;}
async function bodyJson(req:Request){try{return await req.json() as Record<string,any>}catch{return null}}
async function session(req:Request,env:Env){const token=req.headers.get("authorization")?.replace(/^Bearer\s+/i,"");if(!token)return null;return await env.DB.prepare("SELECT u.id,u.email,u.role FROM auth_sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?").bind(await hash(token),new Date().toISOString()).first<{id:string,email:string,role:string}>();}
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
export default {async fetch(req:Request,env:Env):Promise<Response>{
 const u=new URL(req.url),p=u.pathname,m=req.method;
 if(m==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(p==="/"||p==="/health")return json({service:"cape-oreo-securities-and-crypto-api",status:"ok",version:"0.3.0",capabilities:{databaseConfigured:Boolean(env.DB),privateDocumentStorageConfigured:storageReady(env),privateDocumentStorageProvider:"supabase_storage_s3",authentication:"enabled",kyc:storageReady(env)?"enabled":"awaiting_supabase_s3_credentials",depositAddressIssuance:"admin_controlled",chainCredit:"disabled_until_trusted_monitor",withdrawals:"manual_review_only",automatedSigning:false}});
 if(!env.DB)return fail("database_unavailable",503);
 if(p==="/api/v1/auth/register"&&m==="POST"){const b=await bodyJson(req);if(!b||typeof b.email!=="string"||typeof b.password!=="string"||b.password.length<12||b.password.length>200)return fail("valid_email_and_password_min_12_chars_required");const email=b.email.trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail("invalid_email");const existing=await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first<{id:string}>();if(existing)return fail("account_already_exists",409);const uid=id();let pwdHash:string;try{pwdHash=await passwordHash(b.password);}catch(error){const diagnostic=String((error as Error)?.message||"unknown").replace(/[^A-Za-z0-9_]/g,"").slice(0,80);console.error("customer_password_hash_failed",diagnostic);return fail("password_hash_failed_"+diagnostic,500)}try{await env.DB.prepare("INSERT INTO users(id,email,password_hash) VALUES(?,?,?)").bind(uid,email,pwdHash).run();}catch(error){const message=String((error as Error)?.message||error);console.error("customer_user_insert_failed",message);if(/unique constraint failed:\s*users\.email/i.test(message))return fail("account_already_exists",409);return fail("user_record_insert_failed",500)}const token=randomToken();await env.DB.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").bind(id(),uid,await hash(token),new Date(Date.now()+7*86400000).toISOString()).run();return json({user:{id:uid,email,role:"customer"},token},201);}
 if(p==="/api/v1/auth/login"&&m==="POST"){const b=await bodyJson(req);if(!b||typeof b.email!=="string"||typeof b.password!=="string")return fail("email_and_password_required");const user=await env.DB.prepare("SELECT id,email,password_hash,role FROM users WHERE email=?").bind(b.email.trim().toLowerCase()).first<any>();if(!user?.password_hash||!await verifyPassword(b.password,user.password_hash))return fail("invalid_credentials",401);const token=randomToken();await env.DB.prepare("INSERT INTO auth_sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").bind(id(),user.id,await hash(token),new Date(Date.now()+7*86400000).toISOString()).run();return json({user:{id:user.id,email:user.email,role:user.role},token});}
 if(p==="/api/v1/admin/bootstrap"&&m==="POST"){if(!env.ADMIN_BOOTSTRAP_SECRET)return fail("admin_bootstrap_not_configured",503);if(req.headers.get("x-bootstrap-secret")!==env.ADMIN_BOOTSTRAP_SECRET)return fail("unauthorized",401);const b=await bodyJson(req);if(!b||typeof b.email!=="string"||typeof b.password!=="string"||b.password.length<16)return fail("email_and_password_min_16_chars_required");const email=b.email.trim().toLowerCase();const admins=await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role='admin'").first<{n:number}>();if((admins?.n||0)>0)return fail("admin_already_bootstrapped",409);const uid=id();try{await env.DB.prepare("INSERT INTO users(id,email,password_hash,role) VALUES(?,?,?,'admin')").bind(uid,email,await passwordHash(b.password)).run();}catch{return fail("account_already_exists",409)}await audit(env,uid,"admin_bootstrap","user",uid);return json({created:true,user:{id:uid,email,role:"admin"}},201);}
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
 if(p==="/api/v1/kyc"&&m==="POST"){if(!storageReady(env))return fail("private_supabase_storage_not_configured",503);const form=await req.formData();const country=String(form.get("document_country")||"").trim();const type=String(form.get("document_type")||"").trim();if(!country||!type)return fail("document_country_and_type_required");const files:{kind:string,file:File}[]=[];for(const kind of ["id_front","id_back","selfie_with_id","proof_of_address"]){const file=form.get(kind);if(!(file instanceof File)){if(kind==="proof_of_address")continue;return fail("missing_"+kind);}if(file.size<1||file.size>5242880||!["image/jpeg","image/png","application/pdf"].includes(file.type)||!await validKycFile(file))return fail("invalid_file_"+kind);files.push({kind,file});}const sub=id();const uploaded:string[]=[];try{await env.DB.prepare("INSERT INTO kyc_submissions(id,user_id,document_country,document_type) VALUES(?,?,?,?)").bind(sub,who.id,country,type).run();for(const item of files){const key="kyc/"+who.id+"/"+sub+"/"+item.kind+"/"+id();await storeKycFile(env,key,item.file);uploaded.push(key);await env.DB.prepare("INSERT INTO kyc_documents(id,submission_id,document_kind,object_key,content_type,byte_size) VALUES(?,?,?,?,?,?)").bind(id(),sub,item.kind,key,item.file.type,item.file.size).run();}try{await notifyUser(env,who.id,"kyc_submitted","Verification submitted","We received your identity documents. Your verification is awaiting review.","kyc_submission",sub);}catch(notificationError){console.error("kyc_submission_notification_failed",String((notificationError as Error)?.message||"unknown"));}return json({submission_id:sub,status:"pending"},201);}catch(error){console.error("kyc_submission_failed",String((error as Error)?.message||"unknown"));for(const key of uploaded){try{await removeKycFile(env,key)}catch(cleanupError){console.error("kyc_storage_cleanup_failed",String((cleanupError as Error)?.message||"unknown"));}}await env.DB.prepare("DELETE FROM kyc_documents WHERE submission_id=?").bind(sub).run();await env.DB.prepare("DELETE FROM kyc_submissions WHERE id=?").bind(sub).run();return fail("kyc_upload_failed_"+String((error as Error)?.message||"unknown").replace(/[^A-Za-z0-9_]/g,"").slice(0,80),503);}}
 if(p==="/api/v1/kyc/status"&&m==="GET"){const rows=await env.DB.prepare("SELECT id,status,document_country,document_type,rejection_reason,submitted_at,reviewed_at FROM kyc_submissions WHERE user_id=? ORDER BY submitted_at DESC").bind(who.id).all();return json({submissions:rows.results});}
 if(p==="/api/v1/wallet/addresses"&&m==="GET"){const rows=await env.DB.prepare("SELECT wa.asset,wa.network,da.address,da.status FROM wallet_accounts wa LEFT JOIN deposit_addresses da ON da.wallet_account_id=wa.id AND da.status='active' WHERE wa.user_id=? ORDER BY wa.asset,wa.network").bind(who.id).all();return json({addresses:rows.results,notice:"Only use the exact asset/network shown. Deposits credit after independent blockchain verification and required confirmations."});}
 if(p==="/api/v1/wallet/address-requests"&&m==="POST"){const b=await bodyJson(req);if(!b||!assets[b.asset]?.includes(b.network))return fail("unsupported_asset_network");const kyc=await env.DB.prepare("SELECT status FROM kyc_submissions WHERE user_id=? ORDER BY submitted_at DESC LIMIT 1").bind(who.id).first<any>();if(kyc?.status!=="approved")return fail("kyc_approval_required",403);const rid=id();await env.DB.prepare("INSERT INTO wallet_address_requests(id,user_id,asset,network) VALUES(?,?,?,?)").bind(rid,who.id,b.asset,b.network).run();return json({request_id:rid,status:"pending"},201);}
 if(p==="/api/v1/withdrawals"&&m==="POST"){const b=await bodyJson(req);if(!b||!assets[b.asset]?.includes(b.network)||typeof b.destination_address!=="string"||!b.destination_address.trim()||typeof b.amount_atomic!=="string"||!/^\d+$/.test(b.amount_atomic)||BigInt(b.amount_atomic)<=0n)return fail("invalid_withdrawal_request");const kyc=await env.DB.prepare("SELECT status FROM kyc_submissions WHERE user_id=? ORDER BY submitted_at DESC LIMIT 1").bind(who.id).first<any>();if(kyc?.status!=="approved")return fail("kyc_approval_required",403);const wa=await env.DB.prepare("SELECT id FROM wallet_accounts WHERE user_id=? AND asset=? AND network=?").bind(who.id,b.asset,b.network).first<any>();if(!wa)return fail("wallet_not_available",404);const wid=id();await env.DB.prepare("INSERT INTO withdrawal_requests(id,user_id,wallet_account_id,destination_address,amount_atomic,fee_atomic) VALUES(?,?,?,?,?,?)").bind(wid,who.id,wa.id,b.destination_address.trim(),b.amount_atomic,typeof b.fee_atomic==="string"&&/^\d+$/.test(b.fee_atomic)?b.fee_atomic:"0").run();return json({withdrawal_id:wid,status:"pending_review"},201);}
 if(p==="/api/v1/withdrawals"&&m==="GET"){const rows=await env.DB.prepare("SELECT id,destination_address,amount_atomic,fee_atomic,status,tx_hash,created_at FROM withdrawal_requests WHERE user_id=? ORDER BY created_at DESC").bind(who.id).all();return json({withdrawals:rows.results});}
 if(who.role!=="admin")return fail("admin_required",403);
 if(p==="/api/v1/admin/kyc/storage-test"&&m==="POST"){
  if(!storageReady(env))return fail("private_supabase_storage_not_configured",503);
  try{const result=await testKycStorage(env);await audit(env,who.id,"kyc_storage_self_test","storage_bucket",KYC_BUCKET,result);return json(result);}
  catch(error){const message=String((error as Error)?.message||"storage_self_test_failed").replace(/[^A-Za-z0-9_]/g,"").slice(0,100);console.error("kyc_storage_self_test_failed",message);return fail(message||"storage_self_test_failed",502);}
 }
 if(p==="/api/v1/admin/kyc/storage-test"&&m==="POST"){
  if(!storageReady(env))return fail("private_supabase_storage_not_configured",503);
  try{const result=await testKycStorage(env);await audit(env,who.id,"kyc_storage_self_test","storage_bucket",KYC_BUCKET,result);return json(result);}
  catch(error){const message=String((error as Error)?.message||"storage_self_test_failed").replace(/[^A-Za-z0-9_]/g,"").slice(0,100);console.error("kyc_storage_self_test_failed",message);return fail(message||"storage_self_test_failed",502);}
 }
 if(p==="/api/v1/admin/customers"&&m==="GET"){const q=(u.searchParams.get("q")||"").trim().toLowerCase().slice(0,100);const rows=await env.DB.prepare("SELECT u.id,u.email,u.role,u.status,u.created_at,(SELECT k.status FROM kyc_submissions k WHERE k.user_id=u.id ORDER BY k.submitted_at DESC LIMIT 1) AS kyc_status,(SELECT COUNT(*) FROM wallet_accounts w WHERE w.user_id=u.id) AS wallet_count FROM users u WHERE (?='' OR lower(u.email) LIKE ?) ORDER BY u.created_at DESC LIMIT 200").bind(q,"%"+q+"%").all();return json({customers:rows.results});}
 if(p==="/api/v1/admin/kyc"&&m==="GET"){const rows=await env.DB.prepare("SELECT k.id,k.user_id,u.email,k.status,k.document_country,k.document_type,k.rejection_reason,k.submitted_at FROM kyc_submissions k JOIN users u ON u.id=k.user_id ORDER BY k.submitted_at DESC LIMIT 200").all();return json({submissions:rows.results});}
 const doc=p.match(/^\/api\/v1\/admin\/kyc\/([^/]+)\/documents$/);if(doc&&m==="GET"){if(!storageReady(env))return fail("private_supabase_storage_not_configured",503);const rows=await env.DB.prepare("SELECT id,document_kind,object_key,content_type,byte_size FROM kyc_documents WHERE submission_id=?").bind(doc[1]).all();return json({documents:rows.results.map((x:any)=>({id:x.id,kind:x.document_kind,content_type:x.content_type,byte_size:x.byte_size,download_path:"/api/v1/admin/kyc/documents/"+x.id}))});}
 const download=p.match(/^\/api\/v1\/admin\/kyc\/documents\/([^/]+)$/);if(download&&m==="GET"){if(!storageReady(env))return fail("private_supabase_storage_not_configured",503);const row=await env.DB.prepare("SELECT d.object_key,d.content_type FROM kyc_documents d JOIN kyc_submissions s ON s.id=d.submission_id WHERE d.id=?").bind(download[1]).first<any>();if(!row)return fail("document_not_found",404);const obj=await readKycFile(env,row.object_key);if(obj.status===404)return fail("document_not_found",404);if(!obj.ok)return fail("private_storage_download_failed",502);return new Response(obj.body,{headers:{"content-type":row.content_type,"cache-control":"private, no-store","x-content-type-options":"nosniff","content-disposition":"attachment",...cors}});}
 const review=p.match(/^\/api\/v1\/admin\/kyc\/([^/]+)\/review$/);if(review&&m==="POST"){const b=await bodyJson(req);if(!b||!["approved","rejected"].includes(b.status)||(b.status==="rejected"&&typeof b.reason!=="string"))return fail("valid_review_status_and_rejection_reason_required");const target=await env.DB.prepare("SELECT user_id FROM kyc_submissions WHERE id=?").bind(review[1]).first<{user_id:string}>();if(!target)return fail("submission_not_found",404);const res=await env.DB.prepare("UPDATE kyc_submissions SET status=?,rejection_reason=?,reviewer_id=?,reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(b.status,b.status==="rejected"?b.reason:null,who.id,review[1]).run();if(!res.meta.changes)return fail("submission_not_found",404);await audit(env,who.id,"kyc_"+b.status,"kyc_submission",review[1]);try{const approved=b.status==="approved";const reason=typeof b.reason==="string"?b.reason.trim():"";const message=approved?"Your identity verification has been approved. You can now request eligible deposit wallets.":"Your identity verification was not approved. Please review the administrator's feedback and resubmit the required documents."+(reason?" Reason: "+reason:"");await notifyUser(env,target.user_id,approved?"kyc_approved":"kyc_rejected",approved?"Identity verification approved":"Identity verification needs attention",message,"kyc_submission",review[1]);}catch(notificationError){console.error("kyc_review_notification_failed",String((notificationError as Error)?.message||"unknown"));}return json({submission_id:review[1],status:b.status});}
 if(p==="/api/v1/admin/wallet/assign-address"&&m==="POST"){const b=await bodyJson(req);if(!b||typeof b.user_id!=="string"||!assets[b.asset]?.includes(b.network)||typeof b.address!=="string"||b.address.length<10)return fail("invalid_address_assignment");const reqRow=await env.DB.prepare("SELECT id FROM wallet_address_requests WHERE user_id=? AND asset=? AND network=? AND status='pending' ORDER BY created_at LIMIT 1").bind(b.user_id,b.asset,b.network).first<any>();if(!reqRow)return fail("pending_address_request_not_found",404);const wa=id();await env.DB.prepare("INSERT INTO wallet_accounts(id,user_id,asset,network) VALUES(?,?,?,?)").bind(wa,b.user_id,b.asset,b.network).run();await env.DB.prepare("INSERT INTO deposit_addresses(id,wallet_account_id,network,address) VALUES(?,?,?,?)").bind(id(),wa,b.network,b.address.trim()).run();await env.DB.prepare("UPDATE wallet_address_requests SET status='assigned' WHERE id=?").bind(reqRow.id).run();await audit(env,who.id,"deposit_address_assigned","wallet_account",wa,{asset:b.asset,network:b.network});return json({wallet_account_id:wa,asset:b.asset,network:b.network,address:b.address.trim()},201);}
 if(p==="/api/v1/admin/wallet/requests"&&m==="GET"){const rows=await env.DB.prepare("SELECT r.id,r.user_id,u.email,r.asset,r.network,r.status,r.created_at FROM wallet_address_requests r JOIN users u ON u.id=r.user_id ORDER BY r.created_at DESC LIMIT 200").all();return json({requests:rows.results});}
 if(p==="/api/v1/admin/withdrawals"&&m==="GET"){const rows=await env.DB.prepare("SELECT w.id,w.user_id,u.email,wa.asset,wa.network,w.destination_address,w.amount_atomic,w.fee_atomic,w.status,w.created_at FROM withdrawal_requests w JOIN users u ON u.id=w.user_id JOIN wallet_accounts wa ON wa.id=w.wallet_account_id ORDER BY w.created_at DESC LIMIT 200").all();return json({withdrawals:rows.results});}
 const wr=p.match(/^\/api\/v1\/admin\/withdrawals\/([^/]+)\/review$/);if(wr&&m==="POST"){const b=await bodyJson(req);if(!b||!["approved","rejected"].includes(b.status))return fail("review_status_required");const res=await env.DB.prepare("UPDATE withdrawal_requests SET status=?,reviewer_id=?,reviewed_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending_review'").bind(b.status,who.id,wr[1]).run();if(!res.meta.changes)return fail("pending_withdrawal_not_found",404);await audit(env,who.id,"withdrawal_"+b.status,"withdrawal",wr[1]);return json({withdrawal_id:wr[1],status:b.status,notice:"Approval is a review decision only. It does not sign or broadcast a transaction."});}

 return fail("not_found",404);
}};
