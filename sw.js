/* © 2026 kittaprapon3 · สงวนลิขสิทธิ์
   Service worker: เก็บไฟล์ของโปรแกรมไว้ในเครื่อง เปิดได้แม้ไม่มีอินเทอร์เน็ต
   - หน้าเว็บ (HTML): ใช้ของใหม่จากเน็ตก่อน ถ้าไม่มีเน็ตใช้ของที่เก็บไว้
   - ไฟล์ประกอบ/ไลบรารี: ใช้ของในเครื่องก่อน แล้วอัปเดตเบื้องหลัง
   - ข้อมูล Supabase: ไม่เก็บ (ผ่านเน็ตเสมอ) */
const VERSION='202612281553';
const CACHE='opd-'+VERSION;
const SHELL=['./','index.html','desk.html','vsm.html','vs.html','staff.html','sign.html','templates.html','qr.html',
  'config.js','form-sheet.js','form-sheet.css','offline.js','actor.js','form-bg.png','thai-address.json',
  'manifest-patient.json','manifest-vs.json','manifest-desk.json','icons/patient-192.png','icons/vs-192.png','icons/desk-192.png'];
const LIBURLS=["https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2", "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js", "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js", "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js", "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js"];
self.addEventListener('install',e=>{
  e.waitUntil((async()=>{
    const c=await caches.open(CACHE);
    await Promise.all([
      ...SHELL.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})),
      ...LIBURLS.map(u=>fetch(new Request(u,{mode:'no-cors'})).then(r=>c.put(u,r)).catch(()=>{}))]);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('opd-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
const isData=u=>/supabase\.co$/.test(u.hostname)||u.pathname.includes('/rest/v1/')||u.pathname.includes('/auth/v1/');
const LIBS=/cdn\.jsdelivr\.net|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/;
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET') return;
  const u=new URL(req.url);
  if(isData(u)) return;                                   // ข้อมูล: ผ่านเน็ตเสมอ
  const same=u.origin===location.origin;
  if(same&&(req.mode==='navigate'||u.pathname.endsWith('.html')||u.pathname.endsWith('/'))){
    e.respondWith((async()=>{
      try{ const ctl=new AbortController(), t=setTimeout(()=>ctl.abort(),5000);
        const r=await fetch(req,{signal:ctl.signal}); clearTimeout(t);
        if(r.ok){ const c=await caches.open(CACHE); c.put(new Request(u.origin+u.pathname),r.clone()); }
        return r;
      }catch(err){
        const c=await caches.open(CACHE);
        return (await c.match(u.origin+u.pathname))||(await c.match(req,{ignoreSearch:true}))||(await c.match('index.html'))||Response.error();
      }
    })());
    return;
  }
  if(same||LIBS.test(u.hostname)){
    e.respondWith((async()=>{
      const c=await caches.open(CACHE);
      const exact=await c.match(req);                       // ไฟล์มีเลขเวอร์ชัน (?v=) ตรงกันพอดี ใช้ได้เลย
      if(exact) return exact;
      try{ const r=await fetch(req); if(r&&(r.ok||r.type==='opaque')) c.put(req,r.clone()); return r; }
      catch(err){ return (await c.match(req,{ignoreSearch:true}))||Response.error(); }
    })());
  }
});
