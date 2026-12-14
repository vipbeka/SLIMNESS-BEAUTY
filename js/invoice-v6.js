/* =====================================================================
   SLIMNESS & BEAUTY TECHNOLOGIES — Invoice Templates (4 designs)
   1) receipt  — إيصال كاشير بألوان البراند مضغوط
   2) modern   — عصري ملوّن
   3) minimal  — بسيط احترافي أبيض/أسود
   4) cute     — ناعم بألوان البراند
   ===================================================================== */
(function () {
  'use strict';

  const esc = (s) => s == null ? '' : String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const STATUS_LABELS = {
    pending:'قيد المراجعة', processing:'جاري التجهيز', shipped:'تم الشحن',
    delivered:'تم التسليم', returned:'تم الاسترجاع', cancelled:'ملغي'
  };

  function paymentLabel(o) {
    const m = o.payment_method || 'cod', c = o.payment_channel || '';
    if (m === 'online_full') return `دفع كامل (${c==='vodafone'?'فودافون':c==='instapay'?'انستا باي':'أونلاين'})`;
    if (m === 'cod_deposit') return `استلام + ديبوزت${c?` (${c==='vodafone'?'فودافون':'انستا باي'})`:''}`;
    return 'الدفع عند الاستلام';
  }

  function getItems(order) {
    let items = order.items;
    if (!items || !items.length) {
      items = [{
        product_name: order.product_name,
        quantity: order.quantity || 1,
        unit_price: order.unit_price || 0,
        line_total: (Number(order.unit_price)||0) * (Number(order.quantity)||1)
      }];
    }
    return items;
  }

  function calcTotals(order, items) {
    const subtotal = order.subtotal != null ? order.subtotal : (order.sub_total != null ? order.sub_total : items.reduce((s, it) => s + (Number(it.line_total)||0), 0));
    const discountAmount = Number(order.discount_amount) || 0;
    const shipping = Number(order.shipping_cost || order.shipping) || 0;
    const total = Number(order.total_amount || order.total) || (subtotal - discountAmount + shipping);
    const depositAmount = Number(order.deposit_amount) || 0;
    const remaining = order.payment_method === 'cod_deposit' ? Math.max(0, total - depositAmount) : 0;
    return { subtotal, discountAmount, shipping, total, depositAmount, remaining };
  }

  function getBrand(cfg) {
    cfg = cfg || {};
    // دعم شكلين: cfg.brand.* أو cfg.shop_name مباشرة
    const brand = cfg.brand || {};
    return {
      name: brand.name_ar || cfg.shop_name || 'SLIMNESS & BEAUTY TECHNOLOGIES',
      wa:   brand.whatsapp || cfg.whatsapp_number || '',
      email: brand.email || cfg.email_address || '',
      logo: brand.logo || cfg.logo_url || ''
    };
  }

  // ============================================================
  // 1) Receipt — إيصال كاشير بألوان البراند
  // ============================================================
  const tplReceipt = {
    id: 'receipt',
    name: '🧾 إيصال كاشير',
    desc: 'تصميم مضغوط بألوان البراند - مثل إيصالات المحلات',
    css: `
@page { size: A5; margin: 6mm; }
* { box-sizing: border-box; }
body { margin:0; padding:14px; background:#F4F8FA; font-family:'Cairo',Tahoma,sans-serif; color:#0B1A36; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
.inv-page { display:flex; justify-content:center; }
.inv-1 { width:340px; max-width:100%; background:#fff;
  background-image: repeating-linear-gradient(180deg, transparent 0, transparent 26px, rgba(15,155,168, 0.04) 26px, rgba(15,155,168, 0.04) 27px);
  border:1px solid rgba(15,155,168, 0.22); border-radius:10px; padding:14px 16px; box-shadow:0 10px 30px rgba(15,155,168, 0.18); font-size:12px; line-height:1.6; position:relative; }
.inv-1::before, .inv-1::after { content:''; position:absolute; left:0; right:0; height:10px; background-image: radial-gradient(circle, transparent 5px, #fff 5px); background-size:14px 14px; background-position:-7px 0; }
.inv-1::before { top:-1px; background-image: radial-gradient(circle, #F4F8FA 5px, #fff 5.5px); }
.inv-1::after  { bottom:-1px; background-image: radial-gradient(circle, #F4F8FA 5px, #fff 5.5px); }
.inv-1 h1 { font-size:16px; font-weight:900; color:#0F1D33; margin:0; text-align:center; letter-spacing:-0.3px; }
.inv-1 .logo { width:44px; height:44px; margin:0 auto 4px; display:flex; align-items:center; justify-content:center; font-size:22px; background:linear-gradient(135deg,#3FB8C2,#0F9BA8,#12284F); color:#fff; border-radius:12px; box-shadow:0 4px 10px rgba(15,155,168, 0.3); overflow:hidden; }
.inv-1 .logo img { width:100%; height:100%; object-fit:cover; border-radius:11px; }
.inv-1 .tag { font-size:10.5px; color:#33435C; text-align:center; margin-bottom:6px; }
.inv-1 .meta { background:#F4F8FA; border:1px dashed rgba(15,155,168, 0.3); border-radius:6px; padding:6px 8px; margin:6px 0; }
.inv-1 .row { display:flex; justify-content:space-between; gap:6px; font-size:11px; padding:1.5px 0; color:#1C3766; }
.inv-1 .row span:first-child { color:#33435C; }
.inv-1 .b { font-weight:900; color:#0B1A36; }
.inv-1 .pill { display:inline-block; padding:1px 8px; border-radius:999px; font-size:10px; font-weight:800; }
.inv-1 .pill-pending { background:#fef3c7; color:#92400e; }
.inv-1 .pill-processing { background:#E3F4F6; color:#0B1A36; }
.inv-1 .pill-shipped { background:#dbeafe; color:#1e40af; }
.inv-1 .pill-delivered { background:#d1fae5; color:#065f46; }
.inv-1 .pill-cancelled { background:#fee2e2; color:#991b1b; }
.inv-1 .pill-returned { background:#fef3c7; color:#b45309; }
.inv-1 .perf { height:10px; background-image: linear-gradient(90deg, rgba(15,155,168, 0.45) 50%, transparent 50%); background-size:6px 1px; background-repeat:repeat-x; background-position:center; margin:5px -4px; }
.inv-1 .sec-title { font-weight:900; color:#0F1D33; font-size:11.5px; margin-bottom:3px; }
.inv-1 .addr { padding:5px 8px; background:#F4F8FA; border-radius:5px; font-size:11px; color:#0B1A36; line-height:1.55; margin-top:3px; }
.inv-1 table { width:100%; border-collapse:collapse; font-size:11px; margin-top:3px; }
.inv-1 th { background:#F4F8FA; color:#0F1D33; padding:4px 5px; text-align:right; font-weight:800; font-size:10.5px; border-bottom:1px solid rgba(15,155,168, 0.2); }
.inv-1 td { padding:4px 5px; border-bottom:1px dashed rgba(15,155,168, 0.18); vertical-align:middle; }
.inv-1 .grand { display:flex; justify-content:space-between; padding:6px 8px; margin-top:5px; background:linear-gradient(135deg,#3FB8C2,#12284F); color:#fff; border-radius:6px; font-weight:900; font-size:12.5px; }
.inv-1 .pay-line { display:flex; justify-content:space-between; padding:5px 8px; margin-top:4px; background:#fffbeb; color:#92400e; border:1px dashed #fde68a; border-radius:6px; font-size:11px; font-weight:800; }
.inv-1 .foot { text-align:center; font-size:10.5px; color:#33435C; margin-top:8px; line-height:1.5; }
.inv-1 .bar { margin-top:6px; padding:4px 6px; background:#0B1A36; color:#fff; font-family:'Courier New',monospace; font-size:10px; letter-spacing:1px; border-radius:3px; text-align:center; }
@media print { body { background:#fff !important; padding:0 !important; } .inv-1 { box-shadow:none !important; border:1px solid #3FB8C2 !important; } }`,
    html(o, cfg) {
      const items = getItems(o);
      const t = calcTotals(o, items);
      const br = getBrand(cfg);
      const status = o.shipping_status || 'pending';
      return `<div class="inv-page" id="invoicePrintArea"><div class="inv-1">
        <div class="logo">${br.logo ? `<img src="${esc(br.logo)}">` : '✦'}</div>
        <h1>${esc(br.name)}</h1>
        <div class="tag">أجهزة تخسيس وعلاج طبيعي وتجميل</div>
        <div class="perf"></div>
        <div class="meta">
          <div class="row"><span>رقم الفاتورة</span><span class="b">${esc(o.order_number)}</span></div>
          <div class="row"><span>التاريخ</span><span>${new Date(o.created_at).toLocaleString('ar-EG')}</span></div>
          ${o.order_password?`<div class="row"><span>كود التتبع</span><span class="b">${esc(o.order_password)}</span></div>`:''}
          <div class="row"><span>الحالة</span><span class="pill pill-${status}">${esc(STATUS_LABELS[status]||status)}</span></div>
        </div>
        <div class="sec-title">العميل</div>
        <div class="addr">
          <div><b>${esc(o.full_name||'-')}</b> · ${esc(o.phone||'-')}</div>
          <div>${esc(o.governorate||o.region||'')} - ${esc(o.city||'')} - ${esc(o.address||'')}</div>
        </div>
        <div class="perf"></div>
        <table>
          <thead><tr><th>المنتج</th><th>كمية</th><th>السعر</th><th>الإجمالي</th></tr></thead>
          <tbody>${items.map(it => `<tr>
            <td>${esc(it.product_name||it.name||'-')}${it.selected_color||it.color?` <small style="color:#0F1D33;">(${esc(it.selected_color||it.color)})</small>`:''}</td>
            <td style="text-align:center;">${esc(it.quantity||it.qty||1)}</td>
            <td>${(Number(it.unit_price||it.price)||0).toLocaleString('ar-EG')}</td>
            <td class="b">${(Number(it.line_total) || ((Number(it.unit_price||it.price)||0)*(Number(it.quantity||it.qty)||1))).toLocaleString('ar-EG')}</td>
          </tr>`).join('')}</tbody>
        </table>
        <div class="row"><span>المجموع الفرعي</span><span class="b">${t.subtotal.toLocaleString('ar-EG')} ج.م</span></div>
        ${t.discountAmount>0?`<div class="row" style="color:#16a34a;"><span>الخصم</span><span class="b">- ${t.discountAmount.toLocaleString('ar-EG')} ج.م</span></div>`:''}
        <div class="row"><span>الشحن</span><span class="b">${t.shipping.toLocaleString('ar-EG')} ج.م</span></div>
        <div class="grand"><span>الإجمالي</span><span>${t.total.toLocaleString('ar-EG')} ج.م</span></div>
        ${t.depositAmount>0?`<div class="pay-line"><span>الديبوزت المحول</span><span>${t.depositAmount.toLocaleString('ar-EG')} ج.م</span></div><div class="pay-line"><span>الباقي عند الاستلام</span><span>${t.remaining.toLocaleString('ar-EG')} ج.م</span></div>`:''}
        <div class="row" style="margin-top:5px;"><span>طريقة الدفع</span><span class="b">${esc(paymentLabel(o))}</span></div>
        ${o.promo_code?`<div class="row"><span>كوبون</span><span class="b">${esc(o.promo_code)}</span></div>`:''}
        <div class="perf"></div>
        <div class="foot">
          شكراً لتسوقك من ${esc(br.name)} <br>
          ${br.wa ? `للاستفسار واتساب: ${esc(br.wa)}` : ''}
          <div class="bar">|||| ${esc(o.order_number)} ||||</div>
        </div>
      </div></div>`;
    }
  };

  // ============================================================
  // 2) Modern — عصري ملوّن
  // ============================================================
  const tplModern = {
    id: 'modern',
    name: ' عصري ملوّن',
    desc: 'تصميم حديث بهيدر متدرج وقصاصات معلومات أنيقة',
    css: `
@page { size: A5; margin: 6mm; }
* { box-sizing:border-box; }
body { margin:0; padding:14px; background:#E3F4F6; font-family:'Cairo',Tahoma,sans-serif; color:#0f172a; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
.inv-2 { max-width:380px; margin:0 auto; background:#fff; border-radius:14px; overflow:hidden; box-shadow:0 14px 40px rgba(18,40,79, 0.18); font-size:12px; line-height:1.55; }
.inv-2 .head { background:linear-gradient(135deg,#12284F 0%,#0F9BA8 60%,#3FB8C2 100%); color:#fff; padding:14px 16px; position:relative; }
.inv-2 .head::after { content:''; position:absolute; bottom:-1px; left:0; right:0; height:8px; background:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 8'><path d='M0 0 L10 8 L20 0 L30 8 L40 0 L50 8 L60 0 Z' fill='%23fff'/></svg>"); background-size:14px 8px; background-repeat:repeat-x; }
.inv-2 .h-row { display:flex; justify-content:space-between; align-items:center; gap:8px; }
.inv-2 .logo { width:44px; height:44px; border-radius:12px; background:rgba(255,255,255,0.22); display:flex; align-items:center; justify-content:center; font-size:22px; overflow:hidden; }
.inv-2 .logo img { width:100%; height:100%; object-fit:cover; border-radius:11px; }
.inv-2 .shop-n { font-size:16px; font-weight:900; }
.inv-2 .num { background:rgba(255,255,255,0.22); padding:4px 10px; border-radius:999px; font-size:10.5px; font-weight:800; }
.inv-2 .body { padding:14px 16px 8px; }
.inv-2 .grid { display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:10px; }
.inv-2 .chip { background:#E3F4F6; border:1px solid #D6E6EC; border-radius:8px; padding:5px 8px; }
.inv-2 .chip .l { color:#33435C; font-size:9.5px; font-weight:700; }
.inv-2 .chip .v { color:#0f172a; font-weight:800; font-size:11.5px; }
.inv-2 .pill { display:inline-block; padding:1px 8px; border-radius:999px; font-size:10px; font-weight:800; }
.inv-2 .pill-pending { background:#fef3c7; color:#92400e; }
.inv-2 .pill-processing { background:#E3F4F6; color:#0B1A36; }
.inv-2 .pill-shipped { background:#dbeafe; color:#1e40af; }
.inv-2 .pill-delivered { background:#d1fae5; color:#065f46; }
.inv-2 .pill-cancelled { background:#fee2e2; color:#991b1b; }
.inv-2 .pill-returned { background:#fef3c7; color:#b45309; }
.inv-2 .sec-t { font-size:11.5px; font-weight:900; color:#0F1D33; margin:8px 0 5px; padding-right:8px; border-right:3px solid #0F9BA8; }
.inv-2 table { width:100%; border-collapse:collapse; font-size:11px; }
.inv-2 th { background:#E3F4F6; color:#0B1A36; padding:5px 6px; font-size:10.5px; text-align:right; }
.inv-2 td { padding:5px 6px; border-bottom:1px dashed rgba(15,155,168, 0.15); }
.inv-2 .totals { background:#E3F4F6; padding:8px 10px; border-radius:8px; margin-top:8px; }
.inv-2 .row { display:flex; justify-content:space-between; padding:1.5px 0; font-size:11px; color:#1C3766; }
.inv-2 .row .b { font-weight:900; color:#0f172a; }
.inv-2 .grand { display:flex; justify-content:space-between; padding:8px 10px; margin-top:6px; background:linear-gradient(135deg,#12284F,#0F9BA8); color:#fff; border-radius:8px; font-weight:900; font-size:13px; }
.inv-2 .pay { display:flex; justify-content:space-between; padding:6px 10px; margin-top:6px; background:#fffbeb; color:#92400e; border:1px dashed #fde68a; border-radius:8px; font-size:11px; font-weight:800; }
.inv-2 .ft { text-align:center; padding:8px 10px 12px; color:#33435C; font-size:10.5px; }
@media print { body { background:#fff !important; padding:0 !important; } .inv-2 { box-shadow:none !important; border:1px solid #D6E6EC !important; } }`,
    html(o, cfg) {
      const items = getItems(o);
      const t = calcTotals(o, items);
      const br = getBrand(cfg);
      const status = o.shipping_status || 'pending';
      const dateStr = new Date(o.created_at || Date.now()).toLocaleString('ar-EG', { dateStyle:'short', timeStyle:'short' });
      return `<div id="invoicePrintArea"><div class="inv-2">
        <div class="head">
          <div class="h-row">
            <div class="logo">${br.logo ? `<img src="${esc(br.logo)}">` : '✦'}</div>
            <div style="flex:1;text-align:center;">
              <div class="shop-n">${esc(br.name)}</div>
              <div style="font-size:10.5px;opacity:0.9;">فاتورة طلب</div>
            </div>
            <div class="num">#${esc(o.order_number)}</div>
          </div>
        </div>
        <div class="body">
          <div class="grid">
            <div class="chip"><div class="l">التاريخ</div><div class="v">${esc(dateStr)}</div></div>
            <div class="chip"><div class="l">كود التتبع</div><div class="v">${esc(o.order_password||'-')}</div></div>
            <div class="chip"><div class="l">الحالة</div><div class="v"><span class="pill pill-${status}">${esc(STATUS_LABELS[status]||status)}</span></div></div>
            <div class="chip"><div class="l">الدفع</div><div class="v" style="font-size:10.5px;">${esc(paymentLabel(o))}</div></div>
          </div>
          <div class="sec-t">بيانات العميل</div>
          <div class="chip" style="margin-bottom:8px;">
            <div style="font-weight:800;color:#0f172a;">${esc(o.full_name||'-')} • ${esc(o.phone||'-')}</div>
            <div style="font-size:10.5px;color:#1C3766;margin-top:2px;">${esc(o.governorate||o.region||'-')} — ${esc(o.city||'-')} — ${esc(o.address||'-')}</div>
          </div>
          <div class="sec-t">المنتجات (${items.length})</div>
          <table>
            <thead><tr><th>المنتج</th><th style="text-align:center;width:30px;">عدد</th><th style="text-align:left;width:60px;">السعر</th></tr></thead>
            <tbody>${items.map(it=>{
              const tot = it.line_total != null ? it.line_total : (Number(it.unit_price||it.price||0)*Number(it.quantity||it.qty||1));
              const variant = it.selected_color||it.color ? `<span style="display:inline-block;background:#E3F4F6;color:#0B1A36;padding:1px 6px;border-radius:5px;font-size:9.5px;font-weight:800;margin-right:4px;">${esc(it.selected_color||it.color)}</span>` : '';
              return `<tr><td style="font-weight:700;">${esc(it.product_name||it.name||'-')} ${variant}</td><td style="text-align:center;">×${it.quantity||it.qty||1}</td><td style="text-align:left;font-weight:800;color:#0F1D33;">${(Number(tot)||0).toLocaleString('ar-EG')}</td></tr>`;
            }).join('')}</tbody>
          </table>
          <div class="totals">
            <div class="row"><span>المجموع الفرعي</span><span class="b">${(t.subtotal||0).toLocaleString('ar-EG')} ج.م</span></div>
            ${t.discountAmount>0?`<div class="row" style="color:#dc2626;"><span>الخصم</span><span class="b">- ${t.discountAmount.toLocaleString('ar-EG')} ج.م</span></div>`:''}
            <div class="row"><span>الشحن</span><span class="b">${t.shipping.toLocaleString('ar-EG')} ج.م</span></div>
          </div>
          <div class="grand"><span>الإجمالي النهائي</span><span>${(t.total||0).toLocaleString('ar-EG')} ج.م</span></div>
          ${t.depositAmount>0?`<div class="pay"><span>ديبوزت / الباقي</span><span>${t.depositAmount.toLocaleString('ar-EG')} / ${t.remaining.toLocaleString('ar-EG')} ج.م</span></div>`:''}
        </div>
        <div class="ft">شكراً لثقتك  ${br.wa?`• 📱 ${esc(br.wa)}`:''}</div>
      </div></div>`;
    }
  };

  // ============================================================
  // 3) Minimal — بسيط احترافي
  // ============================================================
  const tplMinimal = {
    id: 'minimal',
    name: '📄 بسيط احترافي',
    desc: 'تصميم رسمي أبيض/أسود بنغمة جدية',
    css: `
@page { size: A5; margin: 8mm; }
* { box-sizing:border-box; }
body { margin:0; padding:14px; background:#fff; font-family:'Cairo',Tahoma,sans-serif; color:#111; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
.inv-3 { max-width:380px; margin:0 auto; background:#fff; border:2px solid #111; padding:14px 16px; font-size:12px; line-height:1.55; }
.inv-3 .head { display:flex; justify-content:space-between; align-items:center; padding-bottom:10px; border-bottom:2px solid #111; margin-bottom:10px; }
.inv-3 .left h1 { font-size:18px; font-weight:900; margin:0; letter-spacing:-0.5px; }
.inv-3 .left .sub { font-size:10.5px; color:#666; margin-top:2px; }
.inv-3 .logo { width:40px; height:40px; background:#111; color:#fff; display:flex; align-items:center; justify-content:center; font-size:20px; border-radius:6px; overflow:hidden; }
.inv-3 .logo img { width:100%; height:100%; object-fit:cover; }
.inv-3 .meta { display:grid; grid-template-columns:1fr 1fr; gap:0; margin-bottom:10px; }
.inv-3 .meta > div { padding:5px 0; font-size:11px; }
.inv-3 .meta .l { color:#666; font-weight:700; }
.inv-3 .meta .v { font-weight:800; color:#111; }
.inv-3 .sec { padding:8px 0; border-bottom:1px dashed #ccc; }
.inv-3 .sec-t { font-size:10.5px; text-transform:uppercase; letter-spacing:1px; color:#666; font-weight:900; margin-bottom:5px; }
.inv-3 .v-line { font-size:11.5px; color:#111; }
.inv-3 table { width:100%; border-collapse:collapse; font-size:11px; margin-top:5px; }
.inv-3 th { background:#111; color:#fff; padding:5px 6px; text-align:right; font-size:10.5px; }
.inv-3 td { padding:5px 6px; border-bottom:1px dashed #ccc; }
.inv-3 .totals { padding:8px 0; }
.inv-3 .row { display:flex; justify-content:space-between; padding:2px 0; font-size:11.5px; }
.inv-3 .row .b { font-weight:900; }
.inv-3 .grand { display:flex; justify-content:space-between; padding:8px 0; margin-top:5px; border-top:2px solid #111; border-bottom:2px solid #111; font-weight:900; font-size:14px; }
.inv-3 .pay { display:flex; justify-content:space-between; padding:6px 8px; margin-top:6px; background:#f4f4f4; font-size:11px; font-weight:800; }
.inv-3 .ft { text-align:center; margin-top:10px; padding-top:8px; border-top:1px dashed #ccc; color:#666; font-size:10.5px; }
@media print { body { background:#fff !important; padding:0 !important; } }`,
    html(o, cfg) {
      const items = getItems(o);
      const t = calcTotals(o, items);
      const br = getBrand(cfg);
      const dateStr = new Date(o.created_at || Date.now()).toLocaleString('ar-EG', { dateStyle:'short', timeStyle:'short' });
      return `<div id="invoicePrintArea"><div class="inv-3">
        <div class="head">
          <div class="left"><h1>${esc(br.name)}</h1><div class="sub">INVOICE • فاتورة</div></div>
          <div class="logo">${br.logo ? `<img src="${esc(br.logo)}">` : '⬛'}</div>
        </div>
        <div class="meta">
          <div><span class="l">رقم الطلب: </span><span class="v">#${esc(o.order_number)}</span></div>
          <div><span class="l">التاريخ: </span><span class="v">${esc(dateStr)}</span></div>
          ${o.order_password?`<div><span class="l">كود التتبع: </span><span class="v">${esc(o.order_password)}</span></div>`:''}
          <div><span class="l">الحالة: </span><span class="v">${esc(STATUS_LABELS[o.shipping_status]||o.shipping_status||'-')}</span></div>
        </div>
        <div class="sec">
          <div class="sec-t">العميل</div>
          <div class="v-line"><strong>${esc(o.full_name||'-')}</strong> — ${esc(o.phone||'-')}</div>
          <div class="v-line" style="color:#666;font-size:10.5px;margin-top:2px;">${esc(o.governorate||o.region||'-')} / ${esc(o.city||'-')} — ${esc(o.address||'-')}</div>
        </div>
        <div class="sec">
          <div class="sec-t">المنتجات (${items.length})</div>
          <table>
            <thead><tr><th>المنتج</th><th style="text-align:center;width:30px;">عدد</th><th style="text-align:left;width:70px;">السعر</th></tr></thead>
            <tbody>${items.map(it=>{
              const tot = it.line_total != null ? it.line_total : (Number(it.unit_price||it.price||0)*Number(it.quantity||it.qty||1));
              const variant = it.selected_color||it.color ? ` (${esc(it.selected_color||it.color)})` : '';
              return `<tr><td>${esc(it.product_name||it.name||'-')}${variant}</td><td style="text-align:center;">×${it.quantity||it.qty||1}</td><td style="text-align:left;font-weight:800;">${(Number(tot)||0).toLocaleString('ar-EG')}</td></tr>`;
            }).join('')}</tbody>
          </table>
        </div>
        <div class="totals">
          <div class="row"><span>المجموع الفرعي</span><span class="b">${(t.subtotal||0).toLocaleString('ar-EG')} ج.م</span></div>
          ${t.discountAmount>0?`<div class="row"><span>الخصم</span><span class="b">- ${t.discountAmount.toLocaleString('ar-EG')} ج.م</span></div>`:''}
          <div class="row"><span>الشحن</span><span class="b">${t.shipping.toLocaleString('ar-EG')} ج.م</span></div>
          <div class="grand"><span>TOTAL</span><span>${(t.total||0).toLocaleString('ar-EG')} ج.م</span></div>
          ${t.depositAmount>0?`<div class="row" style="margin-top:5px;"><span>ديبوزت</span><span class="b">${t.depositAmount.toLocaleString('ar-EG')} ج.م</span></div><div class="row"><span>الباقي عند الاستلام</span><span class="b">${t.remaining.toLocaleString('ar-EG')} ج.م</span></div>`:''}
          <div class="pay"><span>طريقة الدفع</span><span>${esc(paymentLabel(o))}</span></div>
        </div>
        <div class="ft">شكراً لثقتك ${br.wa?`• ${esc(br.wa)}`:''}</div>
      </div></div>`;
    }
  };

  // ============================================================
  // 4) Cute — ناعم بألوان البراند
  // ============================================================
  const tplCute = {
    id: 'cute',
    name: '💠 ناعم بألوان البراند',
    desc: 'تصميم ناعم بلمسة دافئة — مناسب لأجهزة التجميل والعناية',
    css: `
@page { size: A5; margin: 6mm; }
* { box-sizing:border-box; }
body { margin:0; padding:14px; background:#fff5f7; font-family:'Cairo',Tahoma,sans-serif; color:#071226; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
.inv-4 { max-width:370px; margin:0 auto; background:#fff; border:2px dashed #3FB8C2; border-radius:18px; padding:14px 16px; box-shadow:0 10px 28px rgba(15,155,168, 0.18); font-size:12px; line-height:1.55; position:relative; }
.inv-4::before { content:'♥ ♥ ♥'; position:absolute; top:-12px; left:50%; transform:translateX(-50%); background:#fff; padding:0 10px; color:#0A7480; font-size:14px; letter-spacing:6px; }
.inv-4 .head { text-align:center; padding-bottom:8px; border-bottom:1px dashed #3FB8C2; margin-bottom:8px; }
.inv-4 .logo { width:48px; height:48px; margin:0 auto 4px; border-radius:50%; background:linear-gradient(135deg,#D6E6EC,#3FB8C2); display:flex; align-items:center; justify-content:center; font-size:22px; color:#071226; overflow:hidden; }
.inv-4 .logo img { width:100%; height:100%; object-fit:cover; border-radius:50%; }
.inv-4 h1 { font-size:16px; font-weight:900; margin:0; color:#071226; }
.inv-4 .sub { font-size:10.5px; color:#0F1D33; margin-top:2px; font-style:italic; }
.inv-4 .meta { background:#E3F4F6; border-radius:10px; padding:8px 10px; margin-bottom:8px; }
.inv-4 .row { display:flex; justify-content:space-between; padding:1.5px 0; font-size:11px; color:#071226; }
.inv-4 .row .l { color:#0F1D33; font-weight:700; }
.inv-4 .row .b { font-weight:900; }
.inv-4 .pill { display:inline-block; padding:1px 8px; border-radius:999px; font-size:10px; font-weight:800; }
.inv-4 .pill-pending { background:#fef3c7; color:#92400e; }
.inv-4 .pill-processing { background:#E3F4F6; color:#0B1A36; }
.inv-4 .pill-shipped { background:#dbeafe; color:#1e40af; }
.inv-4 .pill-delivered { background:#d1fae5; color:#065f46; }
.inv-4 .pill-cancelled { background:#fee2e2; color:#991b1b; }
.inv-4 .sec-t { font-size:11.5px; font-weight:900; color:#0F1D33; margin:6px 0 5px; }
.inv-4 .sec-t::before { content:'✦ '; }
.inv-4 .addr { padding:6px 8px; background:#E3F4F6; border-radius:8px; font-size:11px; line-height:1.6; }
.inv-4 table { width:100%; border-collapse:collapse; font-size:11px; }
.inv-4 th { background:#E3F4F6; color:#071226; padding:5px 6px; font-size:10.5px; text-align:right; border-radius:5px 5px 0 0; }
.inv-4 td { padding:5px 6px; border-bottom:1px dashed #D6E6EC; }
.inv-4 .grand { display:flex; justify-content:space-between; padding:8px 10px; margin-top:6px; background:linear-gradient(135deg,#0F9BA8,#3FB8C2); color:#fff; border-radius:10px; font-weight:900; font-size:13px; }
.inv-4 .pay { display:flex; justify-content:space-between; padding:6px 10px; margin-top:5px; background:#E3F4F6; color:#071226; border:1px dashed #3FB8C2; border-radius:8px; font-size:11px; font-weight:800; }
.inv-4 .ft { text-align:center; padding-top:8px; margin-top:8px; border-top:1px dashed #3FB8C2; }
.inv-4 .ft .t { font-size:12px; font-weight:900; color:#0F1D33; }
.inv-4 .ft .s { font-size:10.5px; color:#0A7480; margin-top:2px; }
@media print { body { background:#fff !important; padding:0 !important; } .inv-4 { box-shadow:none !important; } }`,
    html(o, cfg) {
      const items = getItems(o);
      const t = calcTotals(o, items);
      const br = getBrand(cfg);
      const dateStr = new Date(o.created_at || Date.now()).toLocaleString('ar-EG', { dateStyle:'short', timeStyle:'short' });
      const status = o.shipping_status || 'pending';
      return `<div id="invoicePrintArea"><div class="inv-4">
        <div class="head">
          <div class="logo">${br.logo ? `<img src="${esc(br.logo)}">` : '✦'}</div>
          <h1>${esc(br.name)}</h1>
          <div class="sub">أجهزة أصلية بضمان</div>
        </div>
        <div class="meta">
          <div class="row"><span class="l">رقم الطلب</span><span class="b">#${esc(o.order_number)}</span></div>
          <div class="row"><span class="l">التاريخ</span><span>${esc(dateStr)}</span></div>
          ${o.order_password?`<div class="row"><span class="l">كود التتبع</span><span class="b">${esc(o.order_password)}</span></div>`:''}
          <div class="row"><span class="l">الحالة</span><span class="pill pill-${status}">${esc(STATUS_LABELS[status]||status)}</span></div>
        </div>
        <div class="sec-t">حبيبنا العميل</div>
        <div class="addr">
          <strong>${esc(o.full_name||'-')}</strong> — ${esc(o.phone||'-')}<br>
          <span style="font-size:10.5px;color:#0F1D33;">${esc(o.governorate||o.region||'-')} - ${esc(o.city||'-')}<br>${esc(o.address||'-')}</span>
        </div>
        <div class="sec-t">المنتجات (${items.length})</div>
        <table>
          <thead><tr><th>المنتج</th><th style="text-align:center;width:30px;">عدد</th><th style="text-align:left;width:60px;">السعر</th></tr></thead>
          <tbody>${items.map(it=>{
            const tot = it.line_total != null ? it.line_total : (Number(it.unit_price||it.price||0)*Number(it.quantity||it.qty||1));
            const variant = it.selected_color||it.color ? `<div style="font-size:9.5px;color:#0F1D33;font-weight:700;margin-top:1px;">💕 ${esc(it.selected_color||it.color)}</div>` : '';
            return `<tr><td style="font-weight:700;">${esc(it.product_name||it.name||'-')}${variant}</td><td style="text-align:center;">×${it.quantity||it.qty||1}</td><td style="text-align:left;font-weight:800;color:#0F1D33;">${(Number(tot)||0).toLocaleString('ar-EG')}</td></tr>`;
          }).join('')}</tbody>
        </table>
        <div class="row" style="margin-top:6px;"><span class="l">المجموع الفرعي</span><span class="b">${(t.subtotal||0).toLocaleString('ar-EG')} ج.م</span></div>
        ${t.discountAmount>0?`<div class="row" style="color:#dc2626;"><span class="l">الخصم</span><span class="b">- ${t.discountAmount.toLocaleString('ar-EG')} ج.م</span></div>`:''}
        <div class="row"><span class="l">الشحن</span><span class="b">${t.shipping.toLocaleString('ar-EG')} ج.م</span></div>
        <div class="grand"><span>الإجمالي </span><span>${(t.total||0).toLocaleString('ar-EG')} ج.م</span></div>
        ${t.depositAmount>0?`<div class="row" style="margin-top:4px;"><span class="l">ديبوزت</span><span class="b">${t.depositAmount.toLocaleString('ar-EG')} ج.م</span></div><div class="row"><span class="l">الباقي عند الاستلام</span><span class="b">${t.remaining.toLocaleString('ar-EG')} ج.م</span></div>`:''}
        <div class="pay"><span>طريقة الدفع</span><span>${esc(paymentLabel(o))}</span></div>
        <div class="ft">
          <div class="t">شكراً من قلبنا </div>
          <div class="s">${br.wa?`📱 ${esc(br.wa)}`:'نتمنالك يوم سعيد 🌷'}</div>
        </div>
      </div></div>`;
    }
  };

  // ============================================================
  // Registry + Public API
  // ============================================================
  const TEMPLATES = {
    receipt: tplReceipt,
    modern:  tplModern,
    minimal: tplMinimal,
    cute:    tplCute
  };

  function pickTemplate(cfg) {
    const id = (cfg && cfg.invoice_template) || 'receipt';
    return TEMPLATES[id] || tplReceipt;
  }

  window.RodyInvoice = {
    listTemplates() {
      return Object.values(TEMPLATES).map(t => ({ id: t.id, name: t.name, desc: t.desc }));
    },
    generateHTML(order, cfg) {
      const t = pickTemplate(cfg || {});
      return t.html(order, cfg || {});
    },
    generateCSS(cfg) {
      const t = pickTemplate(cfg || {});
      return t.css;
    },
    async openPrintWindow(order, cfg) {
      const html = this.generateHTML(order, cfg);
      const css = this.generateCSS(cfg);
      const w = window.open('', '_blank', 'width=440,height=760');
      if (!w) { alert('اسمح بالنوافذ المنبثقة لطباعة الفاتورة'); return null; }
      w.document.write(`<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="UTF-8"><title>فاتورة ${esc(order.order_number||'')}</title>
        <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet">
        <style>${css}
@media print { .no-print { display:none !important; } }
        </style></head><body>${html}
        <div class="no-print" style="text-align:center;margin-top:14px;display:flex;gap:8px;justify-content:center;">
          <button onclick="window.print()" style="padding:10px 20px;background:linear-gradient(135deg,#12284F,#0F9BA8);color:#fff;border:none;border-radius:10px;font-weight:800;cursor:pointer;font-family:Cairo;font-size:13px;">🖨️ طباعة / حفظ PDF</button>
          <button onclick="window.close()" style="padding:10px 20px;background:#e5e7eb;color:#0f172a;border:none;border-radius:10px;font-weight:800;cursor:pointer;font-family:Cairo;font-size:13px;">إغلاق</button>
        </div></body></html>`);
      w.document.close();
      setTimeout(() => { try { w.focus(); } catch(e){} }, 600);
      return w;
    }
  };
})();
