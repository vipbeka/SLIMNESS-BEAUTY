/* =====================================================================
   SLIMNESS & BEAUTY TECHNOLOGIES — Brevo Email Integration
   - يبعت إيميلات تأكيد الطلب، تحديث الحالة، الديبوزت، الاسترجاع
   - الإعدادات بتيجي من settings.email في Supabase
   ===================================================================== */
(function () {
  'use strict';

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function getCfg() {
    const s = (window.NanoStore && NanoStore.getSettings()) || {};
    const e = s.email || {};
    const brand = s.brand || {};
    return {
      apiKey:      (e.brevo_api_key || '').trim(),
      senderEmail: (e.brevo_sender_email || '').trim(),
      senderName:  (e.brevo_sender_name || brand.name_ar || 'SLIMNESS & BEAUTY TECHNOLOGIES').trim(),
      shopName:    brand.name_ar || 'SLIMNESS & BEAUTY TECHNOLOGIES',
      whatsapp:    String(brand.whatsapp || '').replace(/\D/g, ''),
      ownerEmail:  (e.owner_email || '').trim(),
      flags:       e
    };
  }

  function isConfigured(c) { return !!(c && c.apiKey && c.senderEmail); }

  function shell(title, intro, content, footer, cfg) {
    const shopName = cfg.shopName;
    return `<div dir="rtl" style="margin:0;padding:0;background:#F4F8FA;font-family:'Cairo',Tahoma,Arial,sans-serif;">
      <div style="max-width:700px;margin:0 auto;padding:28px 16px;">
        <div style="background:#ffffff;border:1px solid #3FB8C2;border-radius:24px;overflow:hidden;box-shadow:0 12px 40px rgba(15,155,168, 0.18);">
          <div style="padding:28px 28px 18px;background:linear-gradient(135deg,#3FB8C2 0%,#0F9BA8 50%,#12284F 100%);color:#fff;">
            <div style="display:inline-block;padding:6px 14px;border-radius:999px;background:rgba(255,255,255,0.22);font-size:13px;font-weight:700;margin-bottom:12px;">${esc(shopName)}</div>
            <h1 style="margin:0 0 6px;font-size:24px;line-height:1.4;">${esc(title)}</h1>
            <div style="font-size:15px;line-height:1.85;opacity:0.96;">${intro}</div>
          </div>
          <div style="padding:24px 28px;background:#fff;">
            ${content}
            <div style="margin-top:18px;padding:16px 18px;border-radius:14px;background:#F4F8FA;border:1px solid #D6E6EC;color:#071226;font-size:14px;line-height:1.85;">${footer}</div>
          </div>
          <div style="padding:16px 28px;background:#F4F8FA;border-top:1px solid #D6E6EC;color:#33435C;font-size:12.5px;text-align:center;">
            رسالة من <strong style="color:#0F1D33;">${esc(shopName)}</strong>  أجهزة أصلية بضمان
          </div>
        </div>
      </div>
    </div>`;
  }

  function itemsTable(items) {
    if (!items || !items.length) return '';
    const rows = items.map(it => `<tr>
      <td style="padding:9px 12px;border:1px solid #D6E6EC;">${esc(it.product_name || it.name || '-')}${it.selected_color || it.color ? ` <small style="color:#0F1D33;">(${esc(it.selected_color || it.color)})</small>` : ''}${it.made_to_order ? ' <small style="color:#071226;">[بالحجز]</small>' : ''}</td>
      <td style="padding:9px 12px;border:1px solid #D6E6EC;text-align:center;">${esc(it.quantity || it.qty || 1)}</td>
      <td style="padding:9px 12px;border:1px solid #D6E6EC;">${(it.unit_price || it.price || 0).toLocaleString('ar-EG')} ج.م</td>
      <td style="padding:9px 12px;border:1px solid #D6E6EC;font-weight:700;">${(it.line_total || ((it.unit_price || it.price || 0) * (it.quantity || it.qty || 1))).toLocaleString('ar-EG')} ج.م</td>
    </tr>`).join('');
    return `<table style="width:100%;border-collapse:collapse;margin-top:10px;">
      <thead><tr>
        <th style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;color:#0F1D33;">المنتج</th>
        <th style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;color:#0F1D33;">الكمية</th>
        <th style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;color:#0F1D33;">السعر</th>
        <th style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;color:#0F1D33;">الإجمالي</th>
      </tr></thead><tbody>${rows}</tbody></table>`;
  }

  function orderSummary(order) {
    const rows = `
      <tr><td style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;font-weight:700;">رقم الطلب</td><td style="padding:9px 12px;border:1px solid #D6E6EC;">${esc(order.order_number)}</td></tr>
      <tr><td style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;font-weight:700;">كلمة سر التتبع</td><td style="padding:9px 12px;border:1px solid #D6E6EC;letter-spacing:3px;font-weight:900;color:#0F1D33;">${esc(order.order_password)}</td></tr>
      <tr><td style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;font-weight:700;">المبلغ الإجمالي</td><td style="padding:9px 12px;border:1px solid #D6E6EC;font-weight:800;">${(order.total_amount || order.total || 0).toLocaleString('ar-EG')} ج.م</td></tr>
      <tr><td style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;font-weight:700;">العنوان</td><td style="padding:9px 12px;border:1px solid #D6E6EC;">${esc(order.governorate || order.region || '')} - ${esc(order.city)} - ${esc(order.address)}</td></tr>
      <tr><td style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;font-weight:700;">الموبايل</td><td style="padding:9px 12px;border:1px solid #D6E6EC;">${esc(order.phone)}</td></tr>`;
    return `<table style="width:100%;border-collapse:collapse;border-radius:12px;overflow:hidden;">${rows}</table>${itemsTable(order.items || [])}`;
  }

  async function sendRaw(toEmail, toName, subject, html, text) {
    const cfg = getCfg();
    if (!isConfigured(cfg)) return { ok: false, reason: 'NOT_CONFIGURED' };
    const payload = {
      sender: { email: cfg.senderEmail, name: cfg.senderName },
      to: [{ email: toEmail, name: toName || toEmail }],
      subject, htmlContent: html, textContent: text || subject
    };
    try {
      const r = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'api-key': cfg.apiKey },
        body: JSON.stringify(payload)
      });
      if (!r.ok) {
        const txt = await r.text().catch(() => '');
        return { ok: false, reason: 'API_ERROR', details: txt };
      }
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'NETWORK', details: e.message }; }
  }

  window.RodyEmail = {
    isConfigured() { return isConfigured(getCfg()); },
    getConfig: getCfg,
    async sendOwnerTest(toEmail) {
      const cfg = getCfg();
      const destination = (toEmail || cfg.ownerEmail || '').trim();
      if (!destination) return { ok: false, reason: 'NO_OWNER_EMAIL' };
      const intro = `هذه رسالة اختبار لتنبيه مالك متجر <strong>${esc(cfg.shopName)}</strong> عند وصول طلب جديد.`;
      const content = `<div style="padding:16px;border:1px solid #3FB8C2;background:#fffaf0;border-radius:12px;line-height:1.9;">إذا وصلت هذه الرسالة، فإعداد تنبيه المالك يعمل بنجاح. عند إنشاء طلب جديد سيتم إرسال تفاصيله إلى هذا البريد.</div>`;
      const html = shell('🔔 اختبار تنبيه المالك', intro, content, 'هذه رسالة اختبار فقط وليست طلبًا حقيقيًا.', cfg);
      return sendRaw(destination, cfg.senderName || cfg.shopName, `${cfg.shopName} | اختبار تنبيه طلب جديد`, html, 'Owner new-order notification test');
    },
    async sendTest(toEmail) {
      const cfg = getCfg();
      const intro = `هذه رسالة اختبار من <strong>${esc(cfg.shopName)}</strong> `;
      const html = shell('🧪 رسالة اختبار', intro, '<p>الإعدادات شغّالة بنجاح وممكن تستقبل إشعارات الأوردرات والاسترجاعات هنا </p>', 'لو وصلتك دي يبقى كل شيء تمام!', cfg);
      return sendRaw(toEmail, '', `${cfg.shopName} | اختبار إيميل`, html, 'Test Email');
    },
    async sendOwnerNewOrderEmail(order) {
      const cfg = getCfg();
      const destination = cfg.ownerEmail;
      if (!destination) return { ok: false, reason: 'NO_OWNER_EMAIL' };
      if (!order) return { ok: false, reason: 'NO_ORDER' };
      const intro = `وصل طلب جديد إلى <strong>${esc(cfg.shopName)}</strong> ويحتاج إلى المراجعة.`;
      const footer = `<strong>الحالة الحالية:</strong> قيد المراجعة — يمكنك متابعة الطلب من لوحة التحكم.`;
      const html = shell('🔔 طلب جديد يحتاج للمراجعة', intro, orderSummary(order), footer, cfg);
      return sendRaw(destination, cfg.senderName || cfg.shopName, `${cfg.shopName} | 🔔 طلب جديد #${order.order_number}`, html, `New order ${order.order_number}`);
    },
    async sendOrderConfirmation(order) {
      if (!order || !order.email) return { ok: false, reason: 'NO_EMAIL' };
      const cfg = getCfg();
      const intro = `أهلاً <strong>${esc(order.full_name)}</strong>، شكراً جزيلاً على طلبك من <strong>${esc(cfg.shopName)}</strong>! <br>تم استلام طلبك بنجاح وهنتواصل معاك قريباً لتأكيده.`;
      const footer = `<strong>احفظ بياناتك:</strong> رقم الطلب <strong>${esc(order.order_number)}</strong> وكلمة السر <strong>${esc(order.order_password)}</strong> علشان تقدر تتبع طلبك.`;
      const html = shell('🛍️ تم استلام طلبك بنجاح!', intro, orderSummary(order), footer, cfg);
      return sendRaw(order.email, order.full_name, `${cfg.shopName} | تأكيد الطلب #${order.order_number}`, html, `تم استلام طلبك ${order.order_number}`);
    },
    async sendProcessingEmail(order) {
      if (!order || !order.email) return { ok: false, reason: 'NO_EMAIL' };
      const cfg = getCfg();
      const intro = `<strong>${esc(order.full_name)}</strong>، طلبك دلوقتي بقى <strong style="color:#071226;">جاري التجهيز</strong> 🛠️<br>إحنا بنحضّر طلبك بكل عناية وهنبعتهولك في أقرب وقت!`;
      const html = shell('🛠️ طلبك جاري التجهيز', intro, orderSummary(order), 'هنبعتلك إشعار تاني فور شحن الطلب ', cfg);
      return sendRaw(order.email, order.full_name, `${cfg.shopName} | 🛠️ طلبك جاري التجهيز - #${order.order_number}`, html, '');
    },
    async sendShippedEmail(order) {
      if (!order || !order.email) return { ok: false, reason: 'NO_EMAIL' };
      const cfg = getCfg();
      const intro = `<strong>${esc(order.full_name)}</strong>، طلبك دلوقتي في الطريق! 🚚`;
      const html = shell('🚚 طلبك في الطريق!', intro, orderSummary(order), 'هيتواصل معاك مندوب الشحن قريباً.', cfg);
      return sendRaw(order.email, order.full_name, `${cfg.shopName} | 🚚 طلبك في الطريق - #${order.order_number}`, html, '');
    },
    async sendDeliveredEmail(order) {
      if (!order || !order.email) return { ok: false, reason: 'NO_EMAIL' };
      const cfg = getCfg();
      const intro = `<strong>${esc(order.full_name)}</strong>، شكراً إنك اخترت <strong>${esc(cfg.shopName)}</strong> `;
      const html = shell('✅ تم تسليم طلبك بنجاح', intro, orderSummary(order), 'يا ريت تشارك تجربتك معانا ', cfg);
      return sendRaw(order.email, order.full_name, `${cfg.shopName} | ✅ تم التسليم - #${order.order_number}`, html, '');
    },
    async sendCancelledEmail(order) {
      if (!order || !order.email) return { ok: false, reason: 'NO_EMAIL' };
      const cfg = getCfg();
      const intro = `<strong>${esc(order.full_name)}</strong>، نأسف لإبلاغك بإلغاء طلبك.`;
      const content = `<table style="width:100%;border-collapse:collapse;"><tr><td style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;font-weight:700;">رقم الطلب</td><td style="padding:9px 12px;border:1px solid #D6E6EC;">${esc(order.order_number)}</td></tr></table>`;
      const html = shell('❌ تم إلغاء طلبك', intro, content, 'لو حابب تطلب تاني، تواصل معانا. شكراً لتفهمك ', cfg);
      return sendRaw(order.email, order.full_name, `${cfg.shopName} | تم إلغاء طلبك - #${order.order_number}`, html, '');
    },
    async sendPaymentReceivedEmail(order) {
      if (!order || !order.email) return { ok: false, reason: 'NO_EMAIL' };
      const cfg = getCfg();
      const isDeposit = (order.payment_method === 'cod_deposit') && Number(order.deposit_amount) > 0;
      const total = Number(order.total_amount || order.total) || 0;
      const deposit = Number(order.deposit_amount) || 0;
      const remaining = Math.max(0, total - deposit);
      let title, intro, extraBlock = '';
      if (isDeposit) {
        title = '💸 تم استلام الديبوزت بنجاح';
        intro = `<strong>${esc(order.full_name)}</strong>، تم استلام الديبوزت الخاص بطلبك بنجاح ✅<br>الباقي هتدفعه عند الاستلام، اتفضّل وخليك مرتاح `;
        extraBlock = `
          <table style="width:100%;border-collapse:collapse;margin-top:14px;border-radius:12px;overflow:hidden;">
            <tr><td style="padding:10px 12px;background:#dcfce7;border:1px solid #86efac;font-weight:800;color:#166534;">💰 الديبوزت اللي اتدفع</td><td style="padding:10px 12px;border:1px solid #86efac;font-weight:900;color:#166534;">${deposit.toLocaleString('ar-EG')} ج.م</td></tr>
            <tr><td style="padding:10px 12px;background:#fef3c7;border:1px solid #fcd34d;font-weight:800;color:#92400e;">📦 الباقي عند الاستلام</td><td style="padding:10px 12px;border:1px solid #fcd34d;font-weight:900;color:#92400e;">${remaining.toLocaleString('ar-EG')} ج.م</td></tr>
            <tr><td style="padding:10px 12px;background:#F4F8FA;border:1px solid #D6E6EC;font-weight:700;">الإجمالي</td><td style="padding:10px 12px;border:1px solid #D6E6EC;font-weight:800;">${total.toLocaleString('ar-EG')} ج.م</td></tr>
          </table>`;
      } else {
        title = '✅ تم تأكيد الدفع';
        intro = `<strong>${esc(order.full_name)}</strong>، تم استلام مبلغ طلبك بنجاح وتأكيد الدفع ✅<br>هنبدأ تجهيز طلبك في أقرب وقت `;
        extraBlock = `
          <table style="width:100%;border-collapse:collapse;margin-top:14px;border-radius:12px;overflow:hidden;">
            <tr><td style="padding:10px 12px;background:#dcfce7;border:1px solid #86efac;font-weight:800;color:#166534;">✅ المبلغ اللي اتدفع</td><td style="padding:10px 12px;border:1px solid #86efac;font-weight:900;color:#166534;">${total.toLocaleString('ar-EG')} ج.م</td></tr>
          </table>`;
      }
      const content = orderSummary(order) + extraBlock;
      const footer = isDeposit
        ? 'متشكرين لثقتك فينا  هنتواصل معاك قريباً لتأكيد موعد الاستلام.'
        : 'متشكرين لثقتك فينا  هنبدأ تجهيز طلبك على طول.';
      const html = shell(title, intro, content, footer, cfg);
      const subject = isDeposit
        ? `${cfg.shopName} | 💸 تم استلام الديبوزت - #${order.order_number}`
        : `${cfg.shopName} | ✅ تم تأكيد الدفع - #${order.order_number}`;
      return sendRaw(order.email, order.full_name, subject, html, '');
    },
    async sendReturnApprovedEmail(returnReq) {
      const toEmail = returnReq && (returnReq.customer_email || returnReq.email);
      if (!toEmail) return { ok: false, reason: 'NO_EMAIL' };
      const cfg = getCfg();
      const name = returnReq.customer_name || '';
      const orderNum = returnReq.order_number || '';
      const intro = `<strong>${esc(name)}</strong>، تم قبول طلب الاسترجاع الخاص بأوردر <strong>#${esc(orderNum)}</strong> ✅`;
      const content = `<table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;font-weight:700;">رقم الأوردر</td><td style="padding:9px 12px;border:1px solid #D6E6EC;">${esc(orderNum)}</td></tr>
        <tr><td style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;font-weight:700;">حالة الطلب</td><td style="padding:9px 12px;border:1px solid #D6E6EC;color:#16a34a;font-weight:800;">تمت الموافقة على الاسترجاع</td></tr>
        <tr><td style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;font-weight:700;">سبب الاسترجاع</td><td style="padding:9px 12px;border:1px solid #D6E6EC;">${esc(returnReq.reason || '-')}</td></tr>
      </table>`;
      const footer = 'هنتواصل معاك قريباً علشان نظبط طريقة استلام المنتج ورد المبلغ. شكراً لصبرك ';
      const html = shell('✅ تم قبول طلب الاسترجاع', intro, content, footer, cfg);
      return sendRaw(toEmail, name, `${cfg.shopName} | ✅ قبول طلب الاسترجاع - #${orderNum}`, html, '');
    },
    async sendAdminPasswordResetEmail(toEmail, resetUrl, expiresAtIso) {
      if (!toEmail || !resetUrl) return { ok: false, reason: 'MISSING_DATA' };
      const cfg = getCfg();
      const expiresAt = expiresAtIso ? new Date(expiresAtIso) : null;
      const expiresLabel = expiresAt && !Number.isNaN(expiresAt.getTime())
        ? expiresAt.toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' })
        : 'خلال 30 دقيقة';
      const content = `
        <div style="line-height:1.9;font-size:15px;color:#071226;">
          تم استلام طلب إعادة تعيين كلمة سر لوحة التحكم الخاصة بمتجر <strong>${esc(cfg.shopName)}</strong>.<br>
          لو الطلب ده منك، اضغط على الزر التالي لإدخال كلمة سر جديدة:
        </div>
        <div style="margin:24px 0;text-align:center;">
          <a href="${esc(resetUrl)}" style="display:inline-block;padding:14px 28px;border-radius:14px;background:linear-gradient(135deg,#3FB8C2 0%,#12284F 100%);color:#fff;text-decoration:none;font-weight:800;font-size:15px;box-shadow:0 12px 28px rgba(15,155,168, 0.32);">🔐 إعادة تعيين كلمة السر</a>
        </div>
        <div style="padding:14px 16px;border:1px solid #D6E6EC;background:#F4F8FA;border-radius:14px;color:#071226;font-size:14px;line-height:1.9;">
          <strong>تنبيه أمني:</strong> الرابط صالح مرة واحدة فقط، وتنتهي صلاحيته في <strong>${esc(expiresLabel)}</strong>.
        </div>
        <div style="margin-top:16px;font-size:12.5px;color:#33435C;word-break:break-word;direction:ltr;text-align:left;">${esc(resetUrl)}</div>`;
      const intro = `مرحباً، وصلك هذا الإيميل لأنك طلبت إعادة تعيين كلمة سر لوحة التحكم.`;
      const footer = `إذا لم تطلب تغيير كلمة السر، تجاهل الرسالة ولن يتم تعديل أي شيء.`;
      const html = shell('🔐 إعادة تعيين كلمة سر لوحة التحكم', intro, content, footer, cfg);
      return sendRaw(toEmail, cfg.senderName || cfg.shopName, `${cfg.shopName} | إعادة تعيين كلمة السر`, html, `Reset link: ${resetUrl}`);
    },
    async sendReturnRejectedEmail(returnReq, adminNote = '') {
      const toEmail = returnReq && (returnReq.customer_email || returnReq.email);
      if (!toEmail) return { ok: false, reason: 'NO_EMAIL' };
      const cfg = getCfg();
      const name = returnReq.customer_name || '';
      const orderNum = returnReq.order_number || '';
      const intro = `<strong>${esc(name)}</strong>، نأسف لإبلاغك إن طلب الاسترجاع الخاص بأوردر <strong>#${esc(orderNum)}</strong> تم <strong style="color:#dc2626;">رفضه</strong>.`;
      const noteRow = adminNote ? `<tr><td style="padding:9px 12px;background:#fef2f2;border:1px solid #fecaca;font-weight:700;">سبب الرفض</td><td style="padding:9px 12px;border:1px solid #fecaca;color:#991b1b;">${esc(adminNote)}</td></tr>` : '';
      const content = `<table style="width:100%;border-collapse:collapse;">
        <tr><td style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;font-weight:700;">رقم الأوردر</td><td style="padding:9px 12px;border:1px solid #D6E6EC;">${esc(orderNum)}</td></tr>
        <tr><td style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;font-weight:700;">حالة الطلب</td><td style="padding:9px 12px;border:1px solid #D6E6EC;color:#dc2626;font-weight:800;">مرفوض</td></tr>
        <tr><td style="padding:9px 12px;background:#F4F8FA;border:1px solid #D6E6EC;font-weight:700;">السبب اللي قدمته</td><td style="padding:9px 12px;border:1px solid #D6E6EC;">${esc(returnReq.reason || '-')}</td></tr>
        ${noteRow}
      </table>`;
      const footer = 'لو عندك أي استفسار أو حابب توضح تفاصيل أكتر، تواصل معانا في أي وقت 💌';
      const html = shell('❌ تم رفض طلب الاسترجاع', intro, content, footer, cfg);
      return sendRaw(toEmail, name, `${cfg.shopName} | ❌ رفض طلب الاسترجاع - #${orderNum}`, html, '');
    }
  };
})();
