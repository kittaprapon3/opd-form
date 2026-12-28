/* © 2026 kittaprapon3 · สงวนลิขสิทธิ์
   คิวออฟไลน์: เก็บคำขอ/V/S ที่ส่งไม่ได้ไว้ในเครื่อง (IndexedDB) แล้วส่งเองเมื่อเน็ตกลับมา
   ใช้ร่วมกันระหว่างหน้าคนไข้ (index.html) และหน้าวัด V/S (vsm.html) */
const OFF=(()=>{
  const DBN='opd-offline', VER=1; let _db=null;
  function db(){ if(_db) return _db; _db=new Promise((ok,no)=>{ const r=indexedDB.open(DBN,VER);
    r.onupgradeneeded=()=>{ const d=r.result; ['kv'].forEach(n=>d.objectStoreNames.contains(n)||d.createObjectStore(n));
      ['reqs','vitals'].forEach(n=>d.objectStoreNames.contains(n)||d.createObjectStore(n,{keyPath:'cid'})); };
    r.onsuccess=()=>ok(r.result); r.onerror=()=>no(r.error); }); return _db; }
  const wrap=req=>new Promise((ok,no)=>{ req.onsuccess=()=>ok(req.result); req.onerror=()=>no(req.error); });
  async function st(name,mode){ return (await db()).transaction(name,mode).objectStore(name); }
  const get=async(s,k)=>wrap((await st(s,'readonly')).get(k));
  const all=async s=>wrap((await st(s,'readonly')).getAll());
  const put=async(s,v,k)=>{ const r=await wrap(k===undefined?(await st(s,'readwrite')).put(v):(await st(s,'readwrite')).put(v,k)); changed(); return r; };
  const del=async(s,k)=>{ const r=await wrap((await st(s,'readwrite')).delete(k)); changed(); return r; };
  const uid=()=>(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2));
  const isNet=e=>!navigator.onLine||/fetch|network|load failed|timeout|offline|ECONN|abort/i.test(String((e&&(e.message||e.details))||e||''));

  /* แจ้งทุกแท็บ/หน้าเมื่อคิวเปลี่ยน */
  const bc=('BroadcastChannel' in window)?new BroadcastChannel('opd-offline'):null;
  function changed(){ window.dispatchEvent(new Event('off-change')); try{ bc&&bc.postMessage(1); }catch(e){} }
  if(bc) bc.onmessage=()=>window.dispatchEvent(new Event('off-change'));

  /* ---------- คำขอ ---------- */
  async function queueRequest(payload){
    const cid=payload.client_id||(payload.client_id=uid());
    payload.queued_at=payload.queued_at||new Date().toISOString();
    await put('reqs',{cid,payload,created:new Date().toISOString(),status:'pending',ref:null,
      name:payload.fullname||[payload.fname,payload.lname].filter(Boolean).join(' ')});
    return cid;
  }
  let busy=false;
  async function flushRequests(sb){
    const out={sent:[],failed:[]};
    for(const r of (await all('reqs')).filter(x=>x.status==='pending')){
      let res; try{ res=await sb.rpc('submit_request',{payload:r.payload}); }catch(e){ res={error:e}; }
      if(res.error){
        if(isNet(res.error)||/จำนวนมาก/.test(res.error.message||'')) break;     // ยังส่งไม่ได้ ลองใหม่รอบหน้า
        r.status='error'; r.error=res.error.message; await put('reqs',r); out.failed.push(r); continue;
      }
      // ส่งแล้ว: เก็บแค่เลขที่คำขอ/ชื่อ ลบข้อมูลคนไข้และลายเซ็นออกจากเครื่อง
      const p=r.payload; r.status='sent'; r.ref=res.data; r.sentAt=new Date().toISOString();
      r.payload={client_id:p.client_id,fname:p.fname,lname:p.lname,fullname:p.fullname,sex:p.sex,dob:p.dob,allergy:p.allergy,drug:p.drug};
      await put('reqs',r); out.sent.push(r);
    }
    return out;
  }
  /* ---------- V/S ---------- */
  async function queueVitals(rec){ rec.cid=rec.cid||uid(); rec.created=rec.created||new Date().toISOString(); rec.status='pending'; await put('vitals',rec); return rec.cid; }
  async function flushVitals(sb,key){
    const out={sent:[],failed:[],needLogin:false};
    const reqs=await all('reqs');
    for(const v of (await all('vitals')).filter(x=>x.status==='pending')){
      let rid=v.request_id;
      if(!rid&&v.req_cid){
        const q=reqs.find(x=>x.cid===v.req_cid); if(!q||q.status!=='sent') continue;   // รอคำขอส่งก่อน
        const {data,error}=key? await sb.rpc('vs_ref_id',{p_key:key,p_ref:q.ref}).then(r=>({data:r.data?{id:r.data}:null,error:r.error})) : await sb.from('requests').select('id').eq('ref',q.ref).maybeSingle();
        if(error){ if(/JWT|auth|permission/i.test(error.message)){ out.needLogin=true; break; } if(isNet(error)) break; continue; }
        if(!data) continue; rid=data.id;
      }
      if(!rid) continue;
      let res; try{ if(key){ const {measured_by,...d}=v.data; res=await sb.rpc('vs_insert',{p_key:key,p_request_id:rid,p_data:d,p_by:measured_by||'',p_client_id:v.cid}); } else res=await sb.from('vitals').insert({...v.data,request_id:rid,client_id:v.cid}); }catch(e){ res={error:e}; }
      if(res.error&&res.error.code!=='23505'){
        if(/JWT|auth|permission|row-level|QR หมดอายุ/i.test(res.error.message||'')||res.error.code==='28000'){ out.needLogin=true; break; }
        if(isNet(res.error)) break;
        v.status='error'; v.error=res.error.message; await put('vitals',v); out.failed.push(v); continue;
      }
      await del('vitals',v.cid); out.sent.push(v);
    }
    return out;
  }
  async function cleanup(){ const lim=Date.now()-3*864e5;
    for(const r of await all('reqs')) if(r.status==='sent'&&Date.parse(r.sentAt)<lim) await del('reqs',r.cid); }
  async function counts(){ const R=await all('reqs'), V=await all('vitals');
    return {reqs:R.filter(x=>x.status==='pending').length, vitals:V.filter(x=>x.status==='pending').length, errors:R.filter(x=>x.status==='error').length+V.filter(x=>x.status==='error').length}; }

  /* ส่งอัตโนมัติ: ตอนเน็ตกลับมา + ทุก 20 วินาที */
  function autoSync(getSb,{vitals=false,onResult,vsKey}={}){
    const run=async()=>{ if(busy||!navigator.onLine) return; const sb=getSb(); if(!sb) return; busy=true;
      try{ const a=await flushRequests(sb), b=vitals?await flushVitals(sb,vsKey?vsKey():null):{sent:[],failed:[]}; await cleanup();
        if(onResult&&(a.sent.length||a.failed.length||b.sent.length||b.failed.length||b.needLogin)) onResult(a,b); }
      catch(e){} finally{ busy=false; changed(); } };
    window.addEventListener('online',()=>{ changed(); setTimeout(run,800); });
    window.addEventListener('offline',changed);
    setInterval(run,20000); setTimeout(run,1500);
    return run;
  }

  /* แถบสถานะ: ออฟไลน์ / รอส่ง N รายการ */
  function banner(el,{syncNow}={}){
    const draw=async()=>{ const c=await counts(), off=!navigator.onLine, n=c.reqs+c.vitals;
      if(!off&&!n&&!c.errors){ el.style.display='none'; return; }
      el.style.display='flex';
      el.style.background=off?'#fff4e5':c.errors?'#fdecea':'#eef4ff'; el.style.color=off?'#8a4b00':c.errors?'#9b1c13':'#24408e';
      el.innerHTML=`<span style="flex:1">${off?'⚠ ไม่มีอินเทอร์เน็ต · ':''}${n?`รอส่ง ${c.reqs?'คำขอ '+c.reqs:''}${c.reqs&&c.vitals?' · ':''}${c.vitals?'V/S '+c.vitals:''} รายการ · ระบบจะส่งเองเมื่อเน็ตกลับมา`:off?'กรอกต่อได้ตามปกติ ข้อมูลจะเก็บไว้ในเครื่องก่อน':''}${c.errors?` · ส่งไม่ผ่าน ${c.errors} รายการ (ติดต่อผู้ดูแล)`:''}</span>`+
        (n&&!off&&syncNow?'<button type="button" style="border:0;border-radius:8px;padding:6px 12px;font:inherit;font-weight:700;background:#24408e;color:#fff;cursor:pointer">ส่งตอนนี้</button>':'');
      const b=el.querySelector('button'); if(b) b.onclick=()=>{ b.disabled=true; b.textContent='กำลังส่ง...'; syncNow(); };
    };
    window.addEventListener('off-change',draw); draw(); return draw;
  }
  return {get,all,put,del,uid,isNet,queueRequest,flushRequests,queueVitals,flushVitals,counts,autoSync,banner,changed};
})();
