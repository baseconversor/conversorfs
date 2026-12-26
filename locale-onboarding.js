(()=>{'use strict';
if(window.__fsLocaleOnboardingLoaded)return;window.__fsLocaleOnboardingLoaded=true;
const SUPABASE_URL='https://piskplionlvgrthmpzai.supabase.co';
const KEY='sb_publishable_KVJyBF2EWr5D4AsVOoMmvQ_xfYzz_0K';
const CODES=["AD","AE","AF","AG","AI","AL","AM","AO","AQ","AR","AS","AT","AU","AW","AX","AZ","BA","BB","BD","BE","BF","BG","BH","BI","BJ","BL","BM","BN","BO","BQ","BR","BS","BT","BV","BW","BY","BZ","CA","CC","CD","CF","CG","CH","CI","CK","CL","CM","CN","CO","CR","CU","CV","CW","CX","CY","CZ","DE","DJ","DK","DM","DO","DZ","EC","EE","EG","EH","ER","ES","ET","FI","FJ","FK","FM","FO","FR","GA","GB","GD","GE","GF","GG","GH","GI","GL","GM","GN","GP","GQ","GR","GS","GT","GU","GW","GY","HK","HM","HN","HR","HT","HU","ID","IE","IL","IM","IN","IO","IQ","IR","IS","IT","JE","JM","JO","JP","KE","KG","KH","KI","KM","KN","KP","KR","KW","KY","KZ","LA","LB","LC","LI","LK","LR","LS","LT","LU","LV","LY","MA","MC","MD","ME","MF","MG","MH","MK","ML","MM","MN","MO","MP","MQ","MR","MS","MT","MU","MV","MW","MX","MY","MZ","NA","NC","NE","NF","NG","NI","NL","NO","NP","NR","NU","NZ","OM","PA","PE","PF","PG","PH","PK","PL","PM","PN","PR","PS","PT","PW","PY","QA","RE","RO","RS","RU","RW","SA","SB","SC","SD","SE","SG","SH","SI","SJ","SK","SL","SM","SN","SO","SR","SS","ST","SV","SX","SY","SZ","TC","TD","TF","TG","TH","TJ","TK","TL","TM","TN","TO","TR","TT","TV","TW","TZ","UA","UG","UM","US","UY","UZ","VA","VC","VE","VG","VI","VN","VU","WF","WS","YE","YT","ZA","ZM","ZW"];
const LANGS=[["ar","العربية"],["bn","বাংলা"],["de","Deutsch"],["en","English"],["es","Español"],["fa","فارسی"],["fr","Français"],["ha","Hausa"],["hi","हिन्दी"],["id","Bahasa Indonesia"],["it","Italiano"],["ja","日本語"],["jv","Basa Jawa"],["ko","한국어"],["mr","मराठी"],["ms","Bahasa Melayu"],["nl","Nederlands"],["pa","ਪੰਜਾਬੀ"],["pl","Polski"],["pt","Português"],["ru","Русский"],["sw","Kiswahili"],["ta","தமிழ்"],["te","తెలుగు"],["th","ไทย"],["tr","Türkçe"],["uk","Українська"],["ur","اردو"],["vi","Tiếng Việt"],["zh","中文"]];
const display=new Intl.DisplayNames(['pt-BR'],{type:'region'});
const flag=code=>[...code.toUpperCase()].map(ch=>String.fromCodePoint(127397+ch.charCodeAt(0))).join('');
const guess=(navigator.language||'pt-BR').split('-');
const defaultCountry=(guess[1]||'BR').toUpperCase();
const defaultLang=(guess[0]||'pt').toLowerCase();
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function start(){
 const client=window.conversorFsSupabase||window.supabaseClient||window._supabase||window.supabase?.createClient?.(SUPABASE_URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,storage:window.conversorFsAuthStorage||localStorage,storageKey:'fs20-conversor-auth'}});
 if(!client)return;
 const {data:{session}}=await client.auth.getSession();if(!session?.user)return;
 const {data:existing,error}=await client.from('user_locale_preferences').select('user_id').eq('user_id',session.user.id).maybeSingle();
 if(error){console.warn('Não foi possível consultar idioma e país:',error);return;}if(existing)return;
 const countries=CODES.map(code=>({code,name:display.of(code)||code,flag:flag(code)})).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
 let selectedCountry=countries.find(c=>c.code===defaultCountry)||countries.find(c=>c.code==='BR');
 let selectedLang=LANGS.find(l=>l[0]===defaultLang)||LANGS.find(l=>l[0]==='pt');
 const style=document.createElement('style');style.textContent=`
 #fs-locale-overlay{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.78);display:grid;place-items:center;padding:18px;font-family:Inter,system-ui,sans-serif}
 #fs-locale-card{width:min(100%,460px);max-height:min(90dvh,760px);overflow:auto;background:#151518;color:#f7f7f8;border:1px solid #34343a;border-radius:22px;padding:24px;box-shadow:0 24px 80px #0009}
 #fs-locale-card h2{font-size:23px;margin:0 0 8px;font-weight:850}#fs-locale-card p{color:#b7b7c0;font-size:13px;line-height:1.55;margin:0 0 20px}
 #fs-locale-card label{display:block;font-size:12px;font-weight:750;margin:14px 0 7px}
 #fs-locale-card input,#fs-locale-card select{width:100%;padding:13px 14px;border-radius:12px;border:1px solid #414149;background:#202025;color:white;font-size:15px;outline:none}
 #fs-locale-results{max-height:190px;overflow:auto;border:1px solid #34343a;border-radius:12px;margin-top:5px;background:#202025}
 #fs-locale-results button{display:flex;align-items:center;gap:10px;width:100%;padding:10px 12px;border:0;border-bottom:1px solid #34343a;background:transparent;color:white;text-align:left;font-size:14px}
 #fs-locale-results button[aria-selected=true]{background:#ff771426;color:#ff9a52}
 #fs-locale-save{width:100%;padding:14px;border:0;border-radius:12px;background:#ff7714;color:#17110c;font-weight:850;font-size:15px;margin-top:20px}
 #fs-locale-save:disabled{opacity:.55}#fs-locale-picked{font-size:12px;color:#ffad70;margin-top:7px}
 `;document.head.appendChild(style);
 const overlay=document.createElement('div');overlay.id='fs-locale-overlay';overlay.innerHTML=`
 <section id="fs-locale-card" role="dialog" aria-modal="true" aria-labelledby="fs-locale-title">
 <div style="font-size:30px;margin-bottom:10px">🌎</div><h2 id="fs-locale-title">Bem-vindo ao Conversor FS!</h2>
 <p>Para melhorar sua experiência e oferecer traduções no idioma certo, selecione seu país e idioma. Essa escolha será solicitada apenas uma vez e poderá ser usada para aprimorar o atendimento e as traduções.</p>
 <label for="fs-locale-country-search">Seu país</label><input id="fs-locale-country-search" type="search" autocomplete="off" placeholder="Digite para buscar seu país..." aria-label="Buscar país">
 <div id="fs-locale-results" role="listbox" aria-label="Países"></div><div id="fs-locale-picked"></div>
 <label for="fs-locale-language">Seu idioma</label><select id="fs-locale-language"></select>
 <button id="fs-locale-save" type="button">Confirmar país e idioma</button>
 </section>`;
 document.body.appendChild(overlay);
 const search=overlay.querySelector('#fs-locale-country-search'),results=overlay.querySelector('#fs-locale-results'),picked=overlay.querySelector('#fs-locale-picked'),language=overlay.querySelector('#fs-locale-language'),save=overlay.querySelector('#fs-locale-save');
 LANGS.forEach(([code,name])=>{const o=document.createElement('option');o.value=code;o.textContent=name;language.appendChild(o);});language.value=selectedLang[0];
 function renderCountries(){const q=search.value.trim().toLocaleLowerCase('pt-BR');const matches=countries.filter(c=>!q||c.name.toLocaleLowerCase('pt-BR').includes(q)||c.code.toLowerCase().includes(q));results.innerHTML=matches.slice(0,80).map(c=>'<button type="button" role="option" aria-selected="'+(selectedCountry?.code===c.code)+'" data-code="'+c.code+'"><span style="font-size:20px">'+c.flag+'</span><span>'+esc(c.name)+'</span><small style="margin-left:auto;color:#999">'+c.code+'</small></button>').join('')||'<div style="padding:12px;color:#aaa">Nenhum país encontrado.</div>';results.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{selectedCountry=countries.find(c=>c.code===b.dataset.code);picked.textContent=selectedCountry.flag+' '+selectedCountry.name;renderCountries();}));}
 search.value='';picked.textContent=selectedCountry.flag+' '+selectedCountry.name;renderCountries();search.addEventListener('input',renderCountries);
 save.addEventListener('click',async()=>{if(!selectedCountry||!language.value)return;save.disabled=true;save.textContent='Salvando...';const lang=LANGS.find(l=>l[0]===language.value);const {error}=await client.from('user_locale_preferences').upsert({user_id:session.user.id,country_code:selectedCountry.code,country_name:selectedCountry.name,language_code:lang[0],language_name:lang[1],flag_emoji:selectedCountry.flag,updated_at:new Date().toISOString()},{onConflict:'user_id'});if(error){console.error(error);save.disabled=false;save.textContent='Tentar novamente';alert('Não foi possível salvar sua escolha. Verifique sua conexão e tente novamente.');return;}overlay.remove();style.remove();document.documentElement.lang=lang[0];window.fsUserLocale={country:selectedCountry,language:{code:lang[0],name:lang[1]}};window.dispatchEvent(new CustomEvent('fs:locale-ready',{detail:window.fsUserLocale}));});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>start().catch(console.error),{once:true});else start().catch(console.error);
})();