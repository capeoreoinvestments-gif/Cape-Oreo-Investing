(async()=>{
 const box=document.getElementById('status');
 const token=new URLSearchParams(location.hash.replace(/^#/,'')).get('token')||new URLSearchParams(location.search).get('token');
 if(token)history.replaceState(null,'',location.pathname);
 if(!token){box.className='status bad';box.textContent='This verification link is incomplete. Open the latest verification email and use the full link.';return;}
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{
  const r=await fetch('https://cape-oreo-backend-3.onrender.com/api/verify-email',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),
   cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal
  });
  const j=await r.json().catch(()=>({}));
  if(r.ok&&j.ok&&j.verified){box.className='status good';box.textContent='Your email address is verified. You can now sign in to your account.';}
  else{box.className='status bad';box.textContent=j.error||j.message||'This link is invalid or has expired. Request a new verification email from your account.';}
 }catch(e){
  box.className='status bad';box.textContent=e&&e.name==='AbortError'?'The verification service did not respond in time. Please try again.':'The verification service could not be reached. Check your connection and open this link again.';
 }finally{clearTimeout(timer);}
})();
