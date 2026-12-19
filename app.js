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
  if (!r.ok) throw new Error((data && (data.message || data.hint)) || ("HTTP " + r.status));
  return data;
}
const rpc = (name, args) => sb("/rest/v1/rpc/" + name, { method: "POST", body: JSON.stringify(args) });
function validPhone(p) { return /^01[0-9]{9}$/.test(String(p || "").trim()); }
function result(el, ok, html) { el.innerHTML = `<div class="${ok ? "ok" : "err"}">${html}</div>`; }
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
function showTab(tab) {
  // Dashboards are unreachable without the matching registration/login.
  if (tab === "customer" && (!session || session.role !== "customer")) tab = "auth-customer";
  if (tab === "craftsman" && (!session || session.role !== "craftsman")) tab = "auth-craftsman";
  TABS.forEach(t => $("tab-" + t).classList.toggle("hidden", t !== tab));
  document.querySelectorAll("#mainNav button").forEach(b =>
    b.classList.toggle("on", b.dataset.tab === tab));
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function renderNav() {
  const nav = $("mainNav");
  if (session && session.role === "customer") {
    nav.innerHTML = `
      <button data-tab="home"><span>🏠</span>الرئيسية</button>
      <button data-tab="customer"><span>🧾</span>لوحة العميل</button>
      <button data-action="logout"><span>🚪</span>خروج</button>`;
  } else if (session && session.role === "craftsman") {
    nav.innerHTML = `
      <button data-tab="home"><span>🏠</span>الرئيسية</button>
      <button data-tab="craftsman"><span>🛠️</span>لوحة الفني</button>
      <button data-action="logout"><span>🚪</span>خروج</button>`;
  } else {
    nav.innerHTML = `
      <button data-tab="home"><span>🏠</span>الرئيسية</button>
      <button data-tab="auth-customer"><span>🏠</span>سجل كعميل</button>
      <button data-tab="auth-craftsman"><span>🛠️</span>سجل كفني</button>`;
  }
  nav.querySelectorAll("button").forEach(b => b.onclick = () =>
    b.dataset.action === "logout" ? logout() : showTab(b.dataset.tab));
  $("registerChoice").classList.toggle("hidden", !!session);
}

// ---------- Services (visitor sees intro + services only) ----------
let selectedService = SERVICES[0][0];
$("services").innerHTML = SERVICES.map(([n, i]) =>
  `<div class="svc${n === selectedService ? " sel" : ""}" data-svc="${n}"><span>${i}</span>${n}</div>`).join("");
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
      <div class="row" style="align-items:center;margin-top:6px">
        <b class="num" dir="ltr" style="font-size:24px;letter-spacing:1px;color:var(--navy)">${CFG.walletNumber}</b>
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

// Payment proof screenshot (compressed before upload)
function readProof(file, previewEl) {
  return new Promise(resolve => {
    if (!file) return resolve(null);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 900 / img.width);
      const c = document.createElement("canvas");
      c.width = img.width * scale; c.height = img.height * scale;
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const url = c.toDataURL("image/jpeg", 0.72);
      if (previewEl) { previewEl.src = url; previewEl.classList.remove("hidden"); }
      resolve(url);
    };
    img.onerror = () => resolve(null);
    img.src = URL.createObjectURL(file);
  });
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
    await sb("/rest/v1/sanay3i_customers", { method: "POST", body: JSON.stringify({
      name: $("rcName").value.trim(), phone,
      address: $("rcAddress").value.trim() || null,
      secret_code_hash: await sha256Hex(code)
    })});
    setSession({ role: "customer", phone, code, name: $("rcName").value.trim() });
    await loadCustomer();
    showTab("customer");
  } catch (e) {
    result($("rcResult"), false, /duplicate|unique/i.test(e.message)
      ? "الرقم ده مسجل كعميل قبل كده. ادخل من «عندي حساب عميل» تحت."
      : "حصلت مشكلة في التسجيل، جرّب تاني أو افتح تذكرة من فريق الدعم 💬");
  } finally { $("rcSubmit").disabled = false; }
};
$("lcSubmit").onclick = async () => {
  const phone = $("lcPhone").value.trim(), code = $("lcCode").value.trim();
  if (!validPhone(phone) || code.length < 4)
    return result($("lcResult"), false, "اكتب رقم موبايلك والكود السري صح.");
  try {
    const st = await rpc("sanay3i_customer_state", { p_phone: phone, p_code: code });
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
      <div class="pro"><div class="avatar">${esc((p.name || "ف").trim()[0] || "ف")}</div>
        <div style="flex:1"><b>${esc(p.name)}</b> <span class="badge">✓ موثق</span>
          <div class="meta">${esc(p.service)} • ${esc(p.area)}<br>
          ${p.rating ? "⭐ " + p.rating + " • " : ""}معاينة ${p.inspection_price} جنيه • ${p.jobs_done} شغلانة مكتملة</div></div>
        <button class="small" onclick="orderService('${esc(p.service)}')">اطلب الآن</button></div>`).join("")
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
        <label>رقم عملية العربون (${CFG.depositEgp} جنيه على ${CFG.walletNumber})</label>
        <input id="ref-deposit-${j.id}" placeholder="رقم العملية">
        <label>📸 صورة إثبات التحويل</label>
        <input id="proof-deposit-${j.id}" type="file" accept="image/*">
        <button class="small" style="margin-top:10px" onclick="submitPayment('${j.id}','deposit')">حوّلت العربون</button>
      </div>` : ""}
      ${j.quote_egp && j.deposit_approved && !j.final_approved && j.status !== "cancelled" ? `
      <div style="margin-top:10px">
        <label>رقم عملية الباقي (${money(Math.max(j.quote_egp - CFG.depositEgp, 0))} على ${CFG.walletNumber})</label>
        <input id="ref-final-${j.id}" placeholder="رقم العملية">
        <label>📸 صورة إثبات التحويل</label>
        <input id="proof-final-${j.id}" type="file" accept="image/*">
        <button class="small" style="margin-top:10px" onclick="submitPayment('${j.id}','final')">حوّلت الباقي</button>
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
  if (!st || !st.profile) { logout(); return; }
  renderCustomer(st);
}
window.submitPayment = async (jobId, kind) => {
  const ref = ($(`ref-${kind}-${jobId}`).value || "").trim();
  if (!ref) return alert("اكتب رقم العملية الأول.");
  const proof = await readProof($(`proof-${kind}-${jobId}`).files[0], null);
  try {
    await rpc("sanay3i_submit_payment", {
      p_phone: session.phone, p_code: session.code, p_job: jobId,
      p_kind: kind, p_ref: ref, p_proof: proof
    });
    await loadCustomer();
  } catch { alert("حصلت مشكلة في تسجيل التحويل، جرّب تاني."); }
};

$("oSubmit").onclick = async () => {
  if (!session || session.role !== "customer") return showTab("auth-customer");
  $("oSubmit").disabled = true;
  try {
    const [job] = await sb("/rest/v1/sanay3i_jobs", { method: "POST", body: JSON.stringify({
      customer_name: session.name, customer_phone: session.phone,
      service: $("oService").value, address: $("oAddress").value.trim(),
      description: $("oDesc").value.trim(), preferred_time: $("oTime").value.trim(),
      status: "new", secret_code: session.code
    })});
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
$("cSubmit").onclick = async () => {
  const phone = $("cPhone").value.trim(), code = $("cCode").value.trim();
  if (!$("cName").value.trim()) return result($("cResult"), false, "اكتب اسمك الأول.");
  if (!validPhone(phone)) return result($("cResult"), false, "رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01.");
  if (code.length < 4) return result($("cResult"), false, "اختار كود سري 4 أرقام على الأقل واحفظه.");
  $("cSubmit").disabled = true;
  try {
    await sb("/rest/v1/sanay3i_craftsmen", { method: "POST", body: JSON.stringify({
      name: $("cName").value.trim(), phone, service: $("cService").value,
      inspection_price: Number($("cPrice").value) || 100,
      experience: $("cExp").value.trim(), status: "pending", secret_code: code
    })});
    setSession({ role: "craftsman", phone, code, name: $("cName").value.trim() });
    await loadCraftsman();
    showTab("craftsman");
  } catch (e) {
    result($("cResult"), false, /duplicate|unique/i.test(e.message)
      ? "الرقم ده مسجل كفني قبل كده. ادخل من «عندي حساب فني» تحت."
      : "حصلت مشكلة في التسجيل، جرّب تاني أو افتح تذكرة من فريق الدعم 💬");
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
  const badgeCls = p.status === "approved" ? "" : p.status === "pending" ? "warn" : "bad";
  $("craftStatus").innerHTML = `
    <span class="badge ${badgeCls}">حالة الاعتماد: ${esc(statusAr(p.status))}</span>
    <span class="badge">${esc(p.service)}</span>
    <span class="badge">معاينة ${money(p.inspection_price)}</span>
    ${p.rating ? `<span class="badge">⭐ ${p.rating}</span>` : ""}
    ${p.status === "pending" ? `<p class="note">تسجيلك وصل ودعم الفني هيتابع معاك. هتظهر للعملاء وتستقبل طلبات بعد ما بياناتك تتراجع وتتعتمد.</p>` : ""}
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
    </div></div>`).join("")
    : `<p class="note">${p.status === "approved"
        ? "مفيش طلبات مسندة ليك لسه. دعم الفني هينبهك أول ما يوصلك طلب."
        : "الطلبات هتظهر هنا بعد اعتماد حسابك وإسناد أول طلب ليك."}</p>`;
  $("craftMsgs").innerHTML = (st.messages || []).map(m =>
    `<div class="msg bot">${esc(m.body)}<br><small>${new Date(m.created_at).toLocaleString("ar-EG")}</small></div>`).join("")
    || `<p class="note">مفيش رسائل لسه.</p>`;
}
async function loadCraftsman() {
  const st = await rpc("sanay3i_craftsman_state", { p_phone: session.phone, p_code: session.code });
  if (!st || !st.profile) { logout(); return; }
  renderCraftsman(st);
}

// ---------- Support bot ----------
const ANSWERS = {
  "إزاي أحجز؟": "سجّل كعميل الأول من الرئيسية، وبعدها لوحتك هتفتح: اختار الخدمة، املأ وصف العطل والميعاد، ودعم العميل هيأكد حجزك ويتابع معاك.",
  "العربون والدفع إزاي؟": `عربون المعاينة ${CFG.depositEgp} جنيه بيتحول على محفظة المنصة ${CFG.walletNumber} وبيتحسب من الفاتورة. دوس نسخ الرقم، حوّل، ارفع صورة التحويل وسجّل رقم العملية بس. الباقي بعد ما الشغل يخلص وتأكد بنفسك، على نفس الرقم.`,
  "العمولة كام؟": "عمولة المنصة 5% بس من الشغلانة المكتملة. مثال: شغلانة 1,000 جنيه، العمولة 50 والفني يستلم 950.",
  "ألغي الطلب إزاي؟": "افتح تذكرة دعم من هنا برقم طلبك، وهنراجع الإلغاء والعربون حسب حالة الطلب.",
  "أنا فني، أسجل إزاي؟": "دوس «سجل كفني» في الرئيسية واملأ اسمك ورقمك وخدمتك وسعر المعاينة. لوحتك هتفتح على طول وتبين حالة اعتمادك، وهتظهر للعملاء بعد الاعتماد.",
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
    const [t] = await sb("/rest/v1/sanay3i_tickets", { method: "POST", body: JSON.stringify({
      role: $("tkRole").value, name: $("tkName").value.trim(),
      phone: $("tkPhone").value.trim(), message: $("tkMsg").value.trim(), status: "open"
    })});
    result($("tkResult"), true, `✅ اتفتحت تذكرة دعم رقم #${t.id} وحالتها: مفتوحة. هنتابع معاك.`);
    addMsg("bot", `تذكرتك رقم #${t.id} اتسجلت وحالتها مفتوحة ✅`);
  } catch {
    result($("tkResult"), false, "حصلت مشكلة في فتح التذكرة، جرّب تاني.");
  }
};

// ---------- Boot ----------
renderNav();
if (session && session.role === "customer") { loadCustomer().then(() => showTab("customer")).catch(() => showTab("home")); }
else if (session && session.role === "craftsman") { loadCraftsman().then(() => showTab("craftsman")).catch(() => showTab("home")); }
else showTab("home");
