const CFG = window.SANAY3I_CONFIG;
const SERVICES = [
  ["كهربائي","⚡"],["سباك","🚿"],["نجار","🪚"],
  ["صيانة غسالات","🧺"],["صيانة تلاجات","🧊"],["صيانة تكييفات","❄️"]
];
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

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

// Tabs
document.querySelectorAll("nav button").forEach(b => b.onclick = () => showTab(b.dataset.tab));
function showTab(tab) {
  ["home","order","craftsman","admin"].forEach(t => $("tab-" + t).classList.toggle("hidden", t !== tab));
  document.querySelectorAll("nav button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// Services
let selectedService = SERVICES[0][0];
$("services").innerHTML = SERVICES.map(([n, i]) =>
  `<div class="svc${n === selectedService ? " sel" : ""}" data-svc="${n}"><span>${i}</span>${n}</div>`).join("");
const svcOptions = SERVICES.map(([n]) => `<option>${n}</option>`).join("");
$("oService").innerHTML = svcOptions; $("cService").innerHTML = svcOptions;
document.querySelectorAll(".svc").forEach(el => el.onclick = () => {
  selectedService = el.dataset.svc;
  document.querySelectorAll(".svc").forEach(x => x.classList.toggle("sel", x === el));
  $("oService").value = selectedService;
  showTab("order");
});

// Easy payment block
$("walletNum").textContent = CFG.walletNumber;
const payBox = document.querySelector(".pay");
payBox.innerHTML = `
  <b>الدفع في 3 خطوات بس:</b>
  <div style="display:grid;gap:10px;margin-top:10px">
    <div>1️⃣ المبلغ المطلوب دلوقتي: <b style="font-size:22px;color:var(--navy)">${CFG.depositEgp} جنيه</b> عربون معاينة (بيتحسب من الفاتورة)</div>
    <div>2️⃣ حوّله على محفظة المنصة الرسمية:
      <div class="row" style="align-items:center;margin-top:6px">
        <b class="num" dir="ltr" style="font-size:24px;letter-spacing:1px;color:var(--navy)">${CFG.walletNumber}</b>
        <button type="button" class="small" id="copyWallet" style="flex:none">📋 نسخ الرقم</button>
      </div>
    </div>
    <div>3️⃣ دوس «حوّلت» واكتب رقم العملية بس 👇</div>
  </div>
  <p class="note" style="margin:10px 0 0">بعد ما الشغل يخلص وتأكد بنفسك، الباقي بيتحول على نفس الرقم وبنفس الطريقة. حالة دفعك بتظهر لك في «تابع طلبك».</p>`;
$("copyWallet").onclick = async () => {
  try { await navigator.clipboard.writeText(CFG.walletNumber); $("copyWallet").textContent = "✅ اتنسخ"; }
  catch { $("copyWallet").textContent = CFG.walletNumber; }
  setTimeout(() => $("copyWallet").textContent = "📋 نسخ الرقم", 2000);
};
const refLabel = [...document.querySelectorAll("label")].find(l => l.textContent.includes("رقم عملية العربون"));
if (refLabel) refLabel.textContent = "رقم العملية (بعد ما تدوس حوّلت)";

// Approved craftsmen (public view: no phones)
async function loadPros() {
  try {
    const rows = await sb("/rest/v1/sanay3i_public_craftsmen?select=*&order=rating.desc.nullslast");
    $("pros").innerHTML = rows.length ? rows.map(p => `
      <div class="pro"><div class="avatar">${esc(p.name.trim()[0] || "ف")}</div>
        <div style="flex:1"><b>${esc(p.name)}</b> <span class="badge">✓ موثق</span>
          <div class="meta">${esc(p.service)} • ${esc(p.area)}<br>
          ${p.rating ? "⭐ " + p.rating + " • " : ""}معاينة ${p.inspection_price} جنيه • ${p.jobs_done} شغلانة مكتملة</div></div>
        <button class="small" onclick="orderService('${esc(p.service)}')">اطلب الآن</button></div>`).join("")
      : `<p class="note">لسه بنعتمد أول فنيين في زهراء المعادي. اطلب خدمتك دلوقتي وبوت العميل هيتابع معاك أول ما يتوفر فني موثق لخدمتك.</p>`;
  } catch {
    $("pros").innerHTML = `<p class="note">قائمة الفنيين بتتجهز دلوقتي. اطلب خدمتك وبوت العميل هيتابع معاك.</p>`;
  }
}
window.orderService = s => { $("oService").value = s; showTab("order"); };
loadPros();

function validPhone(p) { return /^01[0-9]{9}$/.test(p.trim()); }
function result(el, ok, html) { el.innerHTML = `<div class="${ok ? "ok" : "err"}">${html}</div>`; }

// Payment proof screenshot (compressed before upload)
let proofDataUrl = null;
$("oDepositProof").onchange = () => {
  const f = $("oDepositProof").files[0];
  if (!f) return;
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 900 / img.width);
    const c = document.createElement("canvas");
    c.width = img.width * scale; c.height = img.height * scale;
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    proofDataUrl = c.toDataURL("image/jpeg", 0.72);
    $("oProofPreview").src = proofDataUrl;
    $("oProofPreview").classList.remove("hidden");
  };
  img.src = URL.createObjectURL(f);
};

// Customer order
$("oSubmit").onclick = async () => {
  const phone = $("oPhone").value.trim(), code = $("oCode").value.trim();
  if (!$("oName").value.trim()) return result($("oResult"), false, "اكتب اسمك الأول.");
  if (!validPhone(phone)) return result($("oResult"), false, "رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01.");
  if (code.length < 4) return result($("oResult"), false, "اختار كود متابعة 4 أرقام على الأقل واحفظه.");
  $("oSubmit").disabled = true;
  try {
    const [job] = await sb("/rest/v1/sanay3i_jobs", { method: "POST", body: JSON.stringify({
      customer_name: $("oName").value.trim(), customer_phone: phone,
      service: $("oService").value, address: $("oAddress").value.trim(),
      description: $("oDesc").value.trim(), preferred_time: $("oTime").value.trim(),
      deposit_ref: $("oDepositRef").value.trim() || null,
      deposit_proof: proofDataUrl,
      status: "new", secret_code: code
    })});
    result($("oResult"), true,
      `✅ طلبك اتسجل وبوت العميل هيتابع معاك.<br>
       حالة الدفع: ${job.deposit_ref ? "بانتظار تأكيد الإدارة ⏳ — بنراجع الصورة والمبلغ ورقم العملية" : `لسه مستنيين عربون ${CFG.depositEgp} جنيه على ${CFG.walletNumber}`}<br>
       تابع طلبك من تحت برقم موبايلك وكود المتابعة.`);
  } catch (e) {
    result($("oResult"), false, "حصلت مشكلة في تسجيل الطلب، جرّب تاني أو افتح تذكرة من بوت الدعم 💬");
  } finally { $("oSubmit").disabled = false; }
};

// Track (customer + craftsman share the RPC)
async function track(phoneEl, codeEl, outEl, isCraftsman) {
  const phone = $(phoneEl).value.trim(), code = $(codeEl).value.trim();
  if (!validPhone(phone) || code.length < 4)
    return result($(outEl), false, "اكتب رقم موبايلك والكود السري صح.");
  try {
    const st = await rpc("sanay3i_my_state", { p_phone: phone, p_code: code });
    const jobs = (st.jobs || []).map(j => {
      const payState = j.status === "completed" ? "مدفوع ومكتمل ✅"
        : j.final_approved ? "الباقي معتمد من الإدارة ✅"
        : j.final_ref ? "بانتظار تأكيد الإدارة على تحويل الباقي ⏳"
        : j.deposit_approved ? "العربون معتمد من الإدارة ✅"
        : j.deposit_ref ? "بانتظار تأكيد الإدارة على العربون ⏳"
        : `مستني عربون ${CFG.depositEgp} جنيه`;
      const money = isCraftsman && j.quote_egp
        ? `<br>💰 صافي مستحقاتك: <b>${j.payout_egp} جنيه</b> (بعد عمولة 5%) — الصرف بعد تأكيد العميل`
        : j.quote_egp ? `<br>عرض السعر المعتمد: <b>${j.quote_egp} جنيه</b> — الباقي بعد العربون: <b>${Math.max(j.quote_egp - CFG.depositEgp, 0)} جنيه</b>` : "";
      return `<div class="pro"><div style="flex:1"><b>${esc(j.service)}</b>
        <div class="meta">الحالة: ${esc(j.status)}<br>حالة الدفع: ${payState}${money}</div></div></div>`;
    }).join("");
    const msgs = (st.messages || []).map(m =>
      `<div class="msg bot">${esc(m.body)}<br><small>${new Date(m.created_at).toLocaleString("ar-EG")}</small></div>`).join("");
    $(outEl).innerHTML = (jobs || `<p class="note">مفيش طلبات على الرقم والكود دول.</p>`) +
      (msgs ? `<h4>رسائل البوت</h4><div class="chat">${msgs}</div>` : "");
  } catch {
    result($(outEl), false, "مش قادرين نجيب بياناتك دلوقتي، اتأكد من الرقم والكود وجرّب تاني.");
  }
}
$("tSubmit").onclick = () => track("tPhone", "tCode", "tResult", false);
$("ctSubmit").onclick = () => track("ctPhone", "ctCode", "ctResult", true);

// Craftsman registration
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
    result($("cResult"), true,
      `✅ تسجيلك وصل وبوت الصنايعي هيتابع معاك. هتظهر للعملاء بعد اعتماد إدارة المنصة.<br>
       مثال مستحقاتك: شغلانة 1,000 جنيه = صافي <b>950 جنيه</b> ليك بعد عمولة 5%، والصرف بعد تأكيد العميل.`);
  } catch {
    result($("cResult"), false, "حصلت مشكلة في التسجيل، جرّب تاني أو افتح تذكرة من بوت الدعم 💬");
  } finally { $("cSubmit").disabled = false; }
};

// Admin
let adminCode = "";
$("aSubmit").onclick = async () => {
  adminCode = $("aCode").value;
  try {
    const st = await rpc("sanay3i_admin_state", { p_code: adminCode });
    let fin = null;
    try { fin = await rpc("sanay3i_admin_finance", { p_code: adminCode }); } catch {}
    const finHtml = fin ? `
      <h4>💰 لوحة الإدارة المالية</h4>
      <div class="grid" style="grid-template-columns:1fr 1fr">
        <div class="svc">إجمالي النهاردة المعتمد<span>${fin.today_total} جنيه</span></div>
        <div class="svc">إجمالي الشهر المعتمد<span>${fin.month_total} جنيه</span></div>
        <div class="svc">مبالغ معلقة بانتظار تأكيدك<span>${fin.pending_total} جنيه</span></div>
        <div class="svc">عمولة 5% الشهر<span>${fin.commission_month} جنيه</span></div>
        <div class="svc">مستحق للصنايعية<span>${fin.due_to_craftsmen} جنيه</span></div>
      </div>
      <h4>سجل العمليات المالية (لا يُحذف)</h4>
      ${(fin.ledger || []).map(p => `
        <div class="pro"><div style="flex:1">
          <b>#${p.id}</b> ${esc(p.kind)} — ${p.amount_egp} جنيه • ${esc(p.status)}
          <div class="meta">طلب: ${esc(String(p.job_id || "").slice(0,8))} • عميل: ${esc(p.customer_name || "-")} • صنايعي: ${esc(p.craftsman_name || "-")} • خدمة: ${esc(p.service || "-")}<br>
          إجمالي: ${p.quote_egp ?? "-"} • عربون: ${p.deposit_egp ?? "-"} • باقي: ${p.remaining_egp ?? "-"} • عمولة 5%: ${p.commission_egp ?? "-"} • صافي الصنايعي: ${p.payout_egp ?? "-"}<br>
          رقم العملية: ${esc(p.transfer_ref || "-")} • صورة إثبات: ${p.has_proof ? "موجودة 📸" : "مفيش"} •
          وقت التحويل: ${p.transferred_at ? new Date(p.transferred_at).toLocaleString("ar-EG") : "-"}<br>
          ${p.approved_by ? `اعتمد: ${esc(p.approved_by)} في ${new Date(p.approved_at).toLocaleString("ar-EG")}` : "لسه ما اتعتمدش"}
          ${p.reason ? `<br>السبب: ${esc(p.reason)}` : ""}</div></div></div>`).join("") || `<p class="note">مفيش عمليات مالية لسه.</p>`}` : "";
    const pending = (st.craftsmen || []).filter(c => c.status === "pending");
    const openJobs = (st.jobs || []).filter(j => !["completed","cancelled"].includes(j.status));
    const openTickets = (st.tickets || []).filter(t => t.status !== "resolved");
    $("aResult").innerHTML = `
      ${finHtml}
      <div class="ok">🤖 ملخص بوت الإدارة: ${pending.length} تسجيل مستني اعتماد • ${openJobs.length} طلب شغال • ${openTickets.length} تذكرة دعم مفتوحة</div>
      <h4>الصنايعية</h4>${(st.craftsmen || []).map(c => `
        <div class="pro"><div style="flex:1"><b>${esc(c.name)}</b>
          <div class="meta">${esc(c.service)} • ${esc(c.phone)} • معاينة ${c.inspection_price} جنيه • الحالة: ${esc(c.status)}<br>${esc(c.experience || "")}</div></div>
          ${c.status !== "approved" ? `<button class="small" onclick="setCraftsman('${c.id}','approved')">اعتماد</button>` : ""}
          ${c.status !== "suspended" ? `<button class="small ghost" onclick="setCraftsman('${c.id}','suspended')">إيقاف</button>` : ""}
        </div>`).join("") || `<p class="note">مفيش تسجيلات لسه.</p>`}
      <h4>الطلبات</h4>${(st.jobs || []).map(j => `
        <div class="pro"><div style="flex:1"><b>${esc(j.service)}</b> — ${esc(j.customer_name)}
          <div class="meta">${esc(j.customer_phone)} • ${esc(j.address || "")}<br>${esc(j.description || "")}<br>
          الحالة: ${esc(j.status)} • عربون: ${j.deposit_ref ? "رقم عملية " + esc(j.deposit_ref) + (j.deposit_approved ? " ✅ معتمد" : " ⏳ بانتظار تأكيدك") : "لسه"} •
          باقي: ${j.final_ref ? "رقم عملية " + esc(j.final_ref) + (j.final_approved ? " ✅ معتمد" : " ⏳ بانتظار تأكيدك") : "لسه"} •
          عرض سعر: ${j.quote_egp ?? "لسه"} • عمولة 5%: ${j.commission_egp ?? "-"} • صافي الصنايعي: ${j.payout_egp ?? "-"}</div></div>
          <div style="display:grid;gap:8px">
            ${j.deposit_proof && !j.deposit_approved ? `<img src="${j.deposit_proof}" style="width:180px;border-radius:12px" alt="إثبات عربون">
              <button class="small" onclick="approvePay('${j.id}','deposit',true)">اعتماد العربون</button>
              <button class="small ghost" onclick="approvePay('${j.id}','deposit',false)">رفض</button>` : ""}
            ${j.final_proof && !j.final_approved ? `<img src="${j.final_proof}" style="width:180px;border-radius:12px" alt="إثبات الباقي">
              <button class="small" onclick="approvePay('${j.id}','final',true)">اعتماد الباقي</button>
              <button class="small ghost" onclick="approvePay('${j.id}','final',false)">رفض</button>` : ""}
            <button class="small ghost" onclick="setJob('${j.id}')">تحديث الحالة</button>
          </div></div>`).join("") || `<p class="note">مفيش طلبات لسه.</p>`}
      <h4>تذاكر الدعم</h4>${(st.tickets || []).map(t => `
        <div class="pro"><div style="flex:1"><b>#${t.id}</b> ${esc(t.role === "customer" ? "عميل" : "صنايعي")} — ${esc(t.name || "")}
          <div class="meta">${esc(t.phone || "")} • ${esc(t.status)}<br>${esc(t.message)}</div></div>
          ${t.status !== "resolved" ? `<button class="small" onclick="setTicket(${t.id})">قفل</button>` : ""}</div>`).join("") || `<p class="note">مفيش تذاكر.</p>`}`;
  } catch {
    result($("aResult"), false, "كود الإدارة غلط أو اللوحة لسه بتتجهز.");
  }
};
window.setCraftsman = async (id, status) => {
  await rpc("sanay3i_admin_set_craftsman", { p_code: adminCode, p_id: id, p_status: status });
  $("aSubmit").click(); loadPros();
};
window.setTicket = async id => {
  await rpc("sanay3i_admin_set_ticket", { p_code: adminCode, p_id: id, p_status: "resolved" });
  $("aSubmit").click();
};
window.approvePay = async (id, kind, approve) => {
  await rpc("sanay3i_admin_approve_payment", { p_code: adminCode, p_job: id, p_kind: kind, p_approve: approve });
  $("aSubmit").click();
};
window.setJob = async id => {
  const status = prompt("الحالة الجديدة: confirmed / on_the_way / in_progress / awaiting_confirmation / completed / cancelled");
  if (!status) return;
  const quote = prompt("عرض السعر المعتمد بالجنيه (سيبه فاضي لو مفيش تغيير)");
  await rpc("sanay3i_admin_set_job", {
    p_code: adminCode, p_id: id, p_status: status.trim(),
    p_quote: quote ? Number(quote) : null, p_craftsman: null
  });
  $("aSubmit").click();
};

// Support bot
const ANSWERS = {
  "إزاي أحجز؟": "اختار الخدمة من الرئيسية، املأ اسمك ورقمك ووصف العطل والميعاد، وبوت العميل هيأكد حجزك ويتابع معاك.",
  "العربون والدفع إزاي؟": `عربون المعاينة ${CFG.depositEgp} جنيه بيتحول على محفظة المنصة ${CFG.walletNumber} وبيتحسب من الفاتورة. دوس نسخ الرقم، حوّل، وسجّل رقم العملية بس. الباقي بعد ما الشغل يخلص وتأكد بنفسك، على نفس الرقم.`,
  "العمولة كام؟": "عمولة المنصة 5% بس من الشغلانة المكتملة. مثال: شغلانة 1,000 جنيه، العمولة 50 والصنايعي يستلم 950.",
  "ألغي الطلب إزاي؟": "افتح تذكرة دعم من هنا برقم طلبك، والإدارة هتراجع الإلغاء والعربون حسب حالة الطلب.",
  "أنا صنايعي، أسجل إزاي؟": "من تبويب «صنايعي» املأ اسمك ورقمك وخدمتك وسعر المعاينة. هتظهر للعملاء بعد اعتماد إدارة المنصة، وبوت الصنايعي هينبهك بالطلبات ومستحقاتك.",
  "مستحقاتي إمتى؟": "صافي مستحقاتك بيظهر لك جاهز في «طلباتي ومستحقاتي» بعد خصم عمولة 5%، والصرف بيتم بعد تأكيد العميل إن الشغل خلص.",
  "عندي مشكلة": null
};
$("supportBtn").onclick = () => {
  $("supportSheet").classList.add("open");
  if (!$("chat").children.length) {
    addMsg("bot", "أهلًا بيك في صنايعي الحي 👋 أنا بوت الدعم للعميل والصنايعي. اختار سؤالك:");
    $("quick").innerHTML = Object.keys(ANSWERS).map(q => `<button>${q}</button>`).join("");
    [...$("quick").children].forEach(b => b.onclick = () => {
      addMsg("me", b.textContent);
      const a = ANSWERS[b.textContent];
      if (a) addMsg("bot", a);
      else { addMsg("bot", "تمام، املأ البيانات دي وهنفتح لك تذكرة دعم برقم وحالة، والإدارة هتتابع معاك."); $("ticketBox").classList.remove("hidden"); }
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
    result($("tkResult"), true, `✅ اتفتحت تذكرة دعم رقم #${t.id} وحالتها: مفتوحة. الإدارة هتتابع معاك.`);
    addMsg("bot", `تذكرتك رقم #${t.id} اتسجلت وحالتها مفتوحة ✅`);
  } catch {
    result($("tkResult"), false, "حصلت مشكلة في فتح التذكرة، جرّب تاني.");
  }
};
