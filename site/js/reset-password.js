const form=document.getElementById('form'),box=document.getElementById('status'),btn=document.getElementById('submit');
const token=new URLSearchParams(location.hash.replace(/^#/,'')).get('token')||new URLSearchParams(location.search).get('token');
if(token)history.replaceState(null,'',location.pathname);
form.addEventListener('submit',async e=>{
 e.preventDefault();
 const password=document.getElementById('pw').value,confirm=document.getElementById('confirm').value;
 box.hidden=false;box.className='status';
 if(!token){box.className='status bad';box.textContent='The reset link is incomplete.';return;}
 if(password.length<12){box.className='status bad';box.textContent='Choose a password with at least 12 characters.';return;}
 if(password!==confirm){box.className='status bad';box.textContent='The passwords do not match.';return;}
 btn.disabled=true;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{
  const r=await fetch('https://cape-oreo-backend-3.onrender.com/api/reset-password',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,password}),
   cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:controller.signal
  });
  const j=await r.json().catch(()=>({}));
  if(r.ok&&j.ok){
   box.className='status good';box.textContent='Your password has been updated. Return to the site and sign in with your new password.';
   form.reset();try{sessionStorage.removeItem('cape-oreo-auth-token');sessionStorage.removeItem('cape-oreo-owner-passcode');}catch(_){}
  }else{box.className='status bad';box.textContent='The reset link is invalid or has expired. Request a new password reset email.';}
 }catch(e){
  box.className='status bad';box.textContent=e&&e.name==='AbortError'?'The password service did not respond in time. Please try again.':'The password service could not be reached. Please try again.';
 }finally{clearTimeout(timer);btn.disabled=false;}
});
