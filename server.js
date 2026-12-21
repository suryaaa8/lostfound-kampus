const express=require('express'),fs=require('fs'),crypto=require('crypto');
const app=express(),DB='data.json',PORT=process.env.PORT||3000;
app.use(express.json());app.use(express.static('public'));
let db=fs.existsSync(DB)?JSON.parse(fs.readFileSync(DB)):{users:[],items:[],claims:[]};
if(!db.items.length&&!db.users.length){const sid=1;db.users.push({id:sid,name:'Petugas Kampus',email:'petugas@kampus.ac.id',pw:'-'});
 [['hilang','Dompet cokelat','Dompet & Kartu','Perpustakaan lantai 2','2026-12-10'],['ditemukan','Kunci motor Honda','Kunci','Parkiran gedung A','2026-12-12'],['hilang','Flashdisk 32GB','Elektronik','Lab Komputer 3','2026-12-14']]
 .forEach((r,k)=>db.items.push({id:100+k,type:r[0],title:r[1],category:r[2],location:r[3],date:r[4],description:'Contoh laporan.',owner:sid,ownerName:'Petugas Kampus',status:'terbuka'}))}
const save=()=>fs.writeFileSync(DB,JSON.stringify(db));
const sessions={},hash=p=>crypto.createHash('sha256').update(p).digest('hex');
const err=(res,c,m)=>res.status(c).json({error:m});
const auth=(req,res,next)=>{const u=sessions[(req.headers.authorization||'').replace('Bearer ','')];
  if(!u)return err(res,401,'Silakan masuk terlebih dahulu');req.user=u;next()};

app.get('/api/health',(q,r)=>r.json({status:'ok'}));
// Fitur 1: Registrasi
app.post('/api/register',(req,res)=>{const{name,email,password}=req.body||{};
  if(!name||!email||!password)return err(res,400,'Nama, email, dan kata sandi wajib diisi');
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return err(res,400,'Format email tidak valid');
  if(password.length<6)return err(res,400,'Kata sandi minimal 6 karakter');
  if(db.users.some(u=>u.email===email.toLowerCase()))return err(res,409,'Email sudah terdaftar');
  db.users.push({id:Date.now(),name,email:email.toLowerCase(),pw:hash(password)});save();res.status(201).json({ok:true})});
// Fitur 2: Login
app.post('/api/login',(req,res)=>{const{email,password}=req.body||{};
  const u=db.users.find(x=>x.email===(email||'').toLowerCase()&&x.pw===hash(password||''));
  if(!u)return err(res,401,'Email atau kata sandi salah');
  const t=crypto.randomBytes(16).toString('hex');sessions[t]=u;res.json({token:t,name:u.name})});
// Fitur 3: Lapor barang
app.post('/api/items',auth,(req,res)=>{const b=req.body||{};
  if(!['hilang','ditemukan'].includes(b.type))return err(res,400,'Jenis laporan harus hilang atau ditemukan');
  if(!b.title||b.title.length>100)return err(res,400,'Nama barang wajib diisi (maksimal 100 karakter)');
  if(!b.category||!b.location||!b.date)return err(res,400,'Kategori, lokasi, dan tanggal wajib diisi');
  if(new Date(b.date)>new Date())return err(res,400,'Tanggal tidak boleh di masa depan');
  const it={id:Date.now(),type:b.type,title:b.title,category:b.category,location:b.location,date:b.date,
    description:b.description||'',owner:req.user.id,ownerName:req.user.name,status:'terbuka'};
  db.items.unshift(it);save();res.status(201).json(it)});
// Fitur 4: Cari & filter
app.get('/api/items',(req,res)=>{const{q='',type='',category=''}=req.query,s=q.toLowerCase();
  res.json(db.items.filter(i=>(!type||i.type===type)&&(!category||i.category===category)&&
    (!s||(i.title+' '+i.description+' '+i.location).toLowerCase().includes(s))))});
app.get('/api/items/:id',(req,res)=>{const it=db.items.find(i=>i.id==req.params.id);
  if(!it)return err(res,404,'Laporan tidak ditemukan');
  const tok=(req.headers.authorization||'').replace('Bearer ','');
  const claims=sessions[tok]&&sessions[tok].id===it.owner?db.claims.filter(c=>c.itemId===it.id):undefined;
  res.json({...it,claims})});
// Fitur 5: Klaim barang
app.post('/api/items/:id/claim',auth,(req,res)=>{const it=db.items.find(i=>i.id==req.params.id);
  if(!it)return err(res,404,'Laporan tidak ditemukan');
  if(it.owner===req.user.id)return err(res,403,'Anda tidak dapat mengklaim laporan sendiri');
  if(it.status==='selesai')return err(res,400,'Laporan ini sudah selesai');
  const m=(req.body&&req.body.message)||'';
  if(m.length<10)return err(res,400,'Pesan klaim minimal 10 karakter');
  db.claims.push({itemId:it.id,from:req.user.name,message:m});save();res.status(201).json({ok:true})});
// Fitur 6: Tandai selesai
app.patch('/api/items/:id/resolve',auth,(req,res)=>{const it=db.items.find(i=>i.id==req.params.id);
  if(!it)return err(res,404,'Laporan tidak ditemukan');
  if(it.owner!==req.user.id)return err(res,403,'Hanya pembuat laporan yang dapat menandai selesai');
  it.status='selesai';save();res.json(it)});
// Fitur 8: Ubah laporan
const check=b=>{if(!['hilang','ditemukan'].includes(b.type))return 'Jenis laporan harus hilang atau ditemukan';
  if(!b.title||b.title.length>100)return 'Nama barang wajib diisi (maksimal 100 karakter)';
  if(!b.category||!b.location||!b.date)return 'Kategori, lokasi, dan tanggal wajib diisi';
  if(new Date(b.date)>new Date())return 'Tanggal tidak boleh di masa depan'};
app.put('/api/items/:id',auth,(req,res)=>{const it=db.items.find(i=>i.id==req.params.id);
  if(!it)return err(res,404,'Laporan tidak ditemukan');
  if(it.owner!==req.user.id)return err(res,403,'Hanya pembuat laporan yang dapat mengubah laporan');
  if(it.status==='selesai')return err(res,400,'Laporan yang sudah selesai tidak dapat diubah');
  const b=req.body||{},m=check(b);if(m)return err(res,400,m);
  Object.assign(it,{type:b.type,title:b.title,category:b.category,location:b.location,date:b.date,description:b.description||''});save();res.json(it)});
// Fitur 9: Laporan saya
app.get('/api/my/items',auth,(req,res)=>res.json(db.items.filter(i=>i.owner===req.user.id).map(i=>({...i,claimCount:db.claims.filter(c=>c.itemId===i.id).length}))));
// Fitur 10: Profil dan ganti kata sandi
app.put('/api/profile',auth,(req,res)=>{const n=((req.body||{}).name||'').trim();
  if(!n||n.length>50)return err(res,400,'Nama wajib diisi (maksimal 50 karakter)');
  req.user.name=n;db.items.forEach(i=>{if(i.owner===req.user.id)i.ownerName=n});save();res.json({ok:true,name:n})});
app.put('/api/password',auth,(req,res)=>{const{oldPassword='',newPassword=''}=req.body||{};
  if(hash(oldPassword)!==req.user.pw)return err(res,400,'Kata sandi lama salah');
  if(newPassword.length<6)return err(res,400,'Kata sandi baru minimal 6 karakter');
  req.user.pw=hash(newPassword);save();res.json({ok:true})});
app.post('/api/logout',auth,(req,res)=>{delete sessions[(req.headers.authorization||'').replace('Bearer ','')];res.json({ok:true})});
// Fitur 7: Hapus laporan
app.delete('/api/items/:id',auth,(req,res)=>{const i=db.items.findIndex(x=>x.id==req.params.id);
  if(i<0)return err(res,404,'Laporan tidak ditemukan');
  if(db.items[i].owner!==req.user.id)return err(res,403,'Hanya pembuat laporan yang dapat menghapus laporan');
  db.items.splice(i,1);save();res.json({ok:true})});
if(process.env.ALLOW_RESET==='1')app.post('/api/reset',(q,r)=>{db={users:[],items:[],claims:[]};save();r.json({ok:true})});
app.listen(PORT,()=>console.log('Lost & Found berjalan di http://localhost:'+PORT));
