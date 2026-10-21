/* Challenge Bat — vérification commune de l'adresse Firebase, v1.0.10.
   L'écran complète les contrôles serveur et ne donne aucun rôle utilisateur. */
window.CbatVerification = {
 async authorize(user){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),20000);
  try{
   const token=await user.getIdToken();
   const response=await fetch('https://ikea-pdf-analyzer-pntpqiubqq-ew.a.run.app/license',{
    headers:{Authorization:'Bearer '+token},signal:controller.signal
   });
   const data=await response.json();
   if(!response.ok||data.ok===false||!data.license||data.license.active!==true){
    const error=new Error('Accès non autorisé : ton compte doit disposer d’une licence active. Contacte ton administrateur.');
    error.accessDenied=true;throw error;
   }
   return data.license;
  }finally{clearTimeout(timer);}
 },
 mount({auth,onVerified,onBlocked,onSignedOut,allowedUser=()=>true}){
  const host=document.createElement('section');host.hidden=true;
  host.setAttribute('aria-label','Validation de votre adresse professionnelle');
  host.style.cssText='position:fixed;inset:0;z-index:100000;background:#edf3fb;overflow:auto;padding:24px;font:16px Arial,sans-serif;color:#0f172a';
  host.innerHTML=`<div style="max-width:460px;margin:5vh auto;background:white;padding:28px;border:1px solid #d5dce8;border-radius:22px;box-shadow:0 20px 60px #0f172a20">
  <p style="font-weight:bold;color:#13265d">Challenge Bat · Accès professionnel</p>
  <h1 style="font-size:25px">Vérifie ton adresse mail</h1>
  <p>Compte connecté : <strong data-email style="overflow-wrap:anywhere"></strong></p>
  <p>Cette validation est à faire une seule fois pour ce compte. Elle sera reconnue par les portails utilisant ce même compte Firebase.</p>
  <p>1. Demande le mail ci-dessous.<br>2. Clique sur le lien reçu (pense aux indésirables).<br>3. Reviens ici et clique sur « J’ai validé mon adresse ».</p>
  <div style="display:grid;gap:12px">
   <button type="button" data-send>Envoyer le mail de validation</button>
   <button type="button" data-check>J’ai validé mon adresse</button>
   <button type="button" data-out>Changer de compte / Déconnexion</button>
  </div>
  <p data-status role="status" aria-live="polite" style="line-height:1.5;min-height:3em"></p>
  </div>`;
  host.querySelectorAll('button').forEach(b=>b.style.cssText='font:700 15px Arial;padding:13px;border-radius:10px;border:1px solid #cbd5e1;cursor:pointer;background:#f1f5f9;color:#13265d');
  const find=q=>host.querySelector(q),send=find('[data-send]'),check=find('[data-check]'),out=find('[data-out]');
  send.style.background='#2463eb';send.style.color='white';
  document.body.append(host);
  let sequence=0,busy=false,current=null;
  const cooldown=new Map();
  const key=u=>'cbat-verification-sent:'+u.uid;
  function last(u){try{return Number(sessionStorage.getItem(key(u)))||cooldown.get(u.uid)||0}catch{return cooldown.get(u.uid)||0}}
  function note(u){cooldown.set(u.uid,Date.now());try{sessionStorage.setItem(key(u),String(Date.now()))}catch{}}
  const message=t=>{find('[data-status]').textContent=t};
  function controls(){
   const wait=current?Math.max(0,Math.ceil((last(current)+60000-Date.now())/1000)):0;
   send.disabled=busy||!current||wait>0||current.emailVerified;
   check.disabled=busy||!current;
   send.textContent=wait>0?'Renvoyer dans '+wait+' s':current&&last(current)?'Renvoyer le mail de validation':'Envoyer le mail de validation';
   for(const b of [send,check])b.style.opacity=b.disabled?'.55':'1';
  }
  const active=(user,n)=>auth.currentUser===user&&sequence===n;
  function errorText(e){
   if(e.accessDenied)return e.message;
   if(e.name==='AbortError'||e instanceof TypeError)return 'Impossible de vérifier les autorisations. Vérifie ta connexion puis clique sur « J’ai validé mon adresse » pour réessayer.';
   if(e.code==='auth/too-many-requests')return 'Trop de demandes. Patiente quelques minutes avant de réessayer.';
   if(e.code==='auth/network-request-failed')return 'Connexion Internet indisponible. Réessaie quand elle est rétablie.';
   if(e.code==='auth/user-disabled'||e.code==='auth/user-token-expired')return 'Cette session n’est plus valide. Déconnecte-toi puis reconnecte-toi.';
   return 'La vérification n’a pas abouti. Réessaie ; si le problème persiste, contacte ton administrateur.';
  }
  async function evaluate(user){
   const n=++sequence;current=user;busy=true;
   if(!user){host.hidden=true;busy=false;onSignedOut();return;}
   host.hidden=false;find('[data-email]').textContent=user.email||'';message('Vérification du compte…');onBlocked();controls();
   if(!allowedUser(user)){await auth.signOut();return;}
   try{
    await user.reload();if(!active(user,n))return;
    if(!user.emailVerified){message('Ton adresse n’est pas encore validée. Demande le mail ou ouvre le lien déjà reçu.');return;}
    await user.getIdToken(true);if(!active(user,n))return;
    const license=await window.CbatVerification.authorize(user);if(!active(user,n))return;
    await onVerified(user,()=>active(user,n),license);if(!active(user,n))return;
    host.hidden=true;
    window.dispatchEvent(new Event('cbat:email-verified'));
   }catch(e){if(active(user,n)){onBlocked();message(errorText(e));}}
   finally{if(active(user,n)){busy=false;controls();}}
  }
  send.onclick=async()=>{
   const user=auth.currentUser,n=sequence;if(!user||busy||send.disabled)return;
   busy=true;controls();message('Envoi du mail…');
   try{
    auth.languageCode='fr';await user.sendEmailVerification();
    if(active(user,n)){note(user);message('Mail envoyé à '+user.email+'. Ouvre le lien reçu, puis reviens cliquer sur « J’ai validé mon adresse ».');}
   }catch(e){if(active(user,n))message(errorText(e));}
   finally{if(active(user,n)){busy=false;controls();}}
  };
  check.onclick=()=>{if(!busy)evaluate(auth.currentUser)};
  out.onclick=async()=>{try{await auth.signOut()}catch{message('Déconnexion impossible. Vérifie ta connexion Internet.')}};
  const interval=setInterval(()=>{if(!host.hidden)controls()},1000);
  const unsubscribe=auth.onAuthStateChanged(evaluate);
  return {refresh:()=>evaluate(auth.currentUser),destroy(){unsubscribe();clearInterval(interval);host.remove()}};
 }
};
