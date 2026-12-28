"use strict";
/* OBORO — leitura e autopublicação de quadrinhos. */

const CFG = window.OBORO_CONFIG || {};
const IMG = {avatar:"assets/avatar.jpg"};
const BUCKET = "oboro";
// Originais exclusivas do Oboro: os arquivos ficam no próprio site (não no Storage), então "paths" já são endereços finais.
const ORIGINALS = [{
  id:"magic", original:true, authorName:"the.gabri3ll", title:"MAGIC", genre:"Fantasia", age:"16+", mode:"v",
  synopsis:"Em um mundo onde a magia define o valor de alguém, Eiichiro Yuto é um jovem preso ao nível Subta 0.1. Na escola de magia, ele sofre bullying por sua fraqueza e luta para provar que pode superar seus limites.",
  cover:"assets/magic/capa.jpg", updatedAt:Date.UTC(2026, 9, 28),
  chapters:[{id:"magic-1", title:"Magia é ruim?", pages:2, paths:["assets/magic/1.png","assets/magic/2.png"], at:Date.UTC(2026, 9, 28)}]
}];
const GENRES = ["Ação","Aventura","Comédia","Drama","Fantasia","Ficção científica","Romance","Slice of life","Terror"];
const AGES = ["Livre","12+","14+","16+","18+"];
const MODES = {v:"Vertical (webtoon)", ltr:"Esquerda para direita", rtl:"Direita para esquerda (mangá)"};
const DAYS = ["dom","seg","ter","qua","qui","sex","sáb"];
const LIM = {
  pages:60, rawBytes:30*1024*1024, pageW:1080, coverW:480, coverH:720,
  pageBytes:1500000, coverBytes:400000, maxPixels:16000000, maxSourcePixels:200000000,
  title:60, synopsis:600, name:40, pass:8, bio:300, comment:400
};
const PLUS_PRICE = 300, PLUS_DAYS = 30, DAILY = 10, DAILY_PLUS = 20;   // espelham as funções SQL (buy_plus / claim_daily)

const $ = (s, r=document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const ls = {
  get(k, d){ try{ const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch(e){ return false; } }
};
const fmt = n => Number(n || 0).toLocaleString("pt-BR");
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)));

const I = {
  back:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 3.5 7 12l8.5 8.5 2-2L11 12l6.5-6.5z"/></svg>',
  plus:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 3h3v7.5H21v3h-7.5V21h-3v-7.5H3v-3h7.5z"/></svg>',
  book:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7a3 3 0 0 1 1 .2A3 3 0 0 1 13 4h7v15h-7a2 2 0 0 0-2 1.5A2 2 0 0 0 9 19H4z"/></svg>',
  mark:'<svg viewBox="0 0 36 52" aria-hidden="true"><path d="M2 2h32v48L18 36 2 50z"/></svg>',
  searchIc:'<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="26" cy="26" r="16" fill="none" stroke="currentColor" stroke-width="7"/><path d="M38 38 56 56" stroke="#FC9900" stroke-width="9" stroke-linecap="round"/></svg>',
  left:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  right:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  chart:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 20.5V11h4.5v9.5zm6.25 0V3.5h4.5v17zm6.25 0V8h4.5v12.5z"/></svg>',
  heart:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.2 3.9 13.4A5.3 5.3 0 0 1 11.4 6l.6.6.6-.6a5.3 5.3 0 0 1 7.5 7.4z"/></svg>',
  coin:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#FFE066" stroke="#111" stroke-width="2"/><circle cx="12" cy="12" r="5" fill="none" stroke="#111" stroke-width="2.4"/></svg>',
  star:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4 6.1 20.5l1.2-6.5L2.5 9.4l6.6-.9z"/></svg>'
};

/* ---------- estado ---------- */
const S = {
  view:"home", prev:[], works:[], reads:[], user:null,
  favs:new Set(ls.get("oboro:favs", [])),
  me:{id:null, name:"", bio:""},
  q:"", genre:"", detailId:null, authorId:null, authorName:null, pub:null, reader:null,
  confirmDel:false, busy:false, loaded:false, loadErr:false, lastFocus:null,
  authMode:"login", authEmail:"", authMsg:"", recovery:false, theme:"light",
  editProfile:false, dashOpen:null,
  wallet:null, walletErr:false, tx:[], bios:{}, likeRows:[], comments:{}
};

/* ---------- cliente Supabase (somente chave pública) ---------- */
const sb = (window.supabase && window.supabase.createClient && CFG.SUPABASE_URL && CFG.SUPABASE_KEY)
  ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY, {auth:{persistSession:true, autoRefreshToken:true, detectSessionInUrl:true}})
  : null;
const pubUrl = p => sb ? sb.storage.from(BUCKET).getPublicUrl(p).data.publicUrl : "";
const siteUrl = () => CFG.SITE_URL || (location.origin + location.pathname);

/* ---------- dados ---------- */
const allWorks = () => ORIGINALS.concat(S.works);
const findWork = id => allWorks().find(w => w.id === id);
// Originais do Oboro são arquivos estáticos (sem conta dona): ligam-se ao perfil pelo nome do autor.
const myOriginals = () => S.user && S.me.name ? ORIGINALS.filter(w => norm(w.authorName) === norm(S.me.name)) : [];
const myWorks = () => S.works.filter(w => S.user && w.authorId === S.me.id);
const readersOf = id => new Set(S.reads.filter(r => r.w === id && r.u !== S.me.id).map(r => r.u)).size;

function mapWork(r){
  const chs = (r.chapters || []).slice().sort((a,b) => a.idx - b.idx)
    .map(c => ({id:c.id, title:c.title, pages:c.pages.length, paths:c.pages, at:Date.parse(c.created_at)}));
  return {id:r.id, authorId:r.author_id, authorName:r.author_name, title:r.title, genre:r.genre, age:r.age, mode:r.mode,
    synopsis:r.synopsis, coverPath:r.cover_path, cover:pubUrl(r.cover_path), chapters:chs, updatedAt:Date.parse(r.updated_at)};
}
async function loadAll(){
  if (!sb) return;
  try{
    const w = await sb.from("works")
      .select("id,author_id,author_name,title,genre,age,mode,synopsis,cover_path,updated_at,chapters(id,idx,title,pages,created_at)")
      .order("updated_at", {ascending:false}).limit(300);
    if (w.error) throw w.error;
    S.works = w.data.map(mapWork);
    if (S.user){
      const r = await sb.from("reads").select("work_id,user_id,created_at").limit(5000);
      S.reads = r.error ? [] : r.data.map(x => ({w:x.work_id, u:x.user_id, at:Date.parse(x.created_at)}));
    } else S.reads = [];
    S.loaded = true; S.loadErr = false;
    await loadFavs();
    await loadExtras();
    refresh();
  }catch(e){
    S.loadErr = !S.loaded;
    toast("Sem conexão com o servidor. Tente de novo.");
    if (S.loadErr) refresh();
  }
}
/* ---------- OBORO+ / OboroCoin / curtidas / bios ----------
 * Tudo que vale dinheiro (saldo, assinatura) é decidido no servidor, por funções SQL
 * (wallet_get, claim_daily, buy_plus). O navegador só exibe o resultado. */
const isPlus = () => !!(S.wallet && S.wallet.until > Date.now());
const likesOf = id => S.likeRows.filter(l => l.work_id === id).length;
const iLiked = id => !!S.user && S.likeRows.some(l => l.work_id === id && l.user_id === S.me.id);
const todaySP = () => new Date().toLocaleDateString("en-CA", {timeZone:"America/Sao_Paulo"});
async function loadWallet(){
  S.wallet = null;
  if (!sb || !S.user){ S.walletErr = false; return; }
  try{
    const r = await sb.rpc("wallet_get");
    if (r.error) throw r.error;
    const row = Array.isArray(r.data) ? r.data[0] : r.data;
    if (!row) throw new Error("vazio");
    S.wallet = {coins:Number(row.coins) || 0, until:row.plus_until ? Date.parse(row.plus_until) : 0, last:row.last_checkin || ""};
    S.walletErr = false;
  }catch(e){ S.walletErr = true; }
}
async function loadExtras(){
  try{
    const l = await sb.from("likes").select("work_id,user_id").limit(5000);
    S.likeRows = l.error ? [] : l.data;
    const p = await sb.from("profiles").select("id,bio").limit(1000);
    S.bios = {}; if (!p.error) p.data.forEach(x => { S.bios[x.id] = x.bio || ""; });
  }catch(e){}
  await loadWallet();
}
async function loadTx(){
  if (!sb || !S.user) return;
  try{
    const r = await sb.from("coin_tx").select("delta,reason,created_at").order("created_at", {ascending:false}).limit(10);
    S.tx = r.error ? [] : r.data;
    if (S.view === "plus") render();
  }catch(e){}
}
async function loadComments(wid){
  if (!sb) return;
  try{
    const r = await sb.from("comments").select("id,user_id,author_name,body,created_at").eq("work_id", wid).order("created_at", {ascending:false}).limit(50);
    S.comments[wid] = r.error ? [] : r.data;
    if (S.view === "detail" && S.detailId === wid) refresh();
  }catch(e){}
}
async function claimDaily(){
  if (S.busy) return; S.busy = true;
  try{
    const r = await sb.rpc("claim_daily");
    if (r.error) throw r.error;
    await loadWallet(); await loadTx();
    toast(`+${isPlus() ? DAILY_PLUS : DAILY} OboroCoin!`);
  }catch(e){
    toast(/already_claimed/.test(String(e && e.message)) ? "Você já resgatou o bônus de hoje. Volte amanhã!" : "Não foi possível resgatar agora.");
    await loadWallet();
  }
  S.busy = false; if (S.view === "plus") render();
}
async function buyPlus(){
  if (S.busy) return;
  if (!S.wallet || S.wallet.coins < PLUS_PRICE) return toast(`Faltam OboroCoin: a assinatura custa ${PLUS_PRICE}.`);
  S.busy = true;
  try{
    const r = await sb.rpc("buy_plus");
    if (r.error) throw r.error;
    await loadWallet(); await loadTx();
    toast("OBORO+ ativado! Obrigado por apoiar.");
  }catch(e){
    toast(/insufficient_coins/.test(String(e && e.message)) ? "OboroCoin insuficiente." : "Não foi possível assinar agora.");
    await loadWallet();
  }
  S.busy = false; if (S.view === "plus") render();
}
function needPlus(what){
  if (!S.user){ S.authMode = "login"; S.authMsg = "Entre para continuar."; go("profile"); toast("Entre ou crie uma conta."); return false; }
  if (!isPlus()){ toast(`${what} é exclusivo de quem tem OBORO+.`); go("plus", {push:true}); loadTx(); return false; }
  return true;
}
async function toggleLike(id){
  if (!needPlus("Curtir")) return;
  const had = iLiked(id);
  S.likeRows = had ? S.likeRows.filter(l => !(l.work_id === id && l.user_id === S.me.id)) : S.likeRows.concat({work_id:id, user_id:S.me.id});
  render();
  const r = had ? await sb.from("likes").delete().eq("work_id", id).eq("user_id", S.me.id) : await sb.from("likes").insert({work_id:id});
  if (r.error && r.error.code !== "23505"){ await loadExtras(); render(); toast(r.error.code === "42501" ? "Curtir é exclusivo de quem tem OBORO+." : "Não foi possível curtir."); }
}
async function postComment(wid){
  const ta = $("#cm_body"); if (!ta || S.busy) return;
  const body = ta.value.trim();
  if (!needPlus("Comentar")) return;
  if (!body) return toast("Escreva algo antes de enviar.");
  S.busy = true;
  try{
    const r = await sb.from("comments").insert({work_id:wid, author_name:(S.me.name || "Leitor").slice(0, LIM.name), body:body.slice(0, LIM.comment)});
    if (r.error) throw r.error;
    ta.value = ""; await loadComments(wid); toast("Comentário enviado.");
  }catch(e){ toast(e && e.code === "42501" ? "Comentar é exclusivo de quem tem OBORO+." : "Não foi possível comentar."); }
  S.busy = false;
}
async function delComment(wid, id){
  if (S.busy) return; S.busy = true;
  try{
    const r = await sb.from("comments").delete().eq("id", id);
    if (r.error) throw r.error;
    S.comments[wid] = (S.comments[wid] || []).filter(c => c.id !== id); render();
  }catch(e){ toast("Não foi possível excluir o comentário."); }
  S.busy = false;
}
async function renameWork(id, v){
  const w = S.works.find(x => x.id === id && x.authorId === S.me.id); if (!w || S.busy) return;
  const title = v.trim().slice(0, LIM.title);
  if (!title) return toast("Dê um nome para a HQ.");
  if (title === w.title) return toast("Esse já é o nome da HQ.");
  S.busy = true;
  try{
    const r = await sb.from("works").update({title}).eq("id", id).eq("author_id", S.me.id);
    if (r.error) throw r.error;
    w.title = title; toast("Nome atualizado."); render();
  }catch(e){ toast("Não foi possível renomear. Tente de novo."); }
  S.busy = false;
}
async function saveProfile(){
  if (S.busy) return;
  const st = $("#pf_stat");
  const name = $("#pf_name").value.trim().slice(0, LIM.name), bio = $("#pf_bio").value.trim().slice(0, LIM.bio);
  if (!name){ if (st) st.textContent = "Digite um nome (1 a 40 caracteres)."; return; }
  if (!sb || !S.user) return;
  S.busy = true; if (st) st.textContent = "Salvando…";
  let ok = false;
  try{
    const u = await sb.auth.updateUser({data:{name, bio}});
    if (u.error) throw u.error;
    // a política de RLS só deixa o autor alterar as próprias obras
    const r = await sb.from("works").update({author_name:name}).eq("author_id", S.me.id);
    if (r.error) throw r.error;
    S.works.forEach(w => { if (w.authorId === S.me.id) w.authorName = name; });
    S.me.name = name; S.me.bio = bio;
    const p = await sb.from("profiles").upsert({id:S.me.id, bio}, {onConflict:"id"});
    if (!p.error) S.bios[S.me.id] = bio;
    ok = true;
  }catch(e){}
  S.busy = false;
  if (ok){ S.editProfile = false; toast("Perfil salvo."); render(); }
  else { const el = $("#pf_stat"); if (el) el.textContent = "Não foi possível salvar. Tente de novo."; }
}

// salvos: ficam no navegador e, com login, também na conta (tabela favorites, protegida por RLS)
async function loadFavs(){
  if (!sb || !S.user) return;
  try{
    const r = await sb.from("favorites").select("work_id");
    if (r.error) return;
    const server = new Set(r.data.map(x => x.work_id));
    const known = new Set(S.works.map(w => w.id));
    const keep = ORIGINALS.map(w => w.id).filter(id => S.favs.has(id));   // salvos de originais ficam só no aparelho
    const local = ls.get("oboro:favs", []).filter(id => known.has(id));
    const add = local.filter(id => !server.has(id));
    if (add.length) await sb.from("favorites").upsert(add.map(id => ({work_id:id})), {onConflict:"user_id,work_id", ignoreDuplicates:true});
    S.favs = new Set(Array.from(server).concat(add, keep));
    ls.set("oboro:favs", Array.from(S.favs));
  }catch(e){}
}
async function toggleFav(id){
  const had = S.favs.has(id);
  had ? S.favs.delete(id) : S.favs.add(id);
  ls.set("oboro:favs", Array.from(S.favs)); render();
  if (!sb || !S.user || (findWork(id) || {}).original) return;
  const r = had ? await sb.from("favorites").delete().eq("work_id", id).eq("user_id", S.me.id) : await sb.from("favorites").insert({work_id:id});
  if (r.error && r.error.code !== "23505"){
    had ? S.favs.add(id) : S.favs.delete(id);
    ls.set("oboro:favs", Array.from(S.favs)); render();
    toast("Não foi possível atualizar seus salvos.");
  }
}
function recordRead(wid){
  const w = findWork(wid);
  if (!sb || !S.user || !w || w.original || w.authorId === S.me.id) return;
  sb.from("reads").upsert({work_id:wid, user_id:S.me.id}, {onConflict:"work_id,user_id", ignoreDuplicates:true}).then(() => {}, () => {});
}
async function getPages(wid, ci){
  const w = findWork(wid), c = w && w.chapters[ci];
  return c ? (w.original ? c.paths : c.paths.map(pubUrl)) : [];
}

/* ---------- Storage: envio, remoção e limpeza ---------- */
const PEND_KEY = "oboro:pending";
const pendList = () => ls.get(PEND_KEY, []);
function pendAdd(rec){ const l = pendList(); l.push(rec); ls.set(PEND_KEY, l.slice(-50)); }
function pendDrop(id){ ls.set(PEND_KEY, pendList().filter(r => r.id !== id)); }

async function uploadBlob(path, blob){
  let last;
  for (let t = 0; t < 3; t++){
    const r = await sb.storage.from(BUCKET).upload(path, blob, {contentType:"image/jpeg", upsert:false, cacheControl:"31536000"});
    if (!r.error) return;
    last = r.error;
    const m = String(last.message || "");
    if (/already exists|duplicate/i.test(m)) return;            // tentativa anterior chegou ao servidor
    const st = Number(last.statusCode || last.status || 0);
    if (st && st < 500 && !/fetch|network/i.test(m)) break;     // erro definitivo (permissão, tamanho, tipo)
    await sleep(700 * (t + 1));
  }
  throw last;
}
// só tenta apagar arquivos da pasta do próprio usuário (o Storage também exige isso)
async function removePaths(paths){
  const mine = Array.from(new Set(paths)).filter(p => S.me.id && p.startsWith(S.me.id + "/"));
  let ok = true;
  for (let i = 0; i < mine.length; i += 100){
    try{
      const r = await sb.storage.from(BUCKET).remove(mine.slice(i, i + 100));
      if (r.error) ok = false;
    }catch(e){ ok = false; }
  }
  return ok;
}
// limpa publicações cuja resposta se perdeu e exclusões que deixaram arquivos para trás
async function reconcile(){
  if (!sb || !S.user) return;
  for (const rec of pendList().filter(r => r.uid === S.me.id)){
    try{
      if (rec.chid){
        const r = await sb.from("chapters").select("id").eq("id", rec.chid).maybeSingle();
        if (r.error) continue;
        if (r.data){ pendDrop(rec.id); continue; }              // publicou de fato: mantém os arquivos
      }
      if (await removePaths(rec.paths)) pendDrop(rec.id);
    }catch(e){}
  }
}
async function removeWork(w){
  const r = await sb.from("works").delete().eq("id", w.id);
  if (r.error) throw r.error;
  S.works = S.works.filter(x => x.id !== w.id);
  const paths = [w.coverPath].concat((w.chapters || []).flatMap(c => c.paths || []));
  const ok = await removePaths(paths);
  if (!ok) pendAdd({id:uuid(), uid:S.me.id, paths, at:Date.now()});
  return ok;
}

/* ---------- imagens: validação real, redução e reencode ---------- */
class ImgError extends Error { constructor(code, name){ super(code); this.code = code; this.fname = name; } }
const asc = (b, a, z) => String.fromCharCode.apply(null, Array.from(b.slice(a, z)));
async function sniff(file){
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return "jpeg";
  if (b[0] === 0x89 && asc(b, 1, 4) === "PNG" && b[4] === 0x0D && b[5] === 0x0A && b[6] === 0x1A && b[7] === 0x0A) return "png";
  if (asc(b, 0, 4) === "RIFF" && asc(b, 8, 12) === "WEBP") return "webp";
  return null;
}
async function decode(file){
  if (window.createImageBitmap){
    try{ const bm = await createImageBitmap(file); return {src:bm, w:bm.width, h:bm.height, close:() => bm.close && bm.close()}; }catch(e){}
  }
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), i = new Image();
    i.onload = () => res({src:i, w:i.naturalWidth, h:i.naturalHeight, close:() => URL.revokeObjectURL(u)});
    i.onerror = () => { URL.revokeObjectURL(u); rej(new Error("decode")); };
    i.src = u;
  });
}
const toBlob = (c, q) => new Promise(res => c.toBlob(res, "image/jpeg", q));
async function prepareImage(file, o){
  const name = file.name || "imagem";
  if (file.size > LIM.rawBytes) throw new ImgError("big", name);
  if (!(await sniff(file))) throw new ImgError("type", name);         // confere os bytes, não a extensão
  let d; try{ d = await decode(file); }catch(e){ throw new ImgError("decode", name); }
  try{
    if (!d.w || !d.h || d.w * d.h > LIM.maxSourcePixels) throw new ImgError("dims", name);
    let sx = 0, sy = 0, sw = d.w, sh = d.h, w, h;
    if (o.cover){
      w = LIM.coverW; h = LIM.coverH;
      const r = w / h, ir = sw / sh;
      if (ir > r){ const nw = sh * r; sx = (sw - nw) / 2; sw = nw; } else { const nh = sw / r; sy = (sh - nh) / 2; sh = nh; }
    } else {
      w = Math.min(LIM.pageW, d.w); h = Math.round(d.h * (w / d.w));
      if (w * h > LIM.maxPixels){ const k = Math.sqrt(LIM.maxPixels / (w * h)); w = Math.round(w * k); h = Math.round(h * k); }
    }
    const max = o.cover ? LIM.coverBytes : LIM.pageBytes;
    let scale = 1, q = o.cover ? 0.86 : 0.82;
    for (let t = 0; t < 10; t++){
      const cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
      const cv = document.createElement("canvas");
      cv.width = cw; cv.height = ch;
      const cx = cv.getContext("2d");
      if (!cx) throw new ImgError("decode", name);
      cx.fillStyle = "#fff"; cx.fillRect(0, 0, cw, ch);   // PNG com transparência vira fundo branco no JPEG
      cx.drawImage(d.src, sx, sy, sw, sh, 0, 0, cw, ch);
      const blob = await toBlob(cv, q);
      cv.width = cv.height = 0;
      if (!blob) throw new ImgError("decode", name);
      if (blob.size <= max) return {blob, w:cw, h:ch};
      if (q > 0.52) q -= 0.1; else scale *= 0.85;
    }
    throw new ImgError("big", name);
  } finally { d.close(); }
}
const IMG_ERR = {
  big:n => `“${n}” é grande demais.`, type:n => `“${n}” não é JPG, PNG ou WebP.`,
  decode:n => `Não consegui abrir “${n}”.`, dims:n => `“${n}” tem dimensões inválidas.`
};

/* ---------- interface ---------- */
let toastT = 0;
function toast(msg){
  const el = $("#toast"); if (!el) return;
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 3600);
}
const dateBR = ts => ts ? new Date(ts).toLocaleDateString("pt-BR") : "";
const isNewWork = w => !w.original && Date.now() - w.updatedAt < 7 * 864e5;
const isMine = w => !!S.user && !w.original && w.authorId === S.me.id;
const sortedWorks = list => list.slice().sort((a,b) => b.updatedAt - a.updatedAt);
const plusBadge = () => '<span class="plusbadge" title="OBORO+">+</span>';

function coverHtml(w, tag){
  const t = tag ? `<span class="tag">${esc(tag)}</span>` : "";
  return (w.original || w.coverPath)
    ? `<span class="cover"><img src="${esc(w.cover)}" alt="" loading="lazy" decoding="async">${t}</span>`
    : `<span class="cover ph">${esc(w.title)}${t}</span>`;
}
const cardHtml = w => `<button class="card" data-act="open" data-id="${esc(w.id)}">${coverHtml(w, w.original ? "Original" : (isNewWork(w) ? "Novo" : ""))}<span class="cap">${esc(w.title)}</span><span class="by">${esc(w.authorName)}</span>${w.genre ? `<span class="gn">${esc(w.genre)}</span>` : ""}</button>`;
const gridHtml = list => `<div class="grid">${list.map(cardHtml).join("")}</div>`;
const emptyHtml = (msg, btn) => `<div class="empty"><p>${esc(msg)}</p>${btn || ""}</div>`;
const publishBtn = () => `<button class="btn" data-act="publish">${I.plus} Publicar HQ</button>`;
const backBar = title => `<div class="top"><button class="ibtn" data-act="back" aria-label="Voltar">${I.back}</button><h2 class="h2">${esc(title)}</h2></div>`;

function topbar(){
  return `<header class="top"><span class="avatar"><img src="${IMG.avatar}" alt="Oboro"></span><span class="brand">OBORO</span>` +
    `<span class="topr"><button class="ibtn dash" data-act="dash" aria-label="Dashboard">${I.chart}</button>` +
    `<button class="ibtn mark" data-act="saved" aria-label="Salvos">${I.mark}</button></span></header>`;
}
const chipsHtml = () => `<div class="chips scroll" role="group" aria-label="Gêneros"><button class="chip${S.genre ? "" : " on"}" data-act="genre" data-g="">Todos</button>` +
  GENRES.map(g => `<button class="chip${S.genre === g ? " on" : ""}" data-act="genre" data-g="${esc(g)}">${esc(g)}</button>`).join("") + "</div>";

function pickFeature(){
  const list = allWorks(); if (!list.length) return null;
  const score = w => likesOf(w.id) * 2 + readersOf(w.id);
  return list.slice().sort((a,b) => score(b) - score(a) || b.updatedAt - a.updatedAt)[0];
}
function filtered(){
  const q = norm(S.q);
  return sortedWorks(allWorks().filter(w => (!S.genre || w.genre === S.genre) && (!q || norm(`${w.title} ${w.authorName} ${w.genre}`).includes(q))));
}

/* ---------- telas ---------- */
function vHome(){
  let h = topbar();
  if (S.loadErr) h += `<div class="note">Sem conexão com o servidor. <button class="link" data-act="retry">Tentar de novo</button></div>`;
  const f = pickFeature();
  if (f && !S.genre){
    h += `<section class="feature"><button class="fcover" data-act="open" data-id="${esc(f.id)}" aria-label="Abrir ${esc(f.title)}">${coverHtml(f)}</button>` +
      `<div class="finfo"><span class="kicker">Destaque</span><h2>${esc(f.title)}</h2><p class="by">${esc(f.authorName)}</p>` +
      `<div class="chips">${f.genre ? `<span class="chip">${esc(f.genre)}</span>` : ""}${f.age ? `<span class="chip">${esc(f.age)}</span>` : ""}</div>` +
      `<button class="btn" data-act="open" data-id="${esc(f.id)}">Ler agora</button></div></section>`;
  }
  h += chipsHtml();
  const list = sortedWorks(allWorks().filter(w => !S.genre || w.genre === S.genre));
  h += `<h2 class="h2">${S.genre ? esc(S.genre) : "novidades"}</h2>`;
  if (list.length) h += gridHtml(list);
  else h += emptyHtml("Nenhuma HQ nesse gênero ainda.", publishBtn());
  if (!S.loaded && !S.loadErr && sb) h += `<div class="grid subgap">${'<div class="card sk"><span class="cover"></span></div>'.repeat(2)}</div>`;
  h += `<div class="row subgap">${publishBtn()}</div>`;
  return h;
}
const resultsHtml = () => { const l = filtered(); return l.length ? gridHtml(l) : emptyHtml("Nada encontrado. Tente outro nome ou gênero."); };
function vSearch(){
  return `<h1 class="h1">buscar</h1><label class="search">${I.searchIc}<input id="q" type="search" placeholder="Título, autor ou gênero" value="${esc(S.q)}" autocomplete="off" enterkeyhint="search" aria-label="Buscar HQs"></label>` +
    chipsHtml() + `<div id="results">${resultsHtml()}</div>`;
}
function vSaved(){
  const list = sortedWorks(allWorks().filter(w => S.favs.has(w.id)));
  return backBar("salvos") + (list.length ? gridHtml(list) : emptyHtml("Você ainda não salvou nenhuma HQ. Toque em “Salvar” na página da HQ."));
}

function vDetail(){
  const w = findWork(S.detailId);
  if (!w) return backBar("HQ") + emptyHtml("Essa HQ não está mais disponível.");
  const saved = S.favs.has(w.id), liked = iLiked(w.id), n = likesOf(w.id);
  let h = backBar("");
  h += `<section class="hero"><span>${coverHtml(w, w.original ? "Original" : "")}</span><div><h1>${esc(w.title)}</h1>` +
    `<button class="by lnk" data-act="author" data-id="${esc(w.id)}">${esc(w.authorName)}</button>` +
    `<div class="chips">${w.genre ? `<span class="chip">${esc(w.genre)}</span>` : ""}${w.age ? `<span class="chip">${esc(w.age)}</span>` : ""}</div></div></section>`;
  h += `<div class="row">` +
    (w.chapters.length ? `<button class="btn" data-act="read" data-id="${esc(w.id)}" data-ci="0">${I.book} ${w.chapters.length > 1 ? "Começar a ler" : "Ler"}</button>` : "") +
    `<button class="btn alt" data-act="fav" data-id="${esc(w.id)}" aria-pressed="${saved}">${I.mark} ${saved ? "Salvo" : "Salvar"}</button>` +
    (w.original ? "" : `<button class="btn alt" data-act="like" data-id="${esc(w.id)}" aria-label="Curtir" aria-pressed="${liked}">${I.heart}<span>${fmt(n)}</span></button>`) +
    `</div>`;
  if (isMine(w)) h += `<div class="row owner"><button class="btn alt sm" data-act="manage" data-id="${esc(w.id)}">Gerenciar HQ</button></div>`;
  if (w.synopsis) h += `<div class="syn">${esc(w.synopsis)}</div>`;
  h += `<h2 class="h2">capítulos</h2>`;
  h += w.chapters.length
    ? `<div class="chlist">${w.chapters.map((c, i) => `<button class="ch" data-act="read" data-id="${esc(w.id)}" data-ci="${i}"><span class="n">${i + 1}</span><span class="t">${esc(c.title || "Capítulo " + (i + 1))}</span><span class="m">${c.pages} págs${c.at ? "<br>" + dateBR(c.at) : ""}</span></button>`).join("")}</div>`
    : emptyHtml("Ainda não há capítulos.");
  if (!w.original){
    h += `<h2 class="h2">comentários</h2>`;
    if (isPlus()){
      h += `<form id="cmform" class="form" data-form="comment" data-id="${esc(w.id)}"><div class="f"><label for="cm_body">Seu comentário</label><textarea id="cm_body" maxlength="${LIM.comment}" placeholder="Conte o que achou…"></textarea></div><button class="btn" type="submit">Enviar</button></form>`;
    } else {
      h += `<div class="note">Curtir e comentar é exclusivo de quem tem OBORO+. <button class="link" data-act="plus">Conhecer o OBORO+</button></div>`;
    }
    const cms = S.comments[w.id] || [];
    h += cms.length
      ? `<div class="chlist cms">${cms.map(c => `<div class="cmi"><b>${esc(c.author_name)}</b><span class="m">${dateBR(Date.parse(c.created_at))}</span><p>${esc(c.body)}</p>${S.user && (c.user_id === S.me.id || isMine(w)) ? `<button class="link sm" data-act="cmdel" data-id="${esc(w.id)}" data-cid="${esc(c.id)}">Excluir</button>` : ""}</div>`).join("")}</div>`
      : `<p class="sub">Ninguém comentou ainda.</p>`;
  }
  return h;
}

function authorBlock(name, id, own){
  const bio = id ? (S.bios[id] || (own ? S.me.bio : "")) : "";
  let h = `<div class="me"><span class="avatar"><img src="${IMG.avatar}" alt=""></span><div class="who"><h1 class="nm h1">${esc(name)}${own && isPlus() ? plusBadge() : ""}</h1></div></div>`;
  h += bio ? `<p class="bio">${esc(bio)}</p>` : (own ? `<p class="bio mute">Você ainda não escreveu uma bio.</p>` : "");
  return h;
}
function vAuthor(){
  const id = S.authorId, name = S.authorName || "Autor";
  const list = sortedWorks(allWorks().filter(w => id ? w.authorId === id : norm(w.authorName) === norm(name)));
  return backBar("autor") + authorBlock(name, id, false) + `<h2 class="h2">HQs</h2>` + (list.length ? gridHtml(list) : emptyHtml("Nenhuma HQ publicada."));
}

const AUTH_TITLES = {login:"entrar", signup:"criar conta", forgot:"recuperar senha", recovery:"nova senha"};
function authHtml(){
  const m = S.authMode;
  let h = `<h1 class="h1">${AUTH_TITLES[m]}</h1>`;
  if (S.authMsg) h += `<p class="note">${esc(S.authMsg)}</p>`;
  h += `<form class="form" id="authform" data-form="auth" novalidate>`;
  if (m === "signup") h += `<div class="f"><label for="au_name">Nome de autor</label><input id="au_name" type="text" maxlength="${LIM.name}" autocomplete="nickname" required></div>`;
  if (m !== "recovery") h += `<div class="f"><label for="au_email">E-mail</label><input id="au_email" type="email" inputmode="email" autocomplete="email" value="${esc(S.authEmail)}" required></div>`;
  if (m !== "forgot") h += `<div class="f"><label for="au_pass">${m === "recovery" ? "Nova senha" : "Senha"}</label><input id="au_pass" type="password" autocomplete="${m === "login" ? "current-password" : "new-password"}" required>${m === "login" ? "" : `<span class="hint">Mínimo de ${LIM.pass} caracteres.</span>`}</div>`;
  h += `<button class="btn" type="submit">${{login:"Entrar", signup:"Criar conta", forgot:"Enviar link", recovery:"Salvar senha"}[m]}</button></form>`;
  h += `<div class="row subgap">`;
  if (m === "login") h += `<button class="link" data-act="authmode" data-m="signup">Criar uma conta</button><button class="link" data-act="authmode" data-m="forgot">Esqueci a senha</button>`;
  else if (m !== "recovery") h += `<button class="link" data-act="authmode" data-m="login">Já tenho conta</button>`;
  h += `</div>`;
  return h;
}
function vProfile(){
  if (!S.user) return authHtml();
  if (S.recovery) return authHtml();
  let h = "";
  if (S.editProfile){
    h += `<h1 class="h1">editar perfil</h1><form class="form" data-form="profile"><div class="f"><label for="pf_name">Nome de autor</label><input id="pf_name" type="text" maxlength="${LIM.name}" value="${esc(S.me.name)}"></div>` +
      `<div class="f"><label for="pf_bio">Bio</label><textarea id="pf_bio" maxlength="${LIM.bio}">${esc(S.me.bio)}</textarea><span class="hint">Até ${LIM.bio} caracteres. Aparece para todos.</span></div>` +
      `<p class="stat" id="pf_stat"></p><div class="row"><button class="btn" type="submit">Salvar</button><button class="btn ghost" type="button" data-act="editprof" data-v="0">Cancelar</button></div></form>`;
    return h;
  }
  h += authorBlock(S.me.name, S.me.id, true);
  h += `<div class="row"><button class="btn alt" data-act="editprof" data-v="1">Editar perfil</button>${publishBtn()}</div>`;
  h += `<h2 class="h2">carteira</h2><button class="wallet" data-act="plus"><span class="wl"><span class="cn">${I.coin}</span><span><b>${S.wallet ? fmt(S.wallet.coins) : "—"}</b><small>OboroCoin</small></span></span><span class="wr">${isPlus() ? "OBORO+ ativo" : "Ver OBORO+"} ${I.right}</span></button>`;
  const mine = sortedWorks(myWorks().concat(myOriginals()));
  h += `<h2 class="h2">minhas hqs</h2>` + (mine.length ? gridHtml(mine) : emptyHtml("Você ainda não publicou nenhuma HQ.", publishBtn()));
  h += `<div class="row subgap"><button class="btn ghost" data-act="theme">Tema: ${S.theme === "dark" ? "escuro" : "claro"}</button><button class="btn warn" data-act="logout">Sair</button></div>`;
  return h;
}

function vDash(){
  if (!S.user) return authHtml();
  const mine = myWorks(), ids = new Set(mine.map(w => w.id));
  const mineReads = S.reads.filter(r => ids.has(r.w) && r.u !== S.me.id);
  const likes = S.likeRows.filter(l => ids.has(l.work_id)).length;
  const chaps = mine.reduce((a, w) => a + w.chapters.length, 0);
  let h = backBar("dashboard");
  h += `<div class="tiles"><div class="tile"><b>${fmt(mine.length)}</b><span>HQs</span></div><div class="tile"><b>${fmt(new Set(mineReads.map(r => r.u)).size)}</b><span>Leitores</span></div>` +
    `<div class="tile"><b>${fmt(likes)}</b><span>Curtidas</span></div><div class="tile"><b>${fmt(chaps)}</b><span>Capítulos</span></div></div>`;
  const days = [];
  for (let i = 6; i >= 0; i--){
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
    const key = d.toDateString();
    days.push({label:DAYS[d.getDay()], n:mineReads.filter(r => new Date(r.at).toDateString() === key).length});
  }
  const top = Math.max(1, ...days.map(d => d.n));
  h += `<div class="panel"><h3>Leituras na semana</h3><p class="sub">Leitores que abriram suas HQs.</p><div class="bars">${days.map(d => `<div class="bar${d.n ? "" : " zero"}">${d.n}<i data-h="${Math.max(6, Math.round(d.n / top * 86))}"></i></div>`).join("")}</div><div class="days">${days.map(d => `<span>${d.label}</span>`).join("")}</div></div>`;
  h += `<h2 class="h2">minhas hqs</h2>`;
  if (!mine.length){ h += emptyHtml("Você ainda não publicou nenhuma HQ.", publishBtn()); return h; }
  const maxR = Math.max(1, ...mine.map(w => readersOf(w.id)));
  h += `<div class="panel">` + sortedWorks(mine).map(w => {
    const open = S.dashOpen === w.id, rd = readersOf(w.id);
    const pages = w.chapters.reduce((a, c) => a + c.pages, 0);
    let x = `<div class="mw"><button class="work" data-act="mopen" data-id="${esc(w.id)}" aria-expanded="${open}"><span class="thumb">${w.coverPath ? `<img src="${esc(w.cover)}" alt="" loading="lazy">` : ""}</span>` +
      `<span><span class="t">${esc(w.title)}</span><span class="m">${w.chapters.length} cap. · ${pages} págs</span><span class="meter"><i data-w="${Math.round(rd / maxR * 100)}"></i></span></span><span class="n">${fmt(rd)}<small>leitores</small></span></button>`;
    if (open){
      x += `<div class="mpanel"><form class="renform" data-form="rename" data-id="${esc(w.id)}"><label for="rn_${esc(w.id)}">Nome da HQ</label><div class="rn"><input id="rn_${esc(w.id)}" type="text" maxlength="${LIM.title}" value="${esc(w.title)}"><button class="btn sm" type="submit">Salvar</button></div></form>`;
      x += `<h4>Capítulos</h4>` + (w.chapters.length ? w.chapters.map((c, i) => `<div class="mch"><span class="t">${esc(c.title || "Capítulo " + (i + 1))}<small>${c.pages} páginas</small></span><button class="btn alt sm" data-act="addpages" data-id="${esc(w.id)}" data-ci="${i}">Adicionar páginas</button></div>`).join("") : `<p class="m">Nenhum capítulo.</p>`);
      x += `<div class="row"><button class="btn sm" data-act="newchapter" data-id="${esc(w.id)}">Novo capítulo</button><button class="btn alt sm" data-act="open" data-id="${esc(w.id)}">Ver HQ</button></div>`;
      x += S.confirmDel === w.id
        ? `<p class="note warnnote">Excluir “${esc(w.title)}” apaga capítulos, páginas e comentários. Não dá para desfazer.</p><div class="row"><button class="btn warn sm" data-act="delyes" data-id="${esc(w.id)}">Sim, excluir</button><button class="btn ghost sm" data-act="delno">Cancelar</button></div>`
        : `<div class="row"><button class="btn warn sm" data-act="delask" data-id="${esc(w.id)}">Excluir HQ</button></div>`;
      x += `</div>`;
    }
    return x + `</div>`;
  }).join("") + `</div>`;
  return h;
}

const TX_LABEL = {daily:"Bônus diário", plus:"Assinatura OBORO+"};
function vPlus(){
  if (!S.user) return authHtml();
  const w = S.wallet, claimed = !!w && w.last === todaySP();
  let h = backBar("OBORO+");
  h += `<section class="plushero"><div class="bal"><span class="cn big">${I.coin}</span><div><b>${w ? fmt(w.coins) : "—"}</b><br><small>OboroCoin</small></div></div>`;
  h += `<p class="pst">${isPlus() ? `OBORO+ ativo até ${dateBR(w.until)}` : "Você ainda não tem OBORO+."}</p>`;
  if (S.walletErr) h += `<p class="note warnnote">Não foi possível carregar sua carteira agora.</p>`;
  h += `<ul class="perks"><li>Curtir e comentar nas HQs</li><li>Bônus diário dobrado (${DAILY_PLUS} OboroCoin)</li><li>Apoia os autores da comunidade</li></ul>`;
  h += `<div class="row"><button class="btn" data-act="daily"${!w || claimed ? " disabled" : ""}>${claimed ? "Bônus de hoje resgatado" : `Resgatar bônus (+${isPlus() ? DAILY_PLUS : DAILY})`}</button>` +
    `<button class="btn alt" data-act="buyplus"${!w ? " disabled" : ""}><span class="cn">${I.coin}</span> ${isPlus() ? "Renovar" : "Assinar"} · ${PLUS_PRICE}</button></div></section>`;
  h += `<h2 class="h2">histórico</h2>` + (S.tx.length
    ? `<div class="panel">${S.tx.map(t => `<div class="txr"><span>${esc(TX_LABEL[t.reason] || t.reason)}<small>${dateBR(Date.parse(t.created_at))}</small></span><b class="${t.delta < 0 ? "neg" : ""}">${t.delta > 0 ? "+" : ""}${fmt(t.delta)}</b></div>`).join("")}</div>`
    : `<p class="sub">Sem movimentações ainda.</p>`);
  return h;
}

/* ---------- publicar ---------- */
const PUB_TITLES = {work:"nova hq", chapter:"novo capítulo", pages:"adicionar páginas"};
function newPub(kind, extra){
  return Object.assign({kind, title:"", genre:GENRES[0], age:AGES[0], readmode:"v", synopsis:"", ctitle:"", cover:null, pages:[], stat:"", workId:null, chId:null}, extra || {});
}
function revokePub(){ const p = S.pub; if (!p) return; if (p.cover) URL.revokeObjectURL(p.cover.url); p.pages.forEach(x => URL.revokeObjectURL(x.url)); }
const opt = (list, cur) => list.map(v => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(v)}</option>`).join("");
function vPub(){
  const p = S.pub; if (!p) return backBar("publicar") + emptyHtml("Nada para publicar.");
  let h = backBar(PUB_TITLES[p.kind]) + `<div class="note">Publique apenas obras suas ou com autorização do autor.</div><div class="form">`;
  if (p.kind === "work"){
    h += `<div class="step"><span>1</span>Informações</div>` +
      `<div class="f"><label for="pb_title">Título</label><input id="pb_title" type="text" data-k="title" maxlength="${LIM.title}" value="${esc(p.title)}"></div>` +
      `<div class="two"><div class="f"><label for="pb_genre">Gênero</label><select id="pb_genre" data-k="genre">${opt(GENRES, p.genre)}</select></div><div class="f"><label for="pb_age">Classificação</label><select id="pb_age" data-k="age">${opt(AGES, p.age)}</select></div></div>` +
      `<div class="f"><label for="pb_mode">Leitura</label><select id="pb_mode" data-k="readmode">${Object.keys(MODES).map(k => `<option value="${k}"${k === p.readmode ? " selected" : ""}>${esc(MODES[k])}</option>`).join("")}</select></div>` +
      `<div class="f"><label for="pb_syn">Sinopse</label><textarea id="pb_syn" data-k="synopsis" maxlength="${LIM.synopsis}">${esc(p.synopsis)}</textarea></div>` +
      `<div class="step"><span>2</span>Capa</div>` +
      `<label class="file"><input type="file" accept="image/jpeg,image/png,image/webp" data-file="cover">${I.plus} ${p.cover ? "Trocar capa" : "Escolher capa"}</label>` +
      (p.cover ? `<div class="covprev"><img src="${esc(p.cover.url)}" alt="Prévia da capa"></div>` : `<span class="hint">Proporção 2:3 (será recortada ao centro).</span>`);
  }
  if (p.kind !== "pages"){
    h += `<div class="step"><span>${p.kind === "work" ? 3 : 1}</span>${p.kind === "work" ? "Primeiro capítulo" : "Capítulo"}</div>` +
      `<div class="f"><label for="pb_ct">Nome do capítulo</label><input id="pb_ct" type="text" data-k="ctitle" maxlength="${LIM.title}" value="${esc(p.ctitle)}" placeholder="Capítulo 1"></div>`;
  }
  h += `<div class="f"><span class="lab">Páginas (${p.pages.length}/${LIM.pages})</span><label class="file"><input type="file" accept="image/jpeg,image/png,image/webp" multiple data-file="pages">${I.plus} Adicionar imagens</label><span class="hint">JPG, PNG ou WebP. Use a ordem de leitura; dá para reordenar.</span></div>`;
  if (p.pages.length){
    h += `<div class="thumbs">${p.pages.map((x, i) => `<div class="th"><img src="${esc(x.url)}" alt=""><em>${i + 1}</em><button class="x" data-act="pgdel" data-i="${i}" aria-label="Remover página ${i + 1}">×</button><span class="mv"><button data-act="pgmv" data-i="${i}" data-d="-1" aria-label="Mover para antes"${i === 0 ? " disabled" : ""}>${I.left}</button><button data-act="pgmv" data-i="${i}" data-d="1" aria-label="Mover para depois"${i === p.pages.length - 1 ? " disabled" : ""}>${I.right}</button></span></div>`).join("")}</div>`;
  }
  h += `<div class="progress" id="pg_wrap" hidden><progress id="pg" max="100" value="0"></progress></div><p class="stat" id="pub_stat" role="status">${esc(p.stat)}</p>`;
  h += `<div class="row"><button class="btn" data-act="pubgo">Publicar</button><button class="btn ghost" data-act="pubcancel">Cancelar</button></div></div>`;
  return h;
}
const setStat = t => { if (S.pub) S.pub.stat = t; const el = $("#pub_stat"); if (el) el.textContent = t; };
const setProg = v => { const w = $("#pg_wrap"), p = $("#pg"); if (w) w.hidden = v == null; if (p && v != null) p.value = v; };

async function addFiles(kind, files){
  const p = S.pub; if (!p || S.busy) return;
  let list = Array.from(files || []).sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric:true}));
  if (!list.length) return;
  S.busy = true; setStat("Preparando imagens…");
  const errs = [];
  try{
    if (kind === "cover"){
      const r = await prepareImage(list[0], {cover:true});
      if (p.cover) URL.revokeObjectURL(p.cover.url);
      p.cover = {blob:r.blob, url:URL.createObjectURL(r.blob)};
    } else {
      const room = LIM.pages - p.pages.length;
      if (list.length > room){ errs.push(`Limite de ${LIM.pages} páginas por envio.`); list = list.slice(0, Math.max(0, room)); }
      for (let i = 0; i < list.length; i++){
        setStat(`Preparando imagem ${i + 1} de ${list.length}…`);
        try{ const r = await prepareImage(list[i], {}); p.pages.push({blob:r.blob, url:URL.createObjectURL(r.blob), name:list[i].name}); }
        catch(e){ errs.push(e instanceof ImgError ? IMG_ERR[e.code](e.fname) : `Falha em “${list[i].name}”.`); }
      }
    }
  }catch(e){ errs.push(e instanceof ImgError ? IMG_ERR[e.code](e.fname) : "Não foi possível preparar a imagem."); }
  S.busy = false;
  p.stat = errs.join(" ");
  render();
}

async function doPublish(){
  const p = S.pub; if (!p || S.busy || !sb || !S.user) return;
  const title = p.title.trim();
  if (p.kind === "work"){
    if (!title) return setStat("Dê um título para a HQ.");
    if (!p.cover) return setStat("Escolha uma capa.");
  }
  if (!p.pages.length) return setStat("Adicione ao menos uma página.");
  const uid = S.me.id;
  S.busy = true; setProg(0); setStat("Enviando…");
  let workId = p.workId || uuid(), chId = p.kind === "pages" ? p.chId : uuid();
  const base = `${uid}/${workId}/`;
  const pagePaths = p.pages.map((x, i) => `${base}${chId}/${String(i + 1).padStart(3, "0")}-${uuid().slice(0, 8)}.jpg`);
  const coverPath = `${base}cover.jpg`;
  const paths = (p.kind === "work" ? [coverPath] : []).concat(pagePaths);
  const rec = p.kind === "pages" ? null : {id:uuid(), uid, paths, chid:chId, at:Date.now()};
  if (rec) pendAdd(rec);
  let workInserted = false, ok = false;
  try{
    let done = 0; const total = paths.length;
    if (p.kind === "work"){ await uploadBlob(coverPath, p.cover.blob); setProg(Math.round(++done / total * 100)); }
    for (let i = 0; i < p.pages.length; i++){ await uploadBlob(pagePaths[i], p.pages[i].blob); setProg(Math.round(++done / total * 100)); }
    setStat("Salvando…");
    if (p.kind === "work"){
      const w = await sb.from("works").insert({id:workId, author_name:S.me.name || "Autor", title, genre:p.genre, age:p.age, mode:p.readmode, synopsis:p.synopsis.trim().slice(0, LIM.synopsis), cover_path:coverPath});
      if (w.error) throw w.error;
      workInserted = true;
    }
    if (p.kind === "pages"){
      const r = await sb.rpc("add_chapter_pages", {p_chapter_id:chId, p_pages:pagePaths});
      if (r.error) throw r.error;
    } else {
      const wk = findWork(workId);
      const idx = wk ? wk.chapters.reduce((m, c, i) => Math.max(m, i), -1) + 1 : 0;
      const n = idx + 1;
      const c = await sb.from("chapters").insert({id:chId, work_id:workId, idx, title:(p.ctitle.trim() || `Capítulo ${n}`).slice(0, LIM.title), pages:pagePaths});
      if (c.error) throw c.error;
      if (p.kind === "chapter") await sb.from("works").update({updated_at:new Date().toISOString()}).eq("id", workId);
    }
    ok = true;
  }catch(e){
    if (workInserted) await sb.from("works").delete().eq("id", workId);
    const cleaned = await removePaths(paths);
    if (rec && cleaned) pendDrop(rec.id);
    else if (!rec && !cleaned) pendAdd({id:uuid(), uid, paths:pagePaths, at:Date.now()});
    setStat(e && e.code === "42501" ? "Sem permissão para publicar aqui." : "Não foi possível publicar. Tente de novo.");
  }
  if (ok && rec) pendDrop(rec.id);
  S.busy = false; setProg(null);
  if (!ok) return;
  revokePub(); S.pub = null;
  await loadAll();
  toast(p.kind === "work" ? "HQ publicada!" : p.kind === "chapter" ? "Capítulo publicado!" : "Páginas adicionadas!");
  S.prev = [];
  if (p.kind === "work"){ S.tab = "home"; S.detailId = workId; S.view = "detail"; loadComments(workId); }
  else { S.tab = "profile"; S.dashOpen = workId; S.view = "dash"; }
  render(); window.scrollTo(0, 0);
}

/* ---------- leitor ---------- */
function renderReader(){
  const el = $("#reader"), r = S.reader; if (!el || !r) return;
  const w = findWork(r.wid), c = w && w.chapters[r.ci]; if (!c) return;
  const paged = w.mode !== "v", n = r.urls.length;
  let h = `<div class="rtop"><button class="ibtn" data-act="rclose" aria-label="Fechar leitor">${I.back}</button><div class="tt"><b>${esc(w.title)}</b><span>${esc(c.title || "Capítulo " + (r.ci + 1))} · ${paged ? `${r.i + 1}/${n}` : `${n} págs`}</span></div></div>`;
  if (!n) h += `<div class="rmsg">Este capítulo ainda não tem páginas.</div>`;
  else if (paged){
    const rtl = w.mode === "rtl";
    h += `<div class="rbody"><div class="rpage"><button class="zone l" data-act="${rtl ? "rnext" : "rprev"}" aria-label="${rtl ? "Próxima página" : "Página anterior"}"></button><img src="${esc(r.urls[r.i])}" alt="Página ${r.i + 1}"><button class="zone r" data-act="${rtl ? "rprev" : "rnext"}" aria-label="${rtl ? "Página anterior" : "Próxima página"}"></button></div></div><div class="counter">${r.i + 1} / ${n}</div>`;
  } else h += `<div class="rbody">${r.urls.map((u, i) => `<img src="${esc(u)}" alt="Página ${i + 1}" loading="lazy" decoding="async">`).join("")}</div>`;
  h += `<div class="rfoot">${r.ci > 0 ? `<button class="btn" data-act="rch" data-d="-1">Capítulo anterior</button>` : ""}${r.ci < w.chapters.length - 1 ? `<button class="btn" data-act="rch" data-d="1">Próximo capítulo</button>` : `<button class="btn" data-act="rclose">Fechar</button>`}</div>`;
  el.innerHTML = h; el.hidden = false; el.scrollTop = 0;
  if (paged && r.urls[r.i + 1]) new Image().src = r.urls[r.i + 1];
}
async function openReader(wid, ci){
  const w = findWork(wid); if (!w || !w.chapters[ci]) return;
  const first = !S.reader;
  S.reader = {wid, ci, urls:await getPages(wid, ci), i:0};
  if (first){ histPush(); document.body.style.overflow = "hidden"; }
  recordRead(wid);
  renderReader();
}
function hideReader(){
  S.reader = null;
  const el = $("#reader"); if (el){ el.hidden = true; el.innerHTML = ""; }
  document.body.style.overflow = "";
}
function closeReader(){
  if (!S.reader) return;
  hideReader();
  if ((S.hd || 0) > 0){ S.skipPop = true; history.back(); }
}
function rstep(d){
  const r = S.reader; if (!r) return;
  const w = findWork(r.wid), rtl = w && w.mode === "rtl";
  const i = r.i + d;
  if (i < 0){ if (r.ci > 0) openReader(r.wid, r.ci - 1); return; }
  if (i >= r.urls.length){
    if (r.ci < w.chapters.length - 1) openReader(r.wid, r.ci + 1); else toast("Fim do capítulo.");
    return;
  }
  r.i = i; renderReader();
}

/* ---------- navegação e renderização ---------- */
const TABS = ["home", "search", "profile"];
const VIEWS = {home:vHome, search:vSearch, profile:vProfile, saved:vSaved, dash:vDash, plus:vPlus, detail:vDetail, author:vAuthor, pub:vPub};
function histPush(){ try{ history.pushState({oboro:1}, "", location.href); S.hd = (S.hd || 0) + 1; }catch(e){} }
function render(){
  const el = $("#view"); if (!el) return;
  try{
    el.innerHTML = (VIEWS[S.view] || vHome)();
    el.querySelectorAll("[data-w]").forEach(n => { n.style.width = n.dataset.w + "%"; });   // a CSP bloqueia style="" no HTML
    el.querySelectorAll("[data-h]").forEach(n => { n.style.height = n.dataset.h + "%"; });
  }catch(e){
    console.error(e);
    el.innerHTML = `<div class="empty"><p>Algo deu errado ao montar a tela.</p><button class="btn" data-act="reload">Recarregar</button></div>`;
  }
  document.querySelectorAll(".tab").forEach(b => { if (b.dataset.tab === S.tab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  if (S.theme === "dark") document.documentElement.setAttribute("data-theme", "dark"); else document.documentElement.removeAttribute("data-theme");
}
// redesenha sem atrapalhar quem está digitando
function refresh(){
  if (S.reader) return;
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && $("#view").contains(a)){
    if (S.view === "search" && $("#results")) $("#results").innerHTML = resultsHtml();
    return;
  }
  render();
}
function go(view, o){
  o = o || {};
  if (o.push){
    S.prev.push({view:S.view, tab:S.tab, detailId:S.detailId, authorId:S.authorId, authorName:S.authorName, y:window.scrollY});
    histPush();
  } else if (TABS.includes(view)){ S.prev = []; S.tab = view; S.editProfile = false; }
  S.view = view; S.confirmDel = false;
  render(); window.scrollTo(0, 0);
}
function back(){
  const p = S.prev.pop();
  if (!p){ go(S.tab); return; }
  Object.assign(S, {view:p.view, tab:p.tab, detailId:p.detailId, authorId:p.authorId, authorName:p.authorName, confirmDel:false});
  render(); window.scrollTo(0, p.y || 0);
}
function uiBack(){ if ((S.hd || 0) > 0) history.back(); else back(); }
function openWork(id){
  S.detailId = id; go("detail", {push:true});
  const w = findWork(id); if (w && !w.original) loadComments(id);
}
function askLogin(msg){ S.authMode = "login"; S.authMsg = msg || ""; go("profile"); }
function startPublish(kind, extra){
  if (!S.user) return askLogin("Entre ou crie uma conta para publicar.");
  revokePub(); S.pub = newPub(kind, extra); go("pub", {push:true});
}

/* ---------- conta ---------- */
function applyUser(u){
  S.user = u || null;
  if (u){ const m = u.user_metadata || {}; S.me = {id:u.id, name:String(m.name || (u.email || "").split("@")[0] || "Leitor").slice(0, LIM.name), bio:String(m.bio || "")}; }
  else S.me = {id:null, name:"", bio:""};
}
async function onUserChange(){
  S.reads = []; S.wallet = null; S.tx = []; S.comments = {}; S.likeRows = []; S.dashOpen = null; S.editProfile = false;
  await loadAll(); reconcile(); render();
}
const AUTH_ERR = [
  [/invalid login/i, "E-mail ou senha incorretos."], [/already registered|already been registered/i, "Esse e-mail já tem conta. Tente entrar."],
  [/email not confirmed/i, "Confirme seu e-mail antes de entrar."], [/rate limit|too many/i, "Muitas tentativas. Espere um pouco."],
  [/password/i, `A senha precisa ter ao menos ${LIM.pass} caracteres.`], [/valid email|invalid email/i, "E-mail inválido."]
];
const authErr = e => { const m = String(e && e.message || ""); const f = AUTH_ERR.find(x => x[0].test(m)); return f ? f[1] : "Não foi possível concluir. Tente de novo."; };
async function submitAuth(){
  if (S.busy || !sb) return;
  const m = S.authMode, val = id => { const el = $("#" + id); return el ? el.value : ""; };
  const email = val("au_email").trim(), pass = val("au_pass"), name = val("au_name").trim().slice(0, LIM.name);
  S.authEmail = email;
  const fail = msg => { S.authMsg = msg; render(); };
  if (m !== "recovery" && !/^\S+@\S+\.\S+$/.test(email)) return fail("Digite um e-mail válido.");
  if (m === "signup" && !name) return fail("Digite um nome de autor.");
  if ((m === "signup" || m === "recovery") && pass.length < LIM.pass) return fail(`A senha precisa ter ao menos ${LIM.pass} caracteres.`);
  if (m === "login" && !pass) return fail("Digite sua senha.");
  S.busy = true;
  try{
    if (m === "login"){
      const r = await sb.auth.signInWithPassword({email, password:pass}); if (r.error) throw r.error;
      S.authMsg = "";
    } else if (m === "signup"){
      const r = await sb.auth.signUp({email, password:pass, options:{data:{name}, emailRedirectTo:siteUrl()}}); if (r.error) throw r.error;
      if (r.data && r.data.session){ S.authMsg = ""; toast("Conta criada!"); }
      else { S.authMode = "login"; S.authMsg = "Conta criada. Confirme seu e-mail para entrar."; }
    } else if (m === "forgot"){
      const r = await sb.auth.resetPasswordForEmail(email, {redirectTo:siteUrl()}); if (r.error) throw r.error;
      S.authMode = "login"; S.authMsg = "Se esse e-mail tiver conta, enviamos um link para criar uma nova senha.";
    } else {
      const r = await sb.auth.updateUser({password:pass}); if (r.error) throw r.error;
      S.recovery = false; S.authMode = "login"; S.authMsg = ""; toast("Senha atualizada.");
      try{ history.replaceState(null, "", location.pathname + location.search); }catch(e){}
    }
  }catch(e){ S.authMsg = authErr(e); }
  S.busy = false; render();
}
async function logout(){
  if (S.busy || !sb) return; S.busy = true;
  try{ await sb.auth.signOut(); }catch(e){}
  S.busy = false; applyUser(null); await onUserChange(); go("home");
}
async function doDelete(id){
  const w = S.works.find(x => x.id === id && x.authorId === S.me.id); if (!w || S.busy) return;
  S.busy = true;
  try{
    const ok = await removeWork(w);
    S.favs.delete(id); ls.set("oboro:favs", Array.from(S.favs));
    S.confirmDel = false; S.dashOpen = null;
    toast(ok ? "HQ excluída." : "HQ excluída. Alguns arquivos serão limpos depois.");
  }catch(e){ toast("Não foi possível excluir."); }
  S.busy = false; render();
}

/* ---------- eventos ---------- */
const ACT = {
  tab:t => go(t.dataset.tab),
  back:() => uiBack(),
  open:t => openWork(t.dataset.id),
  genre:t => { S.genre = t.dataset.g || ""; render(); },
  retry:() => { S.loadErr = false; loadAll(); render(); },
  reload:() => location.reload(),
  dash:() => { if (!S.user) return askLogin("Entre para ver seu dashboard."); go("dash", {push:true}); },
  saved:() => go("saved", {push:true}),
  plus:() => { if (!S.user) return askLogin("Entre para ver o OBORO+."); go("plus", {push:true}); loadTx(); },
  fav:t => toggleFav(t.dataset.id),
  like:t => toggleLike(t.dataset.id),
  cmdel:t => delComment(t.dataset.id, t.dataset.cid),
  author:t => {
    const w = findWork(t.dataset.id); if (!w) return;
    if (isMine(w)) return go("profile");
    S.authorId = w.authorId || null; S.authorName = w.authorName; go("author", {push:true});
  },
  manage:t => { S.dashOpen = t.dataset.id; go("dash", {push:true}); },
  read:t => openReader(t.dataset.id, Number(t.dataset.ci) || 0),
  rclose:() => closeReader(),
  rnext:() => rstep(1), rprev:() => rstep(-1),
  rch:t => { if (S.reader) openReader(S.reader.wid, S.reader.ci + Number(t.dataset.d)); },
  authmode:t => { S.authMode = t.dataset.m; S.authMsg = ""; render(); },
  editprof:t => { S.editProfile = t.dataset.v === "1"; render(); },
  theme:() => { S.theme = S.theme === "dark" ? "light" : "dark"; ls.set("oboro:theme", S.theme); render(); },
  logout:() => logout(),
  daily:() => claimDaily(), buyplus:() => buyPlus(),
  publish:() => startPublish("work"),
  newchapter:t => startPublish("chapter", {workId:t.dataset.id}),
  addpages:t => { const w = S.works.find(x => x.id === t.dataset.id), c = w && w.chapters[Number(t.dataset.ci)]; if (c) startPublish("pages", {workId:w.id, chId:c.id}); },
  pgdel:t => { const p = S.pub; if (!p) return; const [x] = p.pages.splice(Number(t.dataset.i), 1); if (x) URL.revokeObjectURL(x.url); render(); },
  pgmv:t => { const p = S.pub; if (!p) return; const i = Number(t.dataset.i), j = i + Number(t.dataset.d); if (j < 0 || j >= p.pages.length) return; [p.pages[i], p.pages[j]] = [p.pages[j], p.pages[i]]; render(); },
  pubgo:() => doPublish(),
  pubcancel:() => { if (S.busy) return; revokePub(); S.pub = null; uiBack(); },
  mopen:t => { S.dashOpen = S.dashOpen === t.dataset.id ? null : t.dataset.id; S.confirmDel = false; render(); },
  delask:t => { S.confirmDel = t.dataset.id; render(); },
  delno:() => { S.confirmDel = false; render(); },
  delyes:t => doDelete(t.dataset.id)
};
document.addEventListener("click", e => {
  const t = e.target.closest("[data-act]"); if (!t) return;
  const f = ACT[t.dataset.act]; if (f){ S.lastFocus = t; f(t, e); }
});
document.addEventListener("submit", e => {
  const f = e.target.closest("form[data-form]"); if (!f) return;
  e.preventDefault();
  const k = f.dataset.form;
  if (k === "auth") submitAuth();
  else if (k === "profile") saveProfile();
  else if (k === "comment") postComment(f.dataset.id);
  else if (k === "rename"){ const i = f.querySelector("input"); renameWork(f.dataset.id, i ? i.value : ""); }
});
document.addEventListener("input", e => {
  const t = e.target;
  if (t.id === "q"){ S.q = t.value; const r = $("#results"); if (r) r.innerHTML = resultsHtml(); }
  else if (t.dataset && t.dataset.k && S.pub) S.pub[t.dataset.k] = t.value;
});
document.addEventListener("change", e => {
  const t = e.target;
  if (t.dataset && t.dataset.file){ const files = Array.from(t.files || []); t.value = ""; addFiles(t.dataset.file, files); }
});
document.addEventListener("keydown", e => {
  if (!S.reader) return;
  if (e.key === "Escape") closeReader();
  else if (e.key === "ArrowRight") rstep(findWork(S.reader.wid).mode === "rtl" ? -1 : 1);
  else if (e.key === "ArrowLeft") rstep(findWork(S.reader.wid).mode === "rtl" ? 1 : -1);
});
// capa ou página que não carregou: troca pelo marcador de posição
document.addEventListener("error", e => {
  const i = e.target;
  if (i && i.tagName === "IMG" && i.closest && i.closest(".cover")){
    const c = i.closest(".cover"); c.classList.add("ph"); i.remove();
  }
}, true);
window.addEventListener("popstate", () => {
  S.hd = Math.max(0, (S.hd || 0) - 1);
  if (S.skipPop){ S.skipPop = false; return; }
  if (S.reader) hideReader();
  else if (S.prev.length) back();
});

/* ---------- início ---------- */
async function init(){
  S.tab = "home"; S.hd = 0; S.skipPop = false;
  S.theme = ls.get("oboro:theme", "light") === "dark" ? "dark" : "light";
  render();
  if (!sb){ S.loadErr = true; render(); return; }
  sb.auth.onAuthStateChange((ev, session) => {
    if (ev === "INITIAL_SESSION") return;
    const before = S.me.id;
    if (ev === "PASSWORD_RECOVERY"){ S.recovery = true; S.authMode = "recovery"; }
    applyUser(session && session.user);
    // não chamar o Supabase direto dentro deste callback
    setTimeout(() => {
      if (S.me.id !== before) onUserChange();
      else if (ev === "PASSWORD_RECOVERY"){ go("profile"); }
    }, 0);
  });
  try{ const s = await sb.auth.getSession(); applyUser(s.data && s.data.session && s.data.session.user); }catch(e){}
  if (/type=recovery/.test(location.hash)){ S.recovery = true; S.authMode = "recovery"; go("profile"); }
  await loadAll();
  reconcile();
  render();
}
init();
