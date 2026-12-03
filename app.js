import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import {SUPABASE_URL,SUPABASE_KEY} from './config.js';
const $=s=>document.querySelector(s), el=(tag,text)=>{const e=document.createElement(tag); if(text!==undefined)e.textContent=text; return e};
const card=$('.container-card'), msg=el('p'); msg.setAttribute('role','status'); card.prepend(msg);
const say=t=>msg.textContent=t;
const check=({data,error})=>{if(error)throw Error(error.message);return data};
const run=fn=>async e=>{e?.preventDefault();try{await fn(e)}catch(err){say(err.message)}};
const page=location.pathname.split('/').pop()||'index.html';
async function main(){
 if(SUPABASE_URL.includes('YOUR_PROJECT')||SUPABASE_KEY.includes('YOUR_')){card.replaceChildren(msg);say('Configure your Supabase URL and publishable key in config.js first.');return;}
 const db=createClient(SUPABASE_URL,SUPABASE_KEY);
 const fill=(tr,values)=>values.forEach(v=>tr.append(el('td',v??'—')));
 if(page==='form.html'){
 const id=new URLSearchParams(location.search).get('id'); const form=$('form'); form.querySelector('button[type=submit]').disabled=false;
 if(id){const u=check(await db.from('users').select('*,user_contact(contact_number)').eq('id',id).single());$('#barcode').value=u.barcode;$('#user_name').value=u.name;$('#user_course').value=u.course;$('#contact_number').value=u.user_contact?.contact_number??'';$('#user_status').value=u.status;$('.card-title-banner').textContent='Edit User';}
 form.onsubmit=run(async()=>{const b=form.querySelector('button[type=submit]');b.disabled=true;try{check(await db.rpc('save_user',{p_id:id,p_barcode:$('#barcode').value,p_name:$('#user_name').value,p_course:$('#user_course').value,p_contact:$('#contact_number').value,p_status:$('#user_status').value}));say('User saved successfully to Supabase.');form.reset();if(id)location.href='list.html'}finally{b.disabled=false}});
 }else if(page==='list.html'){
 const load=async()=>{const rows=check(await db.from('users').select('*,user_contact(contact_number)').order('id').limit(1000));$('tbody').replaceChildren();for(const u of rows){const tr=el('tr');fill(tr,[u.id,u.barcode,u.name,u.course,u.user_contact?.contact_number,u.status]);const td=el('td'),edit=el('a','Edit');edit.href='form.html?id='+u.id;edit.className='user-edit';const del=el('button','Delete');del.type='button';del.className='user-delete';del.onclick=async()=>{if(!window.confirm('Delete '+u.name+' ('+u.barcode+')? This cannot be undone. Previous gate logs will remain.'))return;del.disabled=true;try{check(await db.rpc('delete_user',{p_id:u.id}));tr.remove();say('User deleted successfully.');}catch(e){say('Delete failed: '+e.message);del.disabled=false;}};td.className='user-actions';td.append(edit,del);tr.append(td);$('tbody').append(tr)}say(`${rows.length} users shown (up to 1000).`)};await load();
 }else if(page==='dashboard.html'){
 const rows=check(await db.from('entry_log').select('*,gate_checkpoint(name)').order('scan_time',{ascending:false}).limit(200));for(const r of rows){const tr=el('tr');fill(tr,[new Date(r.scan_time).toLocaleString('en-PH',{timeZone:'Asia/Manila'}),r.name,r.barcode,r.gate_checkpoint?.name,r.status]);$('tbody').append(tr)}say(`${rows.length} latest records shown. Reload to refresh.`);
 }else if(page==='scan.html'){
 const gate=$('.gate-selector'), button=$('#camera'), result=$('#result'), banner=$('#scan-status');
 let busy=false, scanner=null, changing=false;
 const reader=$('#reader'), focus=$('#focus'), lens=$('#lens'), zoom=$('#zoom'), zoomWrap=$('#zoom-wrap');
 const normalize=code=>{const value=String(code).trim();if(!/^\d{9}$/.test(value))throw Error('Invalid student barcode. Expected a 9-digit student number.');return value};
 const video=$('#camera-video'), canvas=document.createElement('canvas');
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 let stream=null,timer=null,decoder=null;
 const track=()=>stream?.getVideoTracks()[0];
 const capabilities=()=>{try{return track()?.getCapabilities?.()??{}}catch{return {}}};
 const stop=()=>{clearTimeout(timer);timer=null;stream?.getTracks().forEach(t=>t.stop());stream=null;video.srcObject=null;reader.classList.remove('live');focus.disabled=true;zoomWrap.hidden=true;button.textContent='Start camera';lens.disabled=false;};
 const applyFocus=async()=>{const modes=capabilities().focusMode??[];const mode=modes.includes('continuous')?'continuous':modes.includes('single-shot')?'single-shot':null;if(!mode){result.textContent='Native autofocus: move the ID farther away, then slowly closer.';return;}try{await track().applyConstraints({advanced:[{focusMode:mode}]});result.textContent='Focus requested.'}catch{result.textContent='Focus control unavailable; use native autofocus.'}};
 focus.onclick=applyFocus;reader.onclick=()=>{if(stream)void applyFocus()};
 zoom.oninput=async()=>{try{await track()?.applyConstraints({advanced:[{zoom:Number(zoom.value)}]})}catch{result.textContent='Zoom unavailable.'}};
 const scan=async raw=>{if(busy)return;busy=true;button.disabled=true;try{const code=normalize(raw);$('#scan-input').value=code;stop();banner.textContent='CHECKING...';result.textContent='Student number: '+code;const r=check(await db.rpc('scan_barcode',{p_barcode:code,p_gate_id:Number(gate.value)}));banner.textContent=r.status.toUpperCase();result.textContent=`${r.status} — ${r.name??r.barcode} | Student No. ${r.barcode} | ${r.course??''} | ${r.gate} | ${r.remarks}`;}catch(e){banner.textContent='SCAN ERROR';result.textContent=e.message;}finally{busy=false;button.disabled=false}};
 $('#manual').onsubmit=run(async()=>{if(!changing)await scan($('#scan-input').value)});
 const tick=()=>{if(!stream||busy)return;try{if(video.readyState>=2&&video.videoWidth){const w=video.videoWidth,h=video.videoHeight,scale=Math.max(video.clientWidth/w,video.clientHeight/h),cw=Math.max(1,Math.min(w,Math.floor(video.clientWidth*.88/scale))),ch=Math.max(1,Math.min(h,Math.floor(video.clientHeight*.30/scale)));canvas.width=cw;canvas.height=ch;ctx.drawImage(video,(w-cw)/2,(h-ch)/2,cw,ch,0,0,cw,ch);const Z=window.ZXing;const bitmap=new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(canvas)));const code=decoder.decodeWithState(bitmap).getText();if(/^\d{9}$/.test(code)){void scan(code);return;}}}catch(e){if(!['NotFoundException','ChecksumException','FormatException'].includes(e.name)&&!(e instanceof window.ZXing.NotFoundException)){/* No readable barcode in this frame. */}}timer=setTimeout(tick,180);};
 button.onclick=async()=>{if(changing||busy)return;changing=true;button.disabled=true;let stage='Camera permission';try{if(stream){stop();banner.textContent='SCAN';return;}if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('Open the HTTPS site directly in Safari.');
 try{stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:lens.value}}});}catch(e){if(!['OverconstrainedError','NotFoundError','TypeError'].includes(e.name))throw e;stream=await navigator.mediaDevices.getUserMedia({audio:false,video:true});}
 stage='Video playback';video.muted=true;video.playsInline=true;video.srcObject=stream;reader.classList.add('live');await video.play();
 stage='Barcode decoder';const Z=window.ZXing;if(!Z?.MultiFormatReader||!Z.HTMLCanvasElementLuminanceSource)throw Error('ZXing library failed to load. Check internet or content blockers.');decoder=new Z.MultiFormatReader();decoder.setHints(new Map([[Z.DecodeHintType.POSSIBLE_FORMATS,[Z.BarcodeFormat.CODE_128,Z.BarcodeFormat.CODE_39,Z.BarcodeFormat.CODE_93,Z.BarcodeFormat.ITF,Z.BarcodeFormat.CODABAR]],[Z.DecodeHintType.TRY_HARDER,true]]));
 lens.disabled=true;button.textContent='Stop camera';banner.textContent='SCANNING...';result.textContent='Align the full barcode inside the rectangle.';focus.disabled=false;
 const caps=capabilities();if(caps.zoom&&caps.zoom.max>caps.zoom.min){zoom.min=caps.zoom.min;zoom.max=caps.zoom.max;zoom.step=caps.zoom.step||.1;zoom.value=track()?.getSettings?.().zoom??caps.zoom.min;zoomWrap.hidden=false;}
 if((caps.focusMode??[]).includes('continuous'))void track().applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{});timer=setTimeout(tick,200);
 }catch(e){stop();banner.textContent='CAMERA ERROR';result.textContent=stage+' — '+(e.name??'Error')+': '+(e.message??String(e));}finally{changing=false;button.disabled=false}};
 window.addEventListener('pagehide',stop);
 gate.replaceChildren();for(const g of check(await db.from('gate_checkpoint').select('*').order('id'))){const o=el('option',`${g.campus} — ${g.name} (${g.status})`);o.value=g.id;o.disabled=g.status==='Closed';gate.append(o)}
 const open=[...gate.options].find(o=>!o.disabled);if(open){gate.value=open.value;button.disabled=false;$('#manual button').disabled=false;}else{result.textContent='No open checkpoint available.';}

 }
}
main().catch(e=>say(e.message));
