/* © kittaprapon3 — All rights reserved.
   ผู้ปฏิบัติงานขณะนี้: หลังล็อกอินทุกครั้ง บังคับกรอก ยศ ชื่อ สกุล (หน่วย/SNC ล็อก)
   เก็บใน sessionStorage (หน้าที่ฝังอยู่ในแท็บเดียวกันใช้ร่วมกัน · ปิดแอปแล้วต้องกรอกใหม่) */
(function(){
  const UNIT='รพ.ฐท.พง.ทรภ.๓', SNC='14', KEY='opdActor', LAST='opdActorLast';
  const RANKS=[
    ['กองทัพเรือ',['พล.ร.อ.','พล.ร.ท.','พล.ร.ต.','น.อ.','น.ท.','น.ต.','ร.อ.','ร.ท.','ร.ต.','พ.จ.อ.','พ.จ.ท.','พ.จ.ต.','จ.อ.','จ.ท.','จ.ต.','พลทหาร']],
    ['กองทัพเรือ (หญิง)',['น.อ.หญิง','น.ท.หญิง','น.ต.หญิง','ร.อ.หญิง','ร.ท.หญิง','ร.ต.หญิง','พ.จ.อ.หญิง','พ.จ.ท.หญิง','พ.จ.ต.หญิง','จ.อ.หญิง','จ.ท.หญิง','จ.ต.หญิง']],
    ['พลเรือน',['นาย','นาง','นางสาว']]];
  const css=`#actDlg{position:fixed;inset:0;z-index:9999;background:rgba(11,46,89,.55);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Sarabun,system-ui,sans-serif}
  #actDlg form{background:#fff;border-radius:14px;max-width:420px;width:100%;padding:20px;box-shadow:0 10px 40px rgba(0,0,0,.3);color:#14213d}
  #actDlg h3{margin:0 0 2px;font-size:19px;color:#0b2e59}#actDlg p{margin:0 0 14px;font-size:13.5px;color:#5b6b82}
  #actDlg label{display:block;font-size:13.5px;color:#41506a;margin:10px 0 4px}
  #actDlg input,#actDlg select{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #c9d3e0;border-radius:9px;font:16px Sarabun,sans-serif;background:#fff}
  #actDlg .g2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px}
  #actDlg .lk{padding:10px 12px;border-radius:9px;background:#eef2f7;font-size:15px;color:#41506a}
  #actDlg button{margin-top:16px;width:100%;padding:12px;border:0;border-radius:10px;background:#0b2e59;color:#fff;font:600 16px Sarabun,sans-serif;cursor:pointer}
  #actDlg .err{color:#c0392b;font-size:13.5px;min-height:18px;margin-top:8px}
  .actChip{display:inline-flex;align-items:center;gap:8px;font-size:13px}.actChip button{border:1px solid currentColor;background:transparent;color:inherit;border-radius:8px;padding:3px 8px;font:inherit;cursor:pointer;opacity:.9}`;
  let st=null; const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const join=(r,f,l)=>(r?(r.endsWith('.')?r:r+' '):'')+f+' '+l;
  function get(){ try{ return JSON.parse(sessionStorage.getItem(KEY)||'null'); }catch(e){ return null; } }
  const chips=new Set();
  function paint(){ const a=get(); chips.forEach(el=>{ el.innerHTML=a?`<span>👤 ${esc(a.name)}${a.locked?' 🔒':''}</span>${a.locked?'':'<button type="button">เปลี่ยนผู้ใช้</button>'}`:''; const b=el.querySelector('button'); if(b) b.onclick=()=>Actor.change(); }); }
  function prompt(email,force){
    return new Promise(res=>{
      if(!st){ st=document.createElement('style'); st.textContent=css; document.head.appendChild(st); }
      let last={}; try{ last=JSON.parse(localStorage.getItem(LAST+':'+(email||''))||'{}'); }catch(e){}
      const d=document.createElement('div'); d.id='actDlg'; d.setAttribute('role','dialog'); d.setAttribute('aria-modal','true');
      d.innerHTML=`<form novalidate><h3>ผู้ปฏิบัติงานขณะนี้</h3><p>กรอกทุกครั้งที่เข้าใช้งาน · ชื่อนี้จะถูกบันทึกในประวัติแก้ไข การพิมพ์ และผู้วัด V/S${email?`<br>บัญชี: ${esc(email.replace('@opd.local',''))}`:''}</p>
        <label for="actRank">ยศ / คำนำหน้า *</label><select id="actRank" required><option value="">-- เลือก --</option>${RANKS.map(([g,l])=>`<optgroup label="${g}">${l.map(r=>`<option${r===last.rank?' selected':''}>${r}</option>`).join('')}</optgroup>`).join('')}</select>
        <div class="g2"><div><label for="actF">ชื่อ *</label><input id="actF" required autocomplete="given-name" value="${esc(last.fname||'')}"></div><div><label for="actL">นามสกุล *</label><input id="actL" required autocomplete="family-name" value="${esc(last.lname||'')}"></div></div>
        <div class="g2" style="grid-template-columns:minmax(0,1fr) 90px"><div><label>หน่วย</label><div class="lk">🔒 ${UNIT}</div></div><div><label>SNC</label><div class="lk">🔒 ${SNC}</div></div></div>
        <div class="err" id="actErr" aria-live="polite"></div><button type="submit">เริ่มทำงาน</button></form>`;
      document.body.appendChild(d);
      const f=d.querySelector('form'), R=d.querySelector('#actRank'), F=d.querySelector('#actF'), L=d.querySelector('#actL'), E=d.querySelector('#actErr');
      (last.rank?F:R).focus();
      f.onsubmit=e=>{ e.preventDefault();
        const rank=R.value, fname=F.value.trim().replace(/\s+/g,''), lname=L.value.trim().replace(/\s+/g,' ');
        if(!rank) return E.textContent='กรุณาเลือกยศ / คำนำหน้า';
        if(!/^[ก-๙]{2,}$/.test(fname)) return E.textContent='กรุณากรอกชื่อเป็นภาษาไทย';
        if(!/^[ก-๙ ]{2,}$/.test(lname)) return E.textContent='กรุณากรอกนามสกุลเป็นภาษาไทย';
        const a={rank,fname,lname,name:join(rank,fname,lname),unit:UNIT,snc:SNC,email:email||'',at:Date.now()};
        try{ sessionStorage.setItem(KEY,JSON.stringify(a)); localStorage.setItem(LAST+':'+(email||''),JSON.stringify({rank,fname,lname})); }catch(e){}
        d.remove(); paint(); res(a); };
    });
  }
  const Actor=window.Actor={
    UNIT, SNC, get,
    get name(){ const a=get(); return a?a.name:''; },
    /* เรียกหลังล็อกอินสำเร็จ: ถ้ายังไม่ได้กรอกในแท็บนี้ (หรือคนละบัญชี) จะบังคับกรอก */
    async require(email,sb,hint){
      // บัญชีส่วนตัวที่ล็อกชื่อ: ใช้ชื่อจากระบบเลย ไม่ต้องกรอก
      let prof=hint||null; if(sb) try{ const {data}=await sb.rpc('my_profile'); if(data&&data[0]) prof=data[0]; }catch(e){}
      if(!prof){ try{ prof=JSON.parse(localStorage.getItem('opdLocked:'+(email||''))||'null'); }catch(e){} }
      if(prof&&prof.name_locked&&prof.name){
        const a={name:prof.name,fname:(prof.name.split(/\s+/).slice(-2)[0]||'').replace(/^.*\./,''),lname:prof.name.split(/\s+/).slice(-1)[0]||'',unit:UNIT,snc:SNC,email:email||'',locked:true,at:Date.now()};
        try{ sessionStorage.setItem(KEY,JSON.stringify(a)); localStorage.setItem('opdLocked:'+(email||''),JSON.stringify({name:prof.name,name_locked:true})); }catch(e){}
        Actor._sb=sb; Actor._email=email; paint(); return a; }
      try{ localStorage.removeItem('opdLocked:'+(email||'')); }catch(e){}
      let a=get(); if(!a||a.locked||(email&&a.email&&a.email!==email)){ a=await prompt(email); }
      if(sb) try{ await sb.rpc('set_my_profile',{p_name:a.name,p_unit:UNIT,p_snc:SNC}); }catch(e){}
      Actor._sb=sb; Actor._email=email; paint(); return a; },
    get locked(){ const a=get(); return !!(a&&a.locked); },
    async change(){ const cur=get(); if(cur&&cur.locked){ alert('บัญชีนี้เป็นบัญชีส่วนตัว ล็อกชื่อไว้: '+cur.name+'\nถ้าจะให้คนอื่นใช้ ให้ออกจากระบบแล้วเข้าด้วยบัญชีของคนนั้น หรือบัญชีกลาง'); return cur; } try{ sessionStorage.removeItem(KEY); }catch(e){} paint(); const a=await prompt(Actor._email);
      if(Actor._sb) try{ await Actor._sb.rpc('set_my_profile',{p_name:a.name,p_unit:UNIT,p_snc:SNC}); }catch(e){}
      (Actor.onchange||(()=>{}))(a); try{ new BroadcastChannel('opdActor').postMessage(a); }catch(e){} return a; },
    clear(){ try{ sessionStorage.removeItem(KEY); }catch(e){} paint(); },
    chip(el){ if(el){ el.classList.add('actChip'); chips.add(el); paint(); } }
  };
  try{ new BroadcastChannel('opdActor').onmessage=()=>{ paint(); (Actor.onchange||(()=>{}))(get()); }; }catch(e){}
})();
