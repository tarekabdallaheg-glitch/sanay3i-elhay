// Private owner panel. Not linked from the public site; every read/write
// goes through Supabase RPCs that verify the secret admin code server-side.
const CFG = window.SANAY3I_CONFIG;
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
function result(el, ok, html) { el.innerHTML = `<div class="${ok ? "ok" : "err"}">${html}</div>`; }

let adminCode = ""; // memory only, never stored
let approvedCraftsmen = [];

async function loadPanel() {
  const st = await rpc("sanay3i_admin_state", { p_code: adminCode });
  let fin = null;
  try { fin = await rpc("sanay3i_admin_finance", { p_code: adminCode }); } catch {}
  approvedCraftsmen = (st.craftsmen || []).filter(c => c.status === "approved");
  const finHtml = fin ? `
    <h4>💰 اللوحة المالية</h4>
    <div class="grid" style="grid-template-columns:1fr 1fr">
      <div class="svc">إجمالي النهاردة المعتمد<span>${fin.today_total} جنيه</span></div>
      <div class="svc">إجمالي الشهر المعتمد<span>${fin.month_total} جنيه</span></div>
      <div class="svc">مبالغ معلقة بانتظار تأكيدك<span>${fin.pending_total} جنيه</span></div>
      <div class="svc">عمولة 5% الشهر<span>${fin.commission_month} جنيه</span></div>
      <div class="svc">مستحق للفنيين<span>${fin.due_to_craftsmen} جنيه</span></div>
    </div>
    <h4>سجل العمليات المالية (لا يُحذف)</h4>
    ${(fin.ledger || []).map(p => `
      <div class="pro"><div style="flex:1">
        <b>#${p.id}</b> ${esc(p.kind)} — ${p.amount_egp} جنيه • ${esc(p.status)}
        <div class="meta">طلب: ${esc(String(p.job_id || "").slice(0,8))} • عميل: ${esc(p.customer_name || "-")} • فني: ${esc(p.craftsman_name || "-")} • خدمة: ${esc(p.service || "-")}<br>
        إجمالي: ${p.quote_egp ?? "-"} • عربون: ${p.deposit_egp ?? "-"} • باقي: ${p.remaining_egp ?? "-"} • عمولة 5%: ${p.commission_egp ?? "-"} • صافي الفني: ${p.payout_egp ?? "-"}<br>
        رقم العملية: ${esc(p.transfer_ref || "-")} • صورة إثبات: ${p.has_proof ? "موجودة 📸" : "مفيش"} •
        وقت التحويل: ${p.transferred_at ? new Date(p.transferred_at).toLocaleString("ar-EG") : "-"}<br>
        ${p.approved_by ? `اعتمد: ${esc(p.approved_by)} في ${new Date(p.approved_at).toLocaleString("ar-EG")}` : "لسه ما اتعتمدش"}
        ${p.reason ? `<br>السبب: ${esc(p.reason)}` : ""}</div></div></div>`).join("") || `<p class="note">مفيش عمليات مالية لسه.</p>`}` : "";
  const pending = (st.craftsmen || []).filter(c => c.status === "pending");
  const openJobs = (st.jobs || []).filter(j => !["completed","cancelled"].includes(j.status));
  const openTickets = (st.tickets || []).filter(t => t.status !== "resolved");
  $("aResult").innerHTML = `
    ${finHtml}
    <div class="ok">🤖 ملخص دعم الإدارة: ${pending.length} تسجيل فني مستني اعتماد • ${openJobs.length} طلب شغال • ${openTickets.length} تذكرة دعم مفتوحة</div>
    <h4>الفنيون</h4>${(st.craftsmen || []).map(c => `
      <div class="pro"><div style="flex:1"><b>${esc(c.name)}</b>
        <div class="meta">${esc(c.service)} • ${esc(c.phone)} • معاينة ${c.inspection_price} جنيه • الحالة: ${esc(c.status)}<br>${esc(c.experience || "")}</div></div>
        ${c.status !== "approved" ? `<button class="small" onclick="setCraftsman('${c.id}','approved')">اعتماد</button>` : ""}
        ${c.status !== "suspended" ? `<button class="small ghost" onclick="setCraftsman('${c.id}','suspended')">إيقاف</button>` : ""}
      </div>`).join("") || `<p class="note">مفيش تسجيلات لسه.</p>`}
    <h4>العملاء</h4>${(st.customers || []).map(c => `
      <div class="pro"><div style="flex:1"><b>${esc(c.name)}</b>
        <div class="meta">${esc(c.phone)} • ${esc(c.address || "زهراء المعادي")} • سجّل ${new Date(c.created_at).toLocaleString("ar-EG")}</div></div></div>`).join("") || `<p class="note">مفيش عملاء مسجلين لسه.</p>`}
    <h4>الطلبات</h4>${(st.jobs || []).map(j => `
      <div class="pro"><div style="flex:1"><b>${esc(j.service)}</b> — ${esc(j.customer_name)}
        <div class="meta">${esc(j.customer_phone)} • ${esc(j.address || "")}<br>${esc(j.description || "")}<br>
        الحالة: ${esc(j.status)} • عربون: ${j.deposit_ref ? "رقم عملية " + esc(j.deposit_ref) + (j.deposit_approved ? " ✅ معتمد" : " ⏳ بانتظار تأكيدك") : "لسه"} •
        باقي: ${j.final_ref ? "رقم عملية " + esc(j.final_ref) + (j.final_approved ? " ✅ معتمد" : " ⏳ بانتظار تأكيدك") : "لسه"} •
        عرض سعر: ${j.quote_egp ?? "لسه"} • عمولة 5%: ${j.commission_egp ?? "-"} • صافي الفني: ${j.payout_egp ?? "-"}</div>
        <label>إسناد لفني معتمد</label>
        <div class="row">
          <select id="assign-${j.id}">
            <option value="">— اختار فني —</option>
            ${approvedCraftsmen.map(c => `<option value="${c.id}" ${j.craftsman_id === c.id ? "selected" : ""}>${esc(c.name)} (${esc(c.service)})</option>`).join("")}
          </select>
          <button class="small" style="flex:none" onclick="assignJob('${j.id}','${esc(j.status)}')">إسناد</button>
        </div></div>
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
      <div class="pro"><div style="flex:1"><b>#${t.id}</b> ${esc(t.role === "customer" ? "عميل" : "فني")} — ${esc(t.name || "")}
        <div class="meta">${esc(t.phone || "")} • ${esc(t.status)}<br>${esc(t.message)}</div></div>
        ${t.status !== "resolved" ? `<button class="small" onclick="setTicket(${t.id})">قفل</button>` : ""}</div>`).join("") || `<p class="note">مفيش تذاكر.</p>`}`;
}

$("aSubmit").onclick = async () => {
  adminCode = $("aCode").value;
  if (!adminCode) return result($("gateResult"), false, "اكتب كود الإدارة الأول.");
  $("aSubmit").disabled = true;
  try {
    await loadPanel();
    $("gate").classList.add("hidden");
    $("panel").classList.remove("hidden");
  } catch {
    adminCode = "";
    result($("gateResult"), false, "كود الإدارة غلط أو اللوحة لسه بتتجهز.");
  } finally { $("aSubmit").disabled = false; }
};
$("aCode").addEventListener("keydown", e => { if (e.key === "Enter") $("aSubmit").click(); });
$("aRefresh").onclick = () => loadPanel().catch(() => result($("aResult"), false, "مش قادرين نحدّث دلوقتي."));
$("aLock").onclick = () => {
  adminCode = ""; $("aCode").value = ""; $("aResult").innerHTML = "";
  $("panel").classList.add("hidden");
  $("gate").classList.remove("hidden");
};

window.setCraftsman = async (id, status) => {
  await rpc("sanay3i_admin_set_craftsman", { p_code: adminCode, p_id: id, p_status: status });
  loadPanel();
};
window.setTicket = async id => {
  await rpc("sanay3i_admin_set_ticket", { p_code: adminCode, p_id: id, p_status: "resolved" });
  loadPanel();
};
window.approvePay = async (id, kind, approve) => {
  await rpc("sanay3i_admin_approve_payment", { p_code: adminCode, p_job: id, p_kind: kind, p_approve: approve });
  loadPanel();
};
window.assignJob = async (id, status) => {
  const craftsman = $("assign-" + id).value;
  if (!craftsman) return alert("اختار فني معتمد الأول.");
  await rpc("sanay3i_admin_set_job", {
    p_code: adminCode, p_id: id, p_status: status, p_quote: null, p_craftsman: craftsman
  });
  loadPanel();
};
window.setJob = async id => {
  const status = prompt("الحالة الجديدة: confirmed / on_the_way / in_progress / awaiting_confirmation / completed / cancelled");
  if (!status) return;
  const quote = prompt("عرض السعر المعتمد بالجنيه (سيبه فاضي لو مفيش تغيير)");
  await rpc("sanay3i_admin_set_job", {
    p_code: adminCode, p_id: id, p_status: status.trim(),
    p_quote: quote ? Number(quote) : null, p_craftsman: null
  });
  loadPanel();
};
