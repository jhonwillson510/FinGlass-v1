(() => {
"use strict";
const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
const DB_NAME = "finglass_db_v1", DB_VERSION = 1;
const DEFAULT_CATEGORIES = {
  expense:["Makanan","Transportasi","Belanja","Tagihan","Kesehatan","Hiburan","Pendidikan","Keluarga","Rumah tangga","Lainnya"],
  income:["Gaji","Bonus","Freelance","Bisnis","Investasi","Hadiah","Penjualan","Lainnya"]
};
const ACCOUNT_TYPES = ["Bank konvensional","E-wallet","Cash","Tabungan"];
const ICONS = {"Bank konvensional":"landmark","E-wallet":"smartphone","Cash":"banknote","Tabungan":"piggy-bank"};
const state = {db:null, data:{accounts:[],transactions:[],categories:structuredClone(DEFAULT_CATEGORIES),settings:{theme:"dark",sound:true,privacy:false}}, view:"home", filter:"all", reportDate:new Date(), modalType:"", editingId:null, pendingInstall:null, hideBalance:false};
const money = n => new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(n)||0);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)+Math.random().toString(36).slice(2));
const dateLocal = d => {const x=new Date(d);return new Date(x.getTime()-x.getTimezoneOffset()*60000).toISOString().slice(0,16)};
const fmtDate = d => new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}).format(new Date(d));
const monthKey = d => {const x=new Date(d);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}`};
const safeText = s => String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,DB_VERSION);req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains("kv"))db.createObjectStore("kv");};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function dbGet(key){return new Promise((resolve,reject)=>{const r=state.db.transaction("kv","readonly").objectStore("kv").get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function dbPut(key,value){return new Promise((resolve,reject)=>{const tx=state.db.transaction("kv","readwrite");tx.objectStore("kv").put(value,key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}
async function persist(){await dbPut("data",state.data);}
async function init(){
  try{state.db=await openDB();const saved=await dbGet("data");if(saved&&typeof saved==="object"){state.data={...state.data,...saved,settings:{...state.data.settings,...(saved.settings||{})},categories:{...DEFAULT_CATEGORIES,...(saved.categories||{})}};}else{state.data.accounts=[{id:uid(),name:"Cash",type:"Cash",balance:0}];await persist();}}
  catch(err){console.error(err);toast("Penyimpanan tidak tersedia. Coba browser lain.");}
  applyTheme();bindEvents();renderAll();setToday();registerSW();lucideRefresh();
}
function applyTheme(){let t=state.data.settings.theme||"dark";if(t==="system")t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";document.documentElement.dataset.theme=t;$("#themeSelect").value=state.data.settings.theme||"dark";$("#soundToggle").checked=state.data.settings.sound!==false;$("#privacyToggle").checked=!!state.data.settings.privacy;state.hideBalance=!!state.data.settings.privacy;}
function setToday(){$("#todayLabel").textContent=new Intl.DateTimeFormat("id-ID",{weekday:"long",day:"numeric",month:"long"}).format(new Date()).toUpperCase();}
function sound(kind="tap"){if(!state.data.settings.sound)return;try{const ctx=new (window.AudioContext||window.webkitAudioContext)();const osc=ctx.createOscillator(),gain=ctx.createGain();osc.connect(gain);gain.connect(ctx.destination);const now=ctx.currentTime;osc.type="sine";const f=kind==="success"?660:kind==="delete"?240:kind==="error"?180:440;osc.frequency.setValueAtTime(f,now);osc.frequency.exponentialRampToValueAtTime(f*(kind==="success"?1.25:.88),now+.09);gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.055,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+.14);osc.start(now);osc.stop(now+.15);osc.onended=()=>ctx.close();}catch(e){}}
let toastTimer;
function toast(msg){const el=$("#toast");el.textContent=msg;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2400);}
function lucideRefresh(){if(window.lucide)window.lucide.createIcons();}
function totalBalance(){return state.data.accounts.reduce((s,a)=>s+Number(a.balance||0),0);}
function getAccount(id){return state.data.accounts.find(a=>a.id===id);}
function getTx(id){return state.data.transactions.find(t=>t.id===id);}
function txIcon(t){if(t.type==="transfer")return "arrow-left-right";const map={"Makanan":"utensils","Transportasi":"car","Belanja":"shopping-bag","Tagihan":"receipt","Kesehatan":"heart-pulse","Hiburan":"clapperboard","Pendidikan":"book-open","Keluarga":"users","Gaji":"briefcase-business","Bonus":"gift","Investasi":"chart-no-axes-combined"};return map[t.category]|| (t.type==="income"?"arrow-down-left":"wallet");}
function txLabel(t){if(t.type==="transfer")return `Transfer ${safeText(getAccount(t.fromAccountId)?.name||"Akun")} → ${safeText(getAccount(t.toAccountId)?.name||"Akun")}`;return safeText(t.category||"Transaksi");}
function amountText(t){return `${t.type==="income"?"+":t.type==="expense"?"−":""}${money(t.amount)}`;}
function renderAll(){renderHome();renderTransactions();renderAccounts();renderReports();lucideRefresh();}
function balanceDisplay(n){return state.hideBalance?"••••••":money(n);}
function renderHome(){
  $("#totalBalance").textContent=balanceDisplay(totalBalance());
  const m=monthKey(new Date()),tx=state.data.transactions.filter(t=>monthKey(t.date)===m);
  $("#monthIncome").textContent=balanceDisplay(tx.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0));
  $("#monthExpense").textContent=balanceDisplay(tx.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0));
  $("#toggleBalance").innerHTML=state.hideBalance?'<i data-lucide="eye-off"></i>':'<i data-lucide="eye"></i>';
  const accounts=state.data.accounts.slice(0,4);
  $("#homeAccounts").innerHTML=accounts.length?accounts.map(a=>`<article class="account-mini"><div class="account-icon"><i data-lucide="${ICONS[a.type]||"wallet"}"></i></div><p class="name">${safeText(a.name)}</p><strong>${balanceDisplay(a.balance)}</strong></article>`).join(""):`<div class="empty-state">Belum ada akun. Tambahkan akun pertamamu.</div>`;
  const recent=[...state.data.transactions].sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,5);
  $("#recentTransactions").innerHTML=recent.length?recent.map(txRow).join(""):empty("Belum ada transaksi","Catatan keuanganmu akan muncul di sini.");
  $("#accountTotal").textContent=balanceDisplay(totalBalance());
}
function empty(title,desc){return `<div class="empty-state"><i data-lucide="inbox"></i><strong>${title}</strong><div>${desc}</div></div>`;}
function txRow(t){const meta=t.type==="transfer"?"Transfer antar akun":`${safeText(getAccount(t.accountId)?.name||"Akun dihapus")} · ${fmtDate(t.date)}`;return `<div class="tx-row" data-tx="${t.id}"><div class="tx-icon"><i data-lucide="${txIcon(t)}"></i></div><div class="tx-copy"><strong>${txLabel(t)}</strong><span>${meta}${t.note?` · ${safeText(t.note)}`:""}</span></div><div class="tx-amount ${t.type==="income"?"positive":t.type==="expense"?"negative":""}">${state.hideBalance?"••••":amountText(t)}</div><button class="mini-icon edit-tx" aria-label="Edit transaksi" data-id="${t.id}"><i data-lucide="ellipsis"></i></button></div>`;}
function renderTransactions(){let list=[...state.data.transactions].sort((a,b)=>new Date(b.date)-new Date(a.date));if(state.filter!=="all")list=list.filter(t=>t.type===state.filter);$("#allTransactions").innerHTML=list.length?list.map(txRow).join(""):empty("Belum ada transaksi","Coba ubah filter atau tambahkan transaksi baru.");}
function renderAccounts(){
  $("#accountList").innerHTML=state.data.accounts.length?state.data.accounts.map(a=>`<article class="account-card"><div class="account-icon"><i data-lucide="${ICONS[a.type]||"wallet"}"></i></div><div class="account-meta"><strong>${safeText(a.name)}</strong><small>${safeText(a.type)}</small></div><div class="acc-balance">${balanceDisplay(a.balance)}</div><div class="account-actions"><button class="mini-icon edit-account" data-id="${a.id}" aria-label="Edit akun"><i data-lucide="pencil"></i></button><button class="mini-icon adjust-account" data-id="${a.id}" aria-label="Koreksi saldo"><i data-lucide="sliders-horizontal"></i></button></div></article>`).join(""):empty("Belum ada akun","Tambahkan akun untuk mulai mencatat saldo.");
}
function renderReports(){
  const d=state.reportDate,m=monthKey(d),tx=state.data.transactions.filter(t=>monthKey(t.date)===m);
  $("#reportMonth").textContent=new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric"}).format(d);
  const inc=tx.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0),exp=tx.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0);
  $("#reportIncome").textContent=balanceDisplay(inc);$("#reportExpense").textContent=balanceDisplay(exp);$("#reportNet").textContent=balanceDisplay(inc-exp);
  const cats={};tx.filter(t=>t.type==="expense").forEach(t=>cats[t.category]=(cats[t.category]||0)+t.amount);
  const sorted=Object.entries(cats).sort((a,b)=>b[1]-a[1]),max=sorted[0]?.[1]||1;
  $("#categoryReport").innerHTML=sorted.length?sorted.map(([name,val])=>`<div class="category-line"><div class="category-line-head"><strong>${safeText(name)}</strong><span>${balanceDisplay(val)}</span></div><div class="bar-track"><div class="bar-fill" style="width:${Math.max(2,val/max*100)}%"></div></div></div>`).join(""):empty("Belum ada pengeluaran","Kategori akan muncul setelah ada transaksi.");
}
function showView(name){state.view=name;$$(".view").forEach(v=>v.classList.toggle("active",v.id===`view-${name}`));$$(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===name));renderAll();window.scrollTo({top:0,behavior:"smooth"});}
function openModal(title,eyebrow,html){$("#modalTitle").textContent=title;$("#modalEyebrow").textContent=eyebrow;$("#modalBody").innerHTML=html;$("#modalBackdrop").hidden=false;document.body.style.overflow="hidden";lucideRefresh();setTimeout(()=>$("#modalBody input, #modalBody select")?.focus(),100);}
function closeModal(){$("#modalBackdrop").hidden=true;document.body.style.overflow="";}
function accountOptions(selected=""){return state.data.accounts.map(a=>`<option value="${a.id}" ${a.id===selected?"selected":""}>${safeText(a.name)} · ${safeText(a.type)}</option>`).join("");}
function categoryOptions(type,selected=""){return (state.data.categories[type]||[]).map(c=>`<option ${c===selected?"selected":""} value="${safeText(c)}">${safeText(c)}</option>`).join("")+`<option value="__custom">+ Tambah kategori sendiri</option>`;}
function transactionForm(type="expense",tx=null){
  state.modalType="transaction";state.editingId=tx?.id||null;
  const selectedType=tx?.type||type;
  const date=tx?.date?dateLocal(tx.date):dateLocal(new Date());
  const amount=tx?.amount??"";
  const isTransfer=selectedType==="transfer";
  openModal(tx?"Edit transaksi":"Tambah transaksi","CATATAN KEUANGAN",`
    <form id="transactionForm" class="form-grid">
      <div class="type-switch"><button type="button" data-type="expense" class="${selectedType==="expense"?"selected":""}">Keluar</button><button type="button" data-type="income" class="${selectedType==="income"?"selected":""}">Masuk</button><button type="button" data-type="transfer" class="${isTransfer?"selected":""}">Transfer</button></div>
      <div class="form-field"><label for="txAmount">Nominal (Rp)</label><input id="txAmount" name="amount" type="number" inputmode="numeric" min="1" step="1" placeholder="Contoh: 25000" required value="${amount}"></div>
      <div class="form-field" id="categoryField" ${isTransfer?"hidden":""}><label for="txCategory">Kategori</label><select id="txCategory" name="category">${categoryOptions(selectedType==="income"?"income":"expense",tx?.category||"")}</select></div>
      <div class="form-field" id="accountField" ${isTransfer?"hidden":""}><label for="txAccount"> ${selectedType==="income"?"Uang masuk ke akun":"Uang keluar dari akun"}</label><select id="txAccount" name="accountId" required>${accountOptions(tx?.accountId)}</select></div>
      <div id="transferFields" class="form-grid" ${isTransfer?"":"hidden"}>
        <div class="form-field"><label for="fromAccount">Dari akun</label><select id="fromAccount" name="fromAccountId">${accountOptions(tx?.fromAccountId)}</select></div>
        <div class="form-field"><label for="toAccount">Ke akun</label><select id="toAccount" name="toAccountId">${accountOptions(tx?.toAccountId)}</select></div>
      </div>
      <div class="form-field"><label for="txDate">Tanggal dan waktu</label><input id="txDate" name="date" type="datetime-local" required value="${date}"></div>
      <div class="form-field"><label for="txNote">Catatan (opsional)</label><textarea id="txNote" name="note" placeholder="Contoh: makan siang setelah kerja">${safeText(tx?.note||"")}</textarea></div>
      <div class="form-actions"><button class="primary-btn" type="submit">${tx?"Simpan perubahan":"Simpan transaksi"}</button>${tx?'<button class="danger-btn" type="button" id="deleteTxBtn">Hapus transaksi</button>':""}</div>
      <p class="modal-note">Saldo akun akan diperbarui otomatis. Transfer tidak dihitung sebagai pemasukan atau pengeluaran.</p>
    </form>`);
  const form=$("#transactionForm");
  form.dataset.type=selectedType;
  $$("[data-type]",form).forEach(b=>b.addEventListener("click",()=>{sound();const old=Object.fromEntries(new FormData(form));transactionForm(b.dataset.type,tx?{...tx,...old,type:b.dataset.type,amount:Number(old.amount)||tx.amount}:null);}));
  $("#txCategory").addEventListener("change",e=>{if(e.target.value==="__custom")addCategory(selectedType==="income"?"income":"expense",tx);});
  form.addEventListener("submit",saveTransaction);
  $("#deleteTxBtn")?.addEventListener("click",()=>deleteTransaction(tx.id));
}
async function addCategory(type,tx){const name=prompt("Nama kategori baru:");if(!name||!name.trim()){$("#txCategory").value=tx?.category||"";return;}const clean=name.trim().slice(0,35);if(state.data.categories[type].some(c=>c.toLowerCase()===clean.toLowerCase())){toast("Kategori sudah ada.");return;}state.data.categories[type].push(clean);await persist();transactionForm(type,tx?{...tx,category:clean}:null);$("#txCategory").value=clean;}
function validateAmount(v){const n=Number(v);return Number.isSafeInteger(n)&&n>0?n:null;}
async function saveTransaction(e){
  e.preventDefault();const f=e.currentTarget,type=f.dataset.type,fd=new FormData(f),amount=validateAmount(fd.get("amount"));
  if(!amount){toast("Masukkan nominal rupiah yang valid.");sound("error");return;}
  const date=new Date(fd.get("date"));if(Number.isNaN(date.getTime())){toast("Tanggal transaksi tidak valid.");return;}
  let item={id:state.editingId||uid(),type,amount,date:date.toISOString(),note:String(fd.get("note")||"").trim().slice(0,180)};
  if(type==="transfer"){
    item.fromAccountId=fd.get("fromAccountId");item.toAccountId=fd.get("toAccountId");
    if(!item.fromAccountId||!item.toAccountId||item.fromAccountId===item.toAccountId){toast("Pilih dua akun yang berbeda.");return;}
  }else{
    item.category=fd.get("category");item.accountId=fd.get("accountId");
    if(!item.accountId||!getAccount(item.accountId)){toast("Pilih akun yang tersedia.");return;}
    if(item.category==="__custom"||!item.category){toast("Pilih kategori transaksi.");return;}
  }
  const old=state.editingId?getTx(state.editingId):null;
  if(old)applyBalance(old,1);
  if(type==="transfer"){
    if(!getAccount(item.fromAccountId)||!getAccount(item.toAccountId)){if(old)applyBalance(old,-1);toast("Akun transfer tidak ditemukan.");return;}
    const from=getAccount(item.fromAccountId),to=getAccount(item.toAccountId);
    if(from.balance<amount){if(old)applyBalance(old,-1);toast("Saldo akun asal tidak mencukupi.");return;}
  }else if(type==="expense"){
    if(getAccount(item.accountId).balance<amount){if(old)applyBalance(old,-1);toast("Saldo akun tidak mencukupi. Koreksi saldo atau pilih akun lain.");return;}
  }
  if(type==="expense")getAccount(item.accountId).balance-=amount;
  if(type==="income")getAccount(item.accountId).balance+=amount;
  if(type==="transfer"){getAccount(item.fromAccountId).balance-=amount;getAccount(item.toAccountId).balance+=amount;}
  if(old)state.data.transactions=state.data.transactions.filter(t=>t.id!==old.id);
  state.data.transactions.push(item);await persist();closeModal();renderAll();sound("success");toast(old?"Transaksi berhasil diperbarui.":"Transaksi berhasil disimpan.");
}
function applyBalance(t,sign){if(t.type==="expense"){const a=getAccount(t.accountId);if(a)a.balance+=sign*t.amount;}else if(t.type==="income"){const a=getAccount(t.accountId);if(a)a.balance-=sign*t.amount;}else if(t.type==="transfer"){const a=getAccount(t.fromAccountId),b=getAccount(t.toAccountId);if(a)a.balance+=sign*t.amount;if(b)b.balance-=sign*t.amount;}}
async function deleteTransaction(id){const t=getTx(id);if(!t)return;if(!confirm("Hapus transaksi ini? Saldo akun akan dikembalikan sesuai catatan transaksi."))return;applyBalance(t,1);state.data.transactions=state.data.transactions.filter(x=>x.id!==id);await persist();closeModal();renderAll();sound("delete");toast("Transaksi dihapus dan saldo diperbarui.");}
function accountForm(a=null){openModal(a?"Edit akun":"Tambah akun","AKUN KEUANGAN",`<form id="accountForm" class="form-grid"><div class="form-field"><label>Nama akun</label><input name="name" maxlength="35" required placeholder="Contoh: BCA Utama" value="${safeText(a?.name||"")}"></div><div class="form-field"><label>Jenis akun</label><select name="type">${ACCOUNT_TYPES.map(t=>`<option ${a?.type===t?"selected":""}>${t}</option>`).join("")}</select></div>${a?'<p class="modal-note">Untuk mengubah saldo, gunakan menu koreksi saldo. Saldo transaksi sebelumnya tetap tercatat.</p>':'<div class="form-field"><label>Saldo awal (Rp)</label><input name="balance" type="number" min="0" step="1" inputmode="numeric" value="0" required></div>'}<div class="form-actions"><button class="primary-btn">Simpan akun</button>${a?'<button type="button" class="danger-btn" id="deleteAccountBtn">Hapus akun</button>':""}</div></form>`);
  $("#accountForm").addEventListener("submit",async e=>{e.preventDefault();const fd=new FormData(e.currentTarget),name=String(fd.get("name")).trim(),type=fd.get("type");if(!name){toast("Nama akun wajib diisi.");return;}if(a){a.name=name;a.type=type;}else state.data.accounts.push({id:uid(),name,type,balance:Number(fd.get("balance"))||0});await persist();closeModal();renderAll();sound("success");toast("Akun tersimpan.");});
  $("#deleteAccountBtn")?.addEventListener("click",()=>deleteAccount(a.id));
}
async function deleteAccount(id){const linked=state.data.transactions.some(t=>t.accountId===id||t.fromAccountId===id||t.toAccountId===id);if(linked){toast("Akun memiliki riwayat transaksi. Pindahkan/catat ulang transaksi sebelum menghapus.");return;}if(!confirm("Hapus akun ini?"))return;state.data.accounts=state.data.accounts.filter(a=>a.id!==id);await persist();closeModal();renderAll();sound("delete");toast("Akun dihapus.");}
function adjustAccount(id){const a=getAccount(id);if(!a)return;openModal("Koreksi saldo","PENYESUAIAN AKUN",`<form id="adjustForm" class="form-grid"><p class="modal-note">Sesuaikan saldo aplikasi dengan saldo sebenarnya. Penyesuaian ini tidak dihitung sebagai pemasukan atau pengeluaran.</p><div class="form-field"><label>Akun</label><input value="${safeText(a.name)} · ${safeText(a.type)}" disabled></div><div class="form-field"><label>Saldo sebenarnya (Rp)</label><input name="balance" type="number" min="0" step="1" inputmode="numeric" value="${a.balance}" required></div><div class="form-actions"><button class="primary-btn">Simpan koreksi saldo</button></div></form>`);$("#adjustForm").addEventListener("submit",async e=>{e.preventDefault();const n=Number(new FormData(e.currentTarget).get("balance"));if(!Number.isSafeInteger(n)||n<0){toast("Saldo harus berupa angka rupiah yang valid.");return;}a.balance=n;await persist();closeModal();renderAll();sound("success");toast("Saldo berhasil disesuaikan.");});}
function categoryManager(){openModal("Kelola kategori","KATEGORI TRANSAKSI",`<div class="form-grid">${["expense","income"].map(type=>`<div class="form-field"><label>${type==="expense"?"Kategori pengeluaran":"Kategori pemasukan"}</label><div class="category-manage-list">${state.data.categories[type].map(c=>`<div class="tx-row"><div class="tx-copy"><strong>${safeText(c)}</strong></div><button class="mini-icon remove-category" data-type="${type}" data-name="${safeText(c)}" aria-label="Hapus kategori"><i data-lucide="x"></i></button></div>`).join("")}</div><button class="secondary-btn add-category" data-type="${type}"><i data-lucide="plus"></i> Tambah kategori</button></div>`).join("")}</div>`);$$(".add-category").forEach(b=>b.addEventListener("click",async()=>{const name=prompt("Nama kategori:");if(!name?.trim())return;const t=b.dataset.type,clean=name.trim().slice(0,35);if(state.data.categories[t].some(x=>x.toLowerCase()===clean.toLowerCase())){toast("Kategori sudah ada.");return;}state.data.categories[t].push(clean);await persist();categoryManager();}));$$(".remove-category").forEach(b=>b.addEventListener("click",async()=>{const t=b.dataset.type,n=b.dataset.name;if(state.data.transactions.some(x=>x.type===t&&x.category===n)){toast("Kategori sudah dipakai transaksi dan tidak bisa dihapus.");return;}state.data.categories[t]=state.data.categories[t].filter(x=>x!==n);await persist();categoryManager();}));}
function bindEvents(){
  $$(".nav-item").forEach(b=>b.addEventListener("click",()=>{sound();showView(b.dataset.view);}));
  $$("[data-go]").forEach(b=>b.addEventListener("click",()=>{sound();showView(b.dataset.go);}));
  $("#quickAdd").addEventListener("click",()=>{sound();if(!state.data.accounts.length){toast("Tambahkan akun terlebih dahulu.");showView("accounts");return;}transactionForm();});
  $("#closeModal").addEventListener("click",closeModal);$("#modalBackdrop").addEventListener("click",e=>{if(e.target.id==="modalBackdrop")closeModal();});
  $("#addAccountBtn").addEventListener("click",()=>{sound();accountForm();});
  $("#toggleBalance").addEventListener("click",()=>{state.hideBalance=!state.hideBalance;state.data.settings.privacy=state.hideBalance;persist();renderAll();sound();});
  $("#themeQuick").addEventListener("click",async()=>{state.data.settings.theme=document.documentElement.dataset.theme==="dark"?"light":"dark";await persist();applyTheme();renderAll();sound();});
  $("#themeSelect").addEventListener("change",async e=>{state.data.settings.theme=e.target.value;await persist();applyTheme();renderAll();sound();});
  $("#soundToggle").addEventListener("change",async e=>{state.data.settings.sound=e.target.checked;await persist();if(e.target.checked)sound("success");toast(e.target.checked?"Suara diaktifkan.":"Suara dimatikan.");});
  $("#privacyToggle").addEventListener("change",async e=>{state.data.settings.privacy=e.target.checked;state.hideBalance=e.target.checked;await persist();renderAll();sound();});
  $$(".filter-chip").forEach(b=>b.addEventListener("click",()=>{state.filter=b.dataset.filter;$$(".filter-chip").forEach(x=>x.classList.toggle("selected",x===b));renderTransactions();sound();}));
  $("#allTransactions").addEventListener("click",e=>{const b=e.target.closest(".edit-tx");if(b){const t=getTx(b.dataset.id);if(t)transactionForm(t.type,t);}});
  $("#recentTransactions").addEventListener("click",e=>{const b=e.target.closest(".edit-tx");if(b){const t=getTx(b.dataset.id);if(t)transactionForm(t.type,t);}});
  $("#accountList").addEventListener("click",e=>{const edit=e.target.closest(".edit-account"),adj=e.target.closest(".adjust-account");if(edit)accountForm(getAccount(edit.dataset.id));if(adj)adjustAccount(adj.dataset.id);});
  $("#prevMonth").addEventListener("click",()=>{state.reportDate.setMonth(state.reportDate.getMonth()-1);renderReports();sound();});
  $("#nextMonth").addEventListener("click",()=>{state.reportDate.setMonth(state.reportDate.getMonth()+1);renderReports();sound();});
  $("#exportBtn").addEventListener("click",exportBackup);$("#importBtn").addEventListener("click",()=>$("#restoreFile").click());$("#restoreFile").addEventListener("change",restoreBackup);
  $("#categoryManageBtn").addEventListener("click",categoryManager);
  $("#resetBtn").addEventListener("click",async()=>{if(!confirm("PERINGATAN: semua akun dan transaksi lokal akan dihapus permanen. Sudah membuat backup?"))return;if(!confirm("Yakin ingin menghapus seluruh data FinGlass di perangkat ini?"))return;state.data={accounts:[{id:uid(),name:"Cash",type:"Cash",balance:0}],transactions:[],categories:structuredClone(DEFAULT_CATEGORIES),settings:{theme:"dark",sound:true,privacy:false}};await persist();applyTheme();renderAll();sound("delete");toast("Data lokal telah direset.");});
  document.addEventListener("click",e=>{if(e.target.closest("button")){if(!e.target.closest(".nav-item,.nav-add,.filter-chip,.type-switch button,.icon-btn,.ghost-icon,.primary-btn,.secondary-btn,.danger-btn,.primary-small,.text-button,.setting-action,.mini-icon"))sound();}});
}
function exportBackup(){const payload={app:"FinGlass",version:1,exportedAt:new Date().toISOString(),data:state.data};const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`finglass-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(url);sound("success");toast("Backup berhasil dibuat.");}
async function restoreBackup(e){const file=e.target.files?.[0];e.target.value="";if(!file)return;try{const parsed=JSON.parse(await file.text()),d=parsed.data;if(parsed.app!=="FinGlass"||!d||!Array.isArray(d.accounts)||!Array.isArray(d.transactions)||!d.settings)throw new Error("Format backup tidak dikenali.");if(!confirm("Restore akan mengganti seluruh data FinGlass saat ini. Lanjutkan?"))return;const ids=new Set(d.accounts.map(a=>a.id));for(const t of d.transactions){if(!t.id||!["income","expense","transfer"].includes(t.type)||!Number.isSafeInteger(Number(t.amount))||Number(t.amount)<=0)throw new Error("Ada transaksi tidak valid di file backup.");if(t.type==="transfer"&&(!ids.has(t.fromAccountId)||!ids.has(t.toAccountId)))throw new Error("Referensi akun transfer tidak valid.");if(t.type!=="transfer"&&!ids.has(t.accountId))throw new Error("Referensi akun transaksi tidak valid.");}state.data={...state.data,...d,categories:{...DEFAULT_CATEGORIES,...d.categories},settings:{...state.data.settings,...d.settings}};await persist();applyTheme();renderAll();sound("success");toast("Backup berhasil dipulihkan.");}catch(err){console.error(err);toast("Gagal restore: "+err.message);sound("error");}}
async function registerSW(){if("serviceWorker"in navigator&&location.protocol!=="file:"){try{await navigator.serviceWorker.register("./sw.js");}catch(e){console.warn("Service worker gagal:",e);}}}
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();state.pendingInstall=e;$("#installBtn").hidden=false;});
$("#installBtn").addEventListener("click",async()=>{if(!state.pendingInstall)return;state.pendingInstall.prompt();await state.pendingInstall.userChoice;state.pendingInstall=null;$("#installBtn").hidden=true;});
window.addEventListener("appinstalled",()=>toast("FinGlass berhasil dipasang."));
window.addEventListener("online",()=>toast("Koneksi internet tersedia."));
window.addEventListener("offline",()=>toast("Mode offline: data tetap tersimpan di perangkat."));
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("#modalBackdrop").hidden)closeModal();});
init();
})();