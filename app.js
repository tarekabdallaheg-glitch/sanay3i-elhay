const CFG = window.SANAY3I_CONFIG;
const SERVICES = [
  ["كهربائي","⚡"],["سباك","🚿"],["نجار","🪚"],
  ["صيانة غسالات","🧺"],["صيانة تلاجات","🧊"],["صيانة تكييفات","❄️"]
];
const STATUS_AR = {
  new:"طلب جديد", awaiting_deposit:"بانتظار العربون", deposit_submitted:"العربون بانتظار التأكيد",
  confirmed:"مؤكد", on_the_way:"الفني في الطريق", in_progress:"الشغل شغال",
  awaiting_confirmation:"بانتظار تأكيد العميل", completed:"مكتمل بنجاح ✅", cancelled:"ملغي",
  pending:"بانتظار الاعتماد", approved:"معتمد ✅", rejected:"مرفوض", suspended:"موقوف مؤقتًا"
};
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = n => `${Number(n || 0).toLocaleString("ar-EG")} جنيه`;
const statusAr = s => STATUS_AR[s] || s || "-";
const stars = r => r ? "⭐".repeat(Math.round(Number(r))) + ` ${Number(r).toFixed(1)}` : "لسه مفيش تقييمات";

async function sb(path, opts = {}) {
  const r = await fetch(CFG.supabaseUrl + path, {
    ...opts,
    headers: {
      apikey: CFG.supabaseAnonKey,
      Authorization: "Bearer " + CFG.supabaseAnonKey,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(opts.headers || {})
    }
  });
  const text = await r.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch {}
  if (!r.ok) { const err = new Error((data && data.message) || ("HTTP " + r.status));
    err.code = data && data.code; err.status = r.status; throw err; }
  return data;
}
const rpc = (name, args) => sb("/rest/v1/rpc/" + name, { method: "POST", body: JSON.stringify(args) });
function validPhone(p) { return /^01[0-9]{9}$/.test(String(p || "").trim()); }
function result(el, ok, html) { el.innerHTML = `<div class="${ok ? "ok" : "err"}">${html}</div>`; }
function regError(e, roleAr, loginAr) {
  const m = String((e && e.message) || e || "");
  if ((e && e.code === "23505") || /duplicate|unique/i.test(m))
    return `الرقم ده مسجل ${roleAr} قبل كده. ادخل من «${loginAr}» تحت بنفس رقمك وكودك السري.`;
  if ((e && e.code === "23502") || /null value|not-null/i.test(m))
    return "في بيانات ناقصة. املأ الاسم ورقم الموبايل والكود السري وجرب تاني.";
  if ((e && (e.code === "42501" || e.status === 401 || e.status === 403)) || /permission denied|row-level security/i.test(m))
    return "التسجيل واقف مؤقتًا من عندنا، مش من بياناتك. جرّب بعد شوية، ولو استمر افتح تذكرة من فريق الدعم 💬";
  if (/failed to fetch|network/i.test(m))
    return "النت قطع أثناء التسجيل. اتأكد من الاتصال وجرّب تاني.";
  return "حصلت مشكلة في التسجيل، جرّب تاني أو افتح تذكرة من فريق الدعم 💬";
}
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

// ---------- Session: customer and craftsman are fully separate ----------
let session = null;
try { session = JSON.parse(sessionStorage.getItem("sanay3i_session") || "null"); } catch {}
function setSession(s) {
  session = s;
  if (s) sessionStorage.setItem("sanay3i_session", JSON.stringify(s));
  else sessionStorage.removeItem("sanay3i_session");
  renderNav();
}
function logout() { setSession(null); showTab("home"); }

const TABS = ["home","auth-customer","auth-craftsman","customer","craftsman"];
// Visitor intro (banner + services + trust + registration choice) exists only
// while logged out. Once a customer/craftsman is in, their dashboard alone
// shows; logout brings the intro back.
function applySessionView() {
  $("introHeader").classList.toggle("hidden", !!session);
  $("registerChoice").classList.toggle("hidden", !!session);
}
function showTab(tab) {
  // Dashboards are unreachable without the matching registration/login.
  if (tab === "customer" && (!session || session.role !== "customer")) tab = "auth-customer";
  if (tab === "craftsman" && (!session || session.role !== "craftsman")) tab = "auth-craftsman";
  // While logged in, the intro/registration screens never show above the dashboard.
  if (session && ["home","auth-customer","auth-craftsman"].includes(tab))
    tab = session.role === "customer" ? "customer" : "craftsman";
  applySessionView();
  TABS.forEach(t => $("tab-" + t).classList.toggle("hidden", t !== tab));
  document.querySelectorAll("#mainNav button").forEach(b =>
    b.classList.toggle("on", b.dataset.tab === tab && !b.dataset.scroll));
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function scrollToCard(id) {
  const el = $(id);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}
function renderNav() {
  const nav = $("mainNav");
  if (session && session.role === "customer") {
    nav.innerHTML = `
      <button data-tab="customer"><span>🧾</span>لوحتي</button>
      <button data-tab="customer" data-scroll="custOrderCard"><span>🔧</span>اطلب خدمة</button>
      <button data-tab="customer" data-scroll="custJobsCard"><span>📋</span>طلباتي</button>
      <button data-action="logout"><span>🚪</span>خروج</button>`;
  } else if (session && session.role === "craftsman") {
    nav.innerHTML = `
      <button data-tab="craftsman"><span>🛠️</span>لوحتي</button>
      <button data-tab="craftsman" data-scroll="craftJobsCard"><span>📋</span>طلباتي</button>
      <button data-action="logout"><span>🚪</span>خروج</button>`;
  } else {
    nav.innerHTML = `
      <button data-tab="home"><span>🏠</span>الرئيسية</button>
      <button data-tab="auth-customer"><span>🏠</span>سجل كعميل</button>
      <button data-tab="auth-craftsman"><span>🛠️</span>سجل كفني</button>`;
  }
  nav.querySelectorAll("button").forEach(b => b.onclick = () => {
    if (b.dataset.action === "logout") return logout();
    showTab(b.dataset.tab);
    if (b.dataset.scroll) setTimeout(() => scrollToCard(b.dataset.scroll), 60);
  });
  applySessionView();
}

// ---------- Services (visitor sees intro + services only) ----------
let selectedService = SERVICES[0][0];
$("services").innerHTML = SERVICES.map(([n, i]) =>
  `<button type="button" class="svc${n === selectedService ? " sel" : ""}" data-svc="${n}" aria-label="اختيار خدمة ${n}"><span aria-hidden="true">${i}</span>${n}</button>`).join("");
const svcOptions = SERVICES.map(([n]) => `<option>${n}</option>`).join("");
$("oService").innerHTML = svcOptions; $("cService").innerHTML = svcOptions;
document.querySelectorAll(".svc").forEach(el => el.onclick = () => {
  selectedService = el.dataset.svc;
  document.querySelectorAll(".svc").forEach(x => x.classList.toggle("sel", x === el));
  $("oService").value = selectedService;
  if (session && session.role === "customer") showTab("customer");
  else showTab("auth-customer");
});
$("chooseCustomer").onclick = () => showTab("auth-customer");
$("chooseCraftsman").onclick = () => showTab("auth-craftsman");

// ---------- Easy payment block ----------
$("payBox").innerHTML = `
  <b>الدفع في 3 خطوات بس:</b>
  <div style="display:grid;gap:10px;margin-top:10px">
    <div>1️⃣ المبلغ المطلوب دلوقتي: <b style="font-size:22px;color:var(--navy)">${CFG.depositEgp} جنيه</b> عربون معاينة (بيتحسب من الفاتورة)</div>
    <div>2️⃣ حوّله على محفظة المنصة الرسمية:
      <div class="row wallet-row" style="align-items:center;margin-top:6px">
        <b class="num" dir="ltr" style="font-size:clamp(20px,6vw,24px);letter-spacing:1px;color:var(--navy)">${CFG.walletNumber}</b>
        <button type="button" class="small" id="copyWallet" style="flex:none">📋 نسخ الرقم</button>
      </div>
    </div>
    <div>3️⃣ دوس «حوّلت» وارفع صورة التحويل واكتب رقم العملية بس 👇</div>
  </div>
  <p class="note" style="margin:10px 0 0">بعد ما الشغل يخلص وتأكد بنفسك، الباقي بيتحول على نفس الرقم وبنفس الطريقة. حالة دفعك بتظهر في لوحتك تحت «طلباتي ودفعاتي».</p>`;
$("copyWallet").onclick = async () => {
  try { await navigator.clipboard.writeText(CFG.walletNumber); $("copyWallet").textContent = "✅ اتنسخ"; }
  catch { $("copyWallet").textContent = CFG.walletNumber; }
  setTimeout(() => $("copyWallet").textContent = "📋 نسخ الرقم", 2000);
};

// Images are compressed before upload (payment proofs + verification docs).
function readProof(file, previewEl, maxW = 900, quality = 0.72) {
  return new Promise(resolve => {
    if (!file) return resolve(null);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxW / img.width);
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const url = c.toDataURL("image/jpeg", quality);
      if (previewEl) { previewEl.src = url; previewEl.classList.remove("hidden"); }
      resolve(url);
    };
    img.onerror = () => resolve(null);
    img.src = URL.createObjectURL(file);
  });
}
// Verification documents: ID stays readable, everything else lighter.
const readDoc = (file, previewEl) => readProof(file, previewEl, 1200, 0.78);
async function readWorkPhotos(input, previewBox) {
  const files = [...(input.files || [])].slice(0, 5);
  const urls = [];
  for (const f of files) { const u = await readProof(f, null, 900, 0.72); if (u) urls.push(u); }
  if (previewBox) previewBox.innerHTML = urls.map(u =>
    `<img src="${u}" style="width:100%;border-radius:12px" alt="شغل سابق">`).join("");
  return urls;
}
function verificationMissing(v) {
  const missing = [];
  if (!validPhone(v.whatsapp)) missing.push("رقم واتساب صح");
  if (!(v.years >= 0) || v.years === "" || v.years === null) missing.push("سنين الخبرة");
  if (!v.residence.trim()) missing.push("منطقة السكن");
  if (!v.coverage.trim()) missing.push("منطقة التغطية");
  if (!v.idFront) missing.push("صورة البطاقة (الوش)");
  if (!v.idBack) missing.push("صورة البطاقة (الضهر)");
  if (!v.personal) missing.push("الصورة الشخصية");
  if (!v.work.length) missing.push("صورة شغل سابق واحدة على الأقل");
  if (!v.declared) missing.push("الإقرار بصحة البيانات");
  return missing;
}
let orderProof = null;
$("oDepositProof").onchange = async () => {
  orderProof = await readProof($("oDepositProof").files[0], $("oProofPreview"));
};

// ---------- Customer registration / login / dashboard ----------
$("rcSubmit").onclick = async () => {
  const phone = $("rcPhone").value.trim(), code = $("rcCode").value.trim();
  if (!$("rcName").value.trim()) return result($("rcResult"), false, "اكتب اسمك الأول.");
  if (!validPhone(phone)) return result($("rcResult"), false, "رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01.");
  if (code.length < 4) return result($("rcResult"), false, "اختار كود سري 4 أرقام على الأقل واحفظه.");
  $("rcSubmit").disabled = true;
  try {
    await sb("/rest/v1/sanay3i_customers", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
      name: $("rcName").value.trim(), phone,
      address: $("rcAddress").value.trim() || null,
      secret_code_hash: await sha256Hex(code)
    })});
    setSession({ role: "customer", phone, code, name: $("rcName").value.trim() });
    await loadCustomer();
    showTab("customer");
  } catch (e) {
    result($("rcResult"), false, regError(e, "كعميل", "عندي حساب عميل"));
  } finally { $("rcSubmit").disabled = false; }
};
$("lcSubmit").onclick = async () => {
  const phone = $("lcPhone").value.trim(), code = $("lcCode").value.trim();
  if (!validPhone(phone) || code.length < 4)
    return result($("lcResult"), false, "اكتب رقم موبايلك والكود السري صح.");
  try {
    const st = await rpc("sanay3i_customer_state", { p_phone: phone, p_code: code });
    if (st && !st.profile && st.customer) st.profile = st.customer;
    if (!st || !st.profile) return result($("lcResult"), false, "الرقم أو الكود غلط، أو لسه ما سجلتش كعميل.");
    setSession({ role: "customer", phone, code, name: st.profile.name });
    renderCustomer(st);
    showTab("customer");
  } catch { result($("lcResult"), false, "مش قادرين ندخّلك دلوقتي، جرّب تاني."); }
};
$("custLogout").onclick = logout;

async function loadPros() {
  try {
    const rows = await sb("/rest/v1/sanay3i_public_craftsmen?select=*&order=rating.desc.nullslast");
    $("pros").innerHTML = rows.length ? rows.map(p => `
      <div class="pro">
        ${p.personal_photo ? `<img src="${p.personal_photo}" alt="صورة ${esc(p.name)}" style="width:64px;height:64px;border-radius:50%;object-fit:cover;flex:none">`
                           : `<div class="avatar">${esc((p.name || "ف").trim()[0] || "ف")}</div>`}
        <div style="flex:1"><b>${esc(p.name)}</b> <span class="badge">✓ موثق</span>
          <div class="meta">${esc(p.service)} • ${esc(p.coverage_area || p.area)}${p.experience_years != null ? ` • خبرة ${p.experience_years} سنة` : ""}<br>
          ${stars(p.rating)}${p.ratings_count ? ` (${p.ratings_count} تقييم)` : ""} • معاينة ${p.inspection_price} جنيه • ${p.jobs_done || 0} شغلانة مكتملة</div>
          ${(p.public_work_photos || []).length ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px">${p.public_work_photos.map(u => `<img src="${u}" alt="شغل سابق" style="width:100%;height:72px;object-fit:cover;border-radius:10px">`).join("")}</div>` : ""}
          ${(p.reviews || []).filter(r => r.comment).slice(0,2).map(r => `<div class="meta" style="margin-top:6px">⭐ ${r.rating} — «${esc(r.comment)}»</div>`).join("")}
        </div>
        <button type="button" class="small pro-action" aria-label="اطلب الآن خدمة ${esc(p.service)} من ${esc(p.name)}" onclick="orderService('${esc(p.service)}')">اطلب الآن</button></div>`).join("")
      : `<p class="note">لسه بنعتمد أول فنيين في زهراء المعادي. اطلب خدمتك دلوقتي ودعم العميل هيتابع معاك أول ما يتوفر فني موثق لخدمتك.</p>`;
  } catch {
    $("pros").innerHTML = `<p class="note">قائمة الفنيين بتتجهز دلوقتي. اطلب خدمتك ودعم العميل هيتابع معاك.</p>`;
  }
}
window.orderService = s => { $("oService").value = s; showTab("customer"); };

function payState(j) {
  return j.status === "completed" ? "مدفوع ومكتمل ✅"
    : j.final_approved ? "الباقي معتمد ✅"
    : j.final_ref ? "بانتظار تأكيد تحويل الباقي ⏳"
    : j.deposit_approved ? "العربون معتمد ✅"
    : j.deposit_ref ? "بانتظار تأكيد العربون ⏳"
    : `مستني عربون ${CFG.depositEgp} جنيه`;
}
function renderCustomer(st) {
  const jobs = st.jobs || [];
  $("custHello").textContent = `أهلًا ${st.profile.name} — لوحة العميل`;
  if (st.profile.address && !$("oAddress").value) $("oAddress").value = st.profile.address;
  const open = jobs.filter(j => !["completed","cancelled"].includes(j.status)).length;
  const paid = jobs.reduce((s, j) =>
    s + (j.deposit_approved ? Number(j.deposit_egp || CFG.depositEgp) : 0)
      + (j.final_approved ? Math.max(Number(j.quote_egp || 0) - Number(j.deposit_egp || CFG.depositEgp), 0) : 0), 0);
  $("custStats").innerHTML = `
    <div class="stat">طلبات شغالة<span>${open}</span></div>
    <div class="stat">دفعات معتمدة<span>${money(paid)}</span></div>`;
  $("custJobs").innerHTML = jobs.length ? jobs.map(j => `
    <div class="pro"><div style="flex:1">
      <b>${esc(j.service)}</b> <span class="badge">${esc(statusAr(j.status))}</span>
      <div class="meta">
        ${j.craftsman_name ? `الفني: ${esc(j.craftsman_name)}<br>` : "لسه بنسند فني موثق لطلبك<br>"}
        ${esc(j.description || "")}<br>
        حالة الدفع: ${payState(j)}
        ${j.quote_egp ? `<br>عرض السعر المعتمد: <b>${money(j.quote_egp)}</b> — الباقي بعد العربون: <b>${money(Math.max(j.quote_egp - CFG.depositEgp, 0))}</b>` : ""}
        <br><small>${new Date(j.created_at).toLocaleString("ar-EG")}</small>
      </div>
      ${!j.deposit_approved && j.status !== "cancelled" ? `
      <div style="margin-top:10px">
        <label for="ref-deposit-${j.id}">رقم عملية العربون (${CFG.depositEgp} جنيه على ${CFG.walletNumber})</label>
        <input id="ref-deposit-${j.id}" placeholder="رقم العملية">
        <label for="proof-deposit-${j.id}">📸 صورة إثبات التحويل</label>
        <input id="proof-deposit-${j.id}" type="file" accept="image/*">
        <button type="button" class="small" style="margin-top:10px" onclick="submitPayment('${j.id}','deposit')">حوّلت العربون</button>
      </div>` : ""}
      ${(j.before_photo || j.after_photo) ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">
        ${j.before_photo ? `<figure style="margin:0"><img src="${j.before_photo}" alt="قبل الشغل" style="width:100%;border-radius:12px"><figcaption class="meta">قبل الشغل</figcaption></figure>` : ""}
        ${j.after_photo ? `<figure style="margin:0"><img src="${j.after_photo}" alt="بعد الشغل" style="width:100%;border-radius:12px"><figcaption class="meta">بعد الشغل</figcaption></figure>` : ""}
      </div>` : ""}
      ${j.status === "awaiting_confirmation" ? `
      <div style="margin-top:12px">
        <button type="button" onclick="customerJobAction('${j.id}','confirm_done')">✅ أكد إن الشغل خلص</button>
        <p class="note">بعد التأكيد حوّل الباقي وقيّم الفني. لو الشغل لسه ما خلصش، افتح تذكرة دعم وما تأكدش.</p>
      </div>` : ""}
      ${["new","awaiting_deposit","deposit_submitted","confirmed","on_the_way"].includes(j.status) ? `
      <button type="button" class="ghost small" style="margin-top:10px" onclick="customerJobAction('${j.id}','cancel')">إلغاء الطلب</button>` : ""}
      ${j.status === "cancelled" && j.refund_status === "pending" ? `<div class="meta" style="margin-top:8px">استرجاع العربون: بانتظار قرار الإدارة ⏳</div>` : ""}
      ${j.status === "cancelled" && j.refund_status === "refunded" ? `<div class="meta" style="margin-top:8px">استرجاع العربون: اتعتمد ✅</div>` : ""}
      ${j.status === "completed" && j.final_approved && !j.rating ? `
      <div style="margin-top:12px">
        <b>قيّم الفني ⭐</b>
        <div class="row" style="margin-top:8px" role="radiogroup" aria-label="تقييم بالنجوم">
          ${[1,2,3,4,5].map(n => `<button type="button" class="ghost small" style="flex:1" onclick="pickStars('${j.id}',${n})" id="star-${j.id}-${n}">${n} ⭐</button>`).join("")}
        </div>
        <label for="rate-comment-${j.id}">تعليقك (اختياري)</label>
        <input id="rate-comment-${j.id}" placeholder="الشغل كان عامل إزاي؟">
        <button type="button" class="small" style="margin-top:10px" onclick="submitRating('${j.id}')">إرسال التقييم</button>
      </div>` : ""}
      ${j.rating ? `<div class="meta" style="margin-top:8px">تقييمك للفني: ${stars(j.rating)}${j.rating_comment ? ` — «${esc(j.rating_comment)}»` : ""}</div>` : ""}
      ${j.quote_egp && j.deposit_approved && !j.final_approved && j.status !== "cancelled" ? `
      <div style="margin-top:10px">
        <label for="ref-final-${j.id}">رقم عملية الباقي (${money(Math.max(j.quote_egp - CFG.depositEgp, 0))} على ${CFG.walletNumber})</label>
        <input id="ref-final-${j.id}" placeholder="رقم العملية">
        <label for="proof-final-${j.id}">📸 صورة إثبات التحويل</label>
        <input id="proof-final-${j.id}" type="file" accept="image/*">
        <button type="button" class="small" style="margin-top:10px" onclick="submitPayment('${j.id}','final')">حوّلت الباقي</button>
      </div>` : ""}
    </div></div>`).join("")
    : `<p class="note">مفيش طلبات لسه. اطلب خدمتك من فوق ودعم العميل هيتابع معاك.</p>`;
  $("custMsgs").innerHTML = (st.messages || []).map(m =>
    `<div class="msg bot">${esc(m.body)}<br><small>${new Date(m.created_at).toLocaleString("ar-EG")}</small></div>`).join("")
    || `<p class="note">مفيش رسائل لسه.</p>`;
  loadPros();
}
async function loadCustomer() {
  const st = await rpc("sanay3i_customer_state", { p_phone: session.phone, p_code: session.code });
  if (st && !st.profile && st.customer) st.profile = st.customer;
  if (!st || !st.profile) { logout(); return; }
  renderCustomer(st);
}
window.submitPayment = async (jobId, kind) => {
  const ref = ($(`ref-${kind}-${jobId}`).value || "").trim();
  if (!ref) return alert("اكتب رقم العملية الأول.");
  if (!$(`proof-${kind}-${jobId}`).files[0]) return alert("ارفع صورة إثبات التحويل الأول، التأكيد مش بيتم من غيرها.");
  const proof = await readProof($(`proof-${kind}-${jobId}`).files[0], null);
  try {
    await rpc("sanay3i_submit_payment", {
      p_phone: session.phone, p_code: session.code, p_job: jobId,
      p_kind: kind, p_ref: ref, p_proof: proof
    });
    await loadCustomer();
  } catch { alert("حصلت مشكلة في تسجيل التحويل، جرّب تاني."); }
};

window.customerJobAction = async (jobId, action) => {
  let reason = null;
  if (action === "cancel") {
    reason = prompt("سبب الإلغاء (اختياري):") ?? null;
    if (!confirm("متأكد إنك عايز تلغي الطلب؟")) return;
  }
  try {
    await rpc("sanay3i_customer_job_action", {
      p_phone: session.phone, p_code: session.code, p_job: jobId,
      p_action: action, p_reason: reason
    });
    await loadCustomer();
  } catch (e) {
    alert(String(e.message || "").includes("cannot cancel")
      ? "مش هينفع الإلغاء بعد بدء الشغل. افتح تذكرة دعم وهنراجع معاك."
      : "حصلت مشكلة، جرّب تاني أو افتح تذكرة دعم.");
  }
};
const pickedStars = {};
window.pickStars = (jobId, n) => {
  pickedStars[jobId] = n;
  [1,2,3,4,5].forEach(i => { const b = $(`star-${jobId}-${i}`);
    if (b) b.style.outline = i <= n ? "3px solid var(--amber)" : ""; });
};
window.submitRating = async jobId => {
  const n = pickedStars[jobId];
  if (!n) return alert("اختار عدد النجوم الأول.");
  try {
    await rpc("sanay3i_rate_job", {
      p_phone: session.phone, p_code: session.code, p_job: jobId,
      p_rating: n, p_comment: ($(`rate-comment-${jobId}`).value || "").trim()
    });
    await loadCustomer();
  } catch { alert("التقييم ما اتسجلش: لازم الشغلانة تكون مكتملة ومدفوعة، والتقييم مرة واحدة بس."); }
};

$("oSubmit").onclick = async () => {
  if (!session || session.role !== "customer") return showTab("auth-customer");
  if (!$("oAddress").value.trim()) return result($("oResult"), false, "اكتب العنوان في زهراء المعادي الأول.");
  if (!$("oDesc").value.trim()) return result($("oResult"), false, "اكتب وصف العطل الأول عشان الفني ييجي جاهز.");
  if ($("oDepositRef").value.trim() && !orderProof)
    return result($("oResult"), false, "ارفع صورة إثبات التحويل مع رقم العملية، التأكيد مش بيتم من غيرها.");
  $("oSubmit").disabled = true;
  try {
    const job = await rpc("sanay3i_create_job", {
      p_phone: session.phone, p_code: session.code,
      p_service: $("oService").value, p_address: $("oAddress").value.trim(),
      p_description: $("oDesc").value.trim(), p_preferred_time: $("oTime").value.trim()
    });
    const ref = $("oDepositRef").value.trim();
    if (ref) {
      await rpc("sanay3i_submit_payment", {
        p_phone: session.phone, p_code: session.code, p_job: job.id,
        p_kind: "deposit", p_ref: ref, p_proof: orderProof
      });
    }
    result($("oResult"), true,
      `✅ طلبك اتسجل ودعم العميل هيتابع معاك.<br>
       حالة الدفع: ${ref ? "بانتظار التأكيد ⏳ — بنراجع الصورة والمبلغ ورقم العملية" : `لسه مستنيين عربون ${CFG.depositEgp} جنيه على ${CFG.walletNumber}`}<br>
       طلبك ظاهر تحت في «طلباتي ودفعاتي».`);
    orderProof = null; $("oDepositRef").value = ""; $("oProofPreview").classList.add("hidden");
    await loadCustomer();
  } catch {
    result($("oResult"), false, "حصلت مشكلة في تسجيل الطلب، جرّب تاني أو افتح تذكرة من فريق الدعم 💬");
  } finally { $("oSubmit").disabled = false; }
};

// ---------- Craftsman registration / login / dashboard ----------
const craftDocs = { idFront: null, idBack: null, personal: null, work: [] };
$("cIdFront").onchange = async () => { craftDocs.idFront = await readDoc($("cIdFront").files[0], $("cIdFrontPreview")); };
$("cIdBack").onchange = async () => { craftDocs.idBack = await readDoc($("cIdBack").files[0], $("cIdBackPreview")); };
$("cPersonal").onchange = async () => { craftDocs.personal = await readProof($("cPersonal").files[0], $("cPersonalPreview"), 800, 0.75); };
$("cWork").onchange = async () => { craftDocs.work = await readWorkPhotos($("cWork"), $("cWorkPreview")); };

$("cSubmit").onclick = async () => {
  const phone = $("cPhone").value.trim(), code = $("cCode").value.trim();
  if (!$("cName").value.trim()) return result($("cResult"), false, "اكتب اسمك بالكامل الأول.");
  if (!validPhone(phone)) return result($("cResult"), false, "رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01.");
  if (code.length < 4) return result($("cResult"), false, "اختار كود سري 4 أرقام على الأقل واحفظه.");
  const v = {
    whatsapp: $("cWhatsapp").value.trim(),
    years: $("cYears").value === "" ? null : Number($("cYears").value),
    residence: $("cResidence").value, coverage: $("cCoverage").value,
    idFront: craftDocs.idFront, idBack: craftDocs.idBack,
    personal: craftDocs.personal, work: craftDocs.work,
    declared: $("cDeclare").checked
  };
  const missing = verificationMissing(v);
  if (missing.length)
    return result($("cResult"), false, `التوثيق ناقص: ${missing.join("، ")}. كمّلهم عشان حسابك يتراجع ويتعتمد.`);
  $("cSubmit").disabled = true;
  try {
    await sb("/rest/v1/sanay3i_craftsmen", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({
      name: $("cName").value.trim(), phone, service: $("cService").value,
      inspection_price: Number($("cPrice").value) || 100,
      experience: $("cExp").value.trim(), status: "pending", secret_code: await sha256Hex(code),
      whatsapp: v.whatsapp, residence_area: v.residence.trim(),
      coverage_area: v.coverage.trim(), experience_years: v.years,
      id_front_image: v.idFront, id_back_image: v.idBack,
      personal_photo: v.personal, work_photos: v.work,
      declaration_accepted: true, declaration_at: new Date().toISOString()
    })});
    setSession({ role: "craftsman", phone, code, name: $("cName").value.trim() });
    await loadCraftsman();
    showTab("craftsman");
  } catch (e) {
    result($("cResult"), false, regError(e, "كفني", "عندي حساب فني"));
  } finally { $("cSubmit").disabled = false; }
};
$("lfSubmit").onclick = async () => {
  const phone = $("lfPhone").value.trim(), code = $("lfCode").value.trim();
  if (!validPhone(phone) || code.length < 4)
    return result($("lfResult"), false, "اكتب رقم موبايلك والكود السري صح.");
  try {
    const st = await rpc("sanay3i_craftsman_state", { p_phone: phone, p_code: code });
    if (!st || !st.profile) return result($("lfResult"), false, "الرقم أو الكود غلط، أو لسه ما سجلتش كفني.");
    setSession({ role: "craftsman", phone, code, name: st.profile.name });
    renderCraftsman(st);
    showTab("craftsman");
  } catch { result($("lfResult"), false, "مش قادرين ندخّلك دلوقتي، جرّب تاني."); }
};
$("craftLogout").onclick = logout;

function renderCraftsman(st) {
  const p = st.profile, jobs = st.jobs || [];
  $("craftHello").textContent = `أهلًا ${p.name} — لوحة الفني`;
  $("craftProfile").innerHTML = `
    <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      ${p.personal_photo ? `<img src="${p.personal_photo}" alt="صورتك" style="width:72px;height:72px;border-radius:50%;object-fit:cover;flex:none">`
                         : `<div class="avatar">${esc((p.name || "ف").trim()[0] || "ف")}</div>`}
      <div style="flex:1;min-width:180px">
        <b>${esc(p.name)}</b> ${p.status === "approved" ? `<span class="badge">✓ موثق</span>` : ""}
        <div class="meta">${esc(p.service)} • ${esc(p.coverage_area || p.area || "زهراء المعادي")}${p.experience_years != null ? ` • خبرة ${p.experience_years} سنة` : ""} • معاينة ${money(p.inspection_price)}<br>
        ${stars(p.rating)}${p.ratings_count ? ` (${p.ratings_count} تقييم)` : ""} • ${p.jobs_done || 0} شغلانة مكتملة</div>
      </div>
    </div>
    ${(p.public_work_photos || []).length ? `<p class="note" style="margin:10px 0 6px">صور شغلك المعروضة للعملاء:</p>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">${p.public_work_photos.map(u => `<img src="${u}" alt="شغل سابق" style="width:100%;height:72px;object-fit:cover;border-radius:10px">`).join("")}</div>` : ""}
    ${(p.reviews || []).length ? `<p class="note" style="margin:10px 0 6px">آخر تقييمات العملاء:</p>` +
      p.reviews.slice(0,3).map(r => `<div class="meta">⭐ ${r.rating}${r.comment ? ` — «${esc(r.comment)}»` : ""}</div>`).join("") : ""}`;
  const badgeCls = p.status === "approved" ? "" : p.status === "pending" ? "warn" : "bad";
  $("craftStatus").innerHTML = `
    <span class="badge ${badgeCls}">حالة الاعتماد: ${esc(statusAr(p.status))}</span>
    <span class="badge">${esc(p.service)}</span>
    <span class="badge">معاينة ${money(p.inspection_price)}</span>
    ${p.rating ? `<span class="badge">⭐ ${p.rating}</span>` : ""}
    ${p.status === "pending" && p.verification_complete ? `<p class="note">توثيقك كامل ومستني مراجعة الاعتماد. هتظهر للعملاء وتستقبل طلبات بعد الاعتماد.</p>` : ""}
    ${p.status === "pending" && !p.verification_complete ? `<p class="note">توثيقك لسه ناقص. كمّله من كارت «استكمال التوثيق» تحت عشان حسابك يتراجع ويتعتمد.</p>` : ""}
    ${p.status === "suspended" ? `<p class="note">حسابك موقوف مؤقتًا ومش ظاهر للعملاء. افتح تذكرة من فريق الدعم لو محتاج مساعدة.</p>` : ""}`;
  const done = jobs.filter(j => j.status === "completed");
  const active = jobs.filter(j => !["completed","cancelled"].includes(j.status));
  const dueDone = done.reduce((s, j) => s + Number(j.payout_egp || 0), 0);
  const dueActive = active.reduce((s, j) => s + Number(j.payout_egp || 0), 0);
  $("craftStats").innerHTML = `
    <div class="stat">طلبات مسندة شغالة<span>${active.length}</span></div>
    <div class="stat">شغل مكتمل<span>${done.length}</span></div>
    <div class="stat">صافي مستحقات الشغل المكتمل<span>${money(dueDone)}</span></div>
    <div class="stat">صافي متوقع من طلبات شغالة<span>${money(dueActive)}</span></div>`;
  $("craftJobs").innerHTML = jobs.length ? jobs.map(j => `
    <div class="pro"><div style="flex:1">
      <b>${esc(j.service)}</b> <span class="badge">${esc(statusAr(j.status))}</span>
      <div class="meta">
        العميل: ${esc(j.customer_name)}${j.customer_phone ? ` • ${esc(j.customer_phone)}` : ""}<br>
        العنوان: ${esc(j.address || "زهراء المعادي")}${j.preferred_time ? ` • الميعاد: ${esc(j.preferred_time)}` : ""}<br>
        ${esc(j.description || "")}<br>
        العربون: ${j.deposit_approved ? "معتمد ✅" : "لسه ما اتعتمدش"} •
        الباقي: ${j.final_approved ? "معتمد ✅" : "لسه"}
        ${j.quote_egp ? `<br>إجمالي الشغلانة: <b>${money(j.quote_egp)}</b> • عمولة 5%: ${money(j.commission_egp)} • <b>صافي مستحقاتك: ${money(j.payout_egp)}</b> — الصرف بعد تأكيد العميل` : "<br>عرض السعر لسه ما اتثبتش"}
        <br><small>${new Date(j.created_at).toLocaleString("ar-EG")}</small>
      </div>
      ${p.status === "approved" && !["completed","cancelled"].includes(j.status) ? `
      <div style="margin-top:12px">
        <label for="quote-${j.id}">عرض السعر الإجمالي (جنيه، شامل العربون)</label>
        <div class="row"><input id="quote-${j.id}" type="number" inputmode="numeric" min="1" value="${j.quote_egp || ""}">
        <button type="button" class="small" style="flex:none" onclick="craftJobAction('${j.id}','quote')">ثبّت عرض السعر</button></div>
        <label for="before-${j.id}">📸 صورة قبل الشغل</label>
        <input id="before-${j.id}" type="file" accept="image/*">
        <label for="after-${j.id}">📸 صورة بعد الشغل (شرط قبل «خلصت»)</label>
        <input id="after-${j.id}" type="file" accept="image/*">
        <div class="row" style="margin-top:12px">
          ${j.status === "confirmed" ? `<button type="button" class="small" onclick="craftJobAction('${j.id}','on_the_way')">🚗 في الطريق</button>` : ""}
          ${["confirmed","on_the_way"].includes(j.status) ? `<button type="button" class="small" onclick="craftJobAction('${j.id}','in_progress')">🛠️ بدأت الشغل</button>` : ""}
          ${["confirmed","on_the_way","in_progress"].includes(j.status) ? `<button type="button" class="small" onclick="craftJobAction('${j.id}','done')">✅ خلصت</button>` : ""}
        </div>
        ${j.status === "awaiting_confirmation" ? `<p class="note">مستني تأكيد العميل إن الشغل خلص.</p>` : ""}
      </div>` : ""}
    </div></div>`).join("")
    : `<p class="note">${p.status === "approved"
        ? "مفيش طلبات مسندة ليك لسه. دعم الفني هينبهك أول ما يوصلك طلب."
        : "الطلبات هتظهر هنا بعد اعتماد حسابك وإسناد أول طلب ليك."}</p>`;
  $("craftMsgs").innerHTML = (st.messages || []).map(m =>
    `<div class="msg bot">${esc(m.body)}<br><small>${new Date(m.created_at).toLocaleString("ar-EG")}</small></div>`).join("")
    || `<p class="note">مفيش رسائل لسه.</p>`;
}
window.craftJobAction = async (jobId, action) => {
  try {
    let quote = null, photo = null;
    if (action === "quote") {
      quote = Number($(`quote-${jobId}`).value);
      if (!(quote > 0)) return alert("اكتب عرض سعر صح الأول.");
    }
    const before = $(`before-${jobId}`), after = $(`after-${jobId}`);
    if (before && before.files[0])
      await rpc("sanay3i_craftsman_job_action", { p_phone: session.phone, p_code: session.code,
        p_job: jobId, p_action: "before_photo", p_quote: null,
        p_photo: await readProof(before.files[0], null) });
    if (after && after.files[0]) photo = await readProof(after.files[0], null);
    if (action === "done" && !photo && !(after && after.files[0]))
      return alert("ارفع صورة بعد الشغل الأول، وبعدها دوس خلصت.");
    await rpc("sanay3i_craftsman_job_action", { p_phone: session.phone, p_code: session.code,
      p_job: jobId, p_action: action, p_quote: quote, p_photo: photo });
    await loadCraftsman();
  } catch (e) {
    alert(String(e.message || "").includes("after photo")
      ? "صورة بعد الشغل شرط قبل ما تعلّم الشغلانة خلصت."
      : "حصلت مشكلة، جرّب تاني أو افتح تذكرة دعم.");
  }
};
async function loadCraftsman() {
  const st = await rpc("sanay3i_craftsman_state", { p_phone: session.phone, p_code: session.code });
  if (!st || !st.profile) { logout(); return; }
  renderCraftsman(st);
  // Craftsmen registered before verification existed complete it here.
  const p = st.profile;
  $("craftVerifyCard").classList.toggle("hidden", !!p.verification_complete);
  if (!p.verification_complete) {
    if (p.whatsapp) $("vWhatsapp").value = p.whatsapp;
    if (p.experience_years != null) $("vYears").value = p.experience_years;
    if (p.residence_area) $("vResidence").value = p.residence_area;
    if (p.coverage_area) $("vCoverage").value = p.coverage_area;
  }
}
$("vSubmit").onclick = async () => {
  const v = {
    whatsapp: $("vWhatsapp").value.trim(),
    years: $("vYears").value === "" ? null : Number($("vYears").value),
    residence: $("vResidence").value, coverage: $("vCoverage").value,
    idFront: await readDoc($("vIdFront").files[0], null),
    idBack: await readDoc($("vIdBack").files[0], null),
    personal: await readProof($("vPersonal").files[0], null, 800, 0.75),
    work: await readWorkPhotos($("vWork"), null),
    declared: $("vDeclare").checked
  };
  const missing = verificationMissing(v);
  if (missing.length)
    return result($("vResult"), false, `التوثيق ناقص: ${missing.join("، ")}.`);
  $("vSubmit").disabled = true;
  try {
    await rpc("sanay3i_submit_verification", {
      p_phone: session.phone, p_code: session.code,
      p_whatsapp: v.whatsapp, p_residence_area: v.residence.trim(),
      p_coverage_area: v.coverage.trim(), p_experience_years: v.years,
      p_id_front: v.idFront, p_id_back: v.idBack,
      p_personal_photo: v.personal, p_work_photos: v.work,
      p_declaration: true
    });
    result($("vResult"), true, "✅ توثيقك وصل ومستني مراجعة الاعتماد. هتظهر للعملاء بعد الاعتماد.");
    await loadCraftsman();
  } catch {
    result($("vResult"), false, "حصلت مشكلة في إرسال التوثيق، جرّب تاني أو افتح تذكرة من فريق الدعم 💬");
  } finally { $("vSubmit").disabled = false; }
};

// ---------- Support bot ----------
const ANSWERS = {
  "إزاي أحجز؟": "سجّل كعميل الأول من الرئيسية، وبعدها لوحتك هتفتح: اختار الخدمة، املأ وصف العطل والميعاد، ودعم العميل هيأكد حجزك ويتابع معاك.",
  "العربون والدفع إزاي؟": `عربون المعاينة ${CFG.depositEgp} جنيه بيتحول على محفظة المنصة ${CFG.walletNumber} وبيتحسب من الفاتورة. دوس نسخ الرقم، حوّل، ارفع صورة التحويل وسجّل رقم العملية بس. الباقي بعد ما الشغل يخلص وتأكد بنفسك، على نفس الرقم.`,
  "العمولة كام؟": "عمولة المنصة 5% بس من الشغلانة المكتملة. مثال: شغلانة 1,000 جنيه، العمولة 50 والفني يستلم 950.",
  "ألغي الطلب إزاي؟": "من لوحة العميل دوس «إلغاء الطلب» قبل ما الشغل يبدأ. لو عربونك كان معتمد، الاسترجاع بيدخل مراجعة الإدارة وبيوصلك الرد في رسائلك. بعد بدء الشغل افتح تذكرة دعم.",
  "أقيّم الفني إزاي؟": "بعد ما الشغل يخلص وتأكد من لوحتك وتحوّل الباقي ويتعتمد، هيظهر لك تقييم بالنجوم وتعليق اختياري في طلبك. التقييم مرة واحدة لكل شغلانة وبيظهر في بروفايل الفني.",
  "أنا فني، أسجل إزاي؟": "دوس «سجل كفني» في الرئيسية واملأ بياناتك مع التوثيق: صورة البطاقة وش وضهر، صورة شخصية، صور شغل سابق، سنين الخبرة ومنطقة السكن والتغطية والواتساب، ووافق على الإقرار. الصور بتشوفها إدارة المنصة بس للمراجعة، وهتظهر للعملاء بعد الاعتماد.",
  "مستحقاتي إمتى؟": "صافي مستحقاتك بيظهر لك جاهز في لوحة الفني بعد خصم عمولة 5%، والصرف بيتم بعد تأكيد العميل إن الشغل خلص.",
  "عندي مشكلة": null
};
$("supportBtn").onclick = () => {
  $("supportSheet").classList.add("open");
  if (!$("chat").children.length) {
    addMsg("bot", "أهلًا بيك في صنايعي الحي 👋 أنا فريق الدعم للعميل والفني. اختار سؤالك:");
    $("quick").innerHTML = Object.keys(ANSWERS).map(q => `<button>${q}</button>`).join("");
    [...$("quick").children].forEach(b => b.onclick = () => {
      addMsg("me", b.textContent);
      const a = ANSWERS[b.textContent];
      if (a) addMsg("bot", a);
      else { addMsg("bot", "تمام، املأ البيانات دي وهنفتح لك تذكرة دعم برقم وحالة ونتابع معاك."); $("ticketBox").classList.remove("hidden"); }
    });
  }
};
$("supportClose").onclick = () => $("supportSheet").classList.remove("open");
function addMsg(who, text) {
  const d = document.createElement("div");
  d.className = "msg " + who; d.textContent = text;
  $("chat").appendChild(d); d.scrollIntoView({ behavior: "smooth" });
}
$("tkSubmit").onclick = async () => {
  if (!$("tkMsg").value.trim()) return result($("tkResult"), false, "اكتب المشكلة الأول.");
  try {
    const t = await rpc("sanay3i_create_ticket", {
      p_role: $("tkRole").value, p_name: $("tkName").value.trim(),
      p_phone: $("tkPhone").value.trim(), p_message: $("tkMsg").value.trim()
    });
    result($("tkResult"), true, `✅ اتفتحت تذكرة دعم رقم #${t.id} وحالتها: مفتوحة. هنتابع معاك.`);
    addMsg("bot", `تذكرتك رقم #${t.id} اتسجلت وحالتها مفتوحة ✅`);
  } catch {
    result($("tkResult"), false, "حصلت مشكلة في فتح التذكرة، جرّب تاني.");
  }
};

// ---------- Boot ----------
// With a saved session, go straight to the dashboard (no intro flash above it).
renderNav();
if (session && session.role === "customer") { showTab("customer"); loadCustomer().catch(() => logout()); }
else if (session && session.role === "craftsman") { showTab("craftsman"); loadCraftsman().catch(() => logout()); }
else showTab("home");

// ---------- PWA: install on phone ----------
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
(function installPrompt() {
  const bar = $("installBar"), btn = $("installBtn"), dismiss = $("installDismiss"), text = $("installText");
  if (!bar) return;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (standalone) return; // already installed
  const dismissedAt = Number(localStorage.getItem("sanay3i_install_dismissed") || 0);
  if (Date.now() - dismissedAt < 7 * 24 * 3600 * 1000) return;
  let deferred = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
    bar.classList.remove("hidden");
  });
  window.addEventListener("appinstalled", () => bar.classList.add("hidden"));
  btn.onclick = async () => {
    if (!deferred) return;
    deferred.prompt();
    const choice = await deferred.userChoice.catch(() => null);
    deferred = null;
    bar.classList.add("hidden");
    if (!choice || choice.outcome !== "accepted") {
      localStorage.setItem("sanay3i_install_dismissed", String(Date.now()));
    }
  };
  dismiss.onclick = () => {
    bar.classList.add("hidden");
    localStorage.setItem("sanay3i_install_dismissed", String(Date.now()));
  };
  // iPhone/iPad Safari has no install prompt: show the manual steps.
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (isIOS) {
    text.innerHTML = "<b>ثبّت المنصة على موبايلك</b><br>من سفاري: دوس زر المشاركة ⬆️ وبعدين «إضافة إلى الشاشة الرئيسية».";
    btn.classList.add("hidden");
    bar.classList.remove("hidden");
  }
})();
