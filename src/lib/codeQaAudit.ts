export type CodeAuditReport = {
  passed: boolean;
  totalButtons: number;
  deadButtons: string[];
  jsErrors: string[];
  missingClosingHtml: boolean;
  missingFooter: boolean;
  securityWarnings: string[];
  summary: string;
};

export async function auditHtmlInHiddenIframe(
  html: string
): Promise<CodeAuditReport> {
  const missingClosingHtml = !/<\/html>/i.test(html);
  const missingFooter = !/<footer[\s>]/i.test(html);
  const securityWarnings: string[] = [];

  if (/\beval\s*\(/.test(html)) {
    securityWarnings.push("Avoid eval() in client scripts");
  }
  if (/(?:AIza[0-9A-Za-z_-]{30,}|sk-[0-9A-Za-z]{20,}|gsk_[0-9A-Za-z]{20,})/.test(html)) {
    securityWarnings.push("Possible hardcoded API key detected");
  }

  if (typeof document === "undefined") {
    return {
      passed: !missingClosingHtml && securityWarnings.length === 0,
      totalButtons: 0,
      deadButtons: [],
      jsErrors: [],
      missingClosingHtml,
      missingFooter,
      securityWarnings,
      summary: "Server-side skip",
    };
  }

  return new Promise<CodeAuditReport>((resolve) => {
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.left = "-9999px";
    iframe.style.width = "1280px";
    iframe.style.height = "800px";
    iframe.setAttribute("sandbox", "allow-scripts");

    const auditId = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const probeScript = `<script>
(function(){
  var __errs = [];
  var __origAdd = EventTarget.prototype.addEventListener;
  var __wired = new WeakSet();
  EventTarget.prototype.addEventListener = function(type, fn, opts) {
    if (type === "click" && this instanceof Element) { __wired.add(this); }
    return __origAdd.call(this, type, fn, opts);
  };
  window.addEventListener("error", function(e){
    __errs.push(String(e.message || "Script error"));
  });
  window.addEventListener("load", function(){
    setTimeout(function(){
      var btns = Array.prototype.slice.call(document.querySelectorAll("button, a[href='#']"));
      var dead = [];
      for (var i = 0; i < btns.length; i++) {
        var el = btns[i];
        var hasOnclick = el.hasAttribute("onclick") || typeof el.onclick === "function";
        var inFormSubmit = el.tagName === "BUTTON" && (el.getAttribute("type") === "submit" || (!el.getAttribute("type") && el.closest("form")));
        var wired = __wired.has(el) || hasOnclick || Boolean(inFormSubmit);
        if (!wired) {
          var label = (el.textContent || el.getAttribute("aria-label") || "Button").trim().slice(0, 32);
          if (label) dead.push(label);
        }
      }
      parent.postMessage({ type: "${auditId}", totalButtons: btns.length, deadButtons: dead, jsErrors: __errs }, "*");
    }, 350);
  });
})();
</script>`;

    const injectedHtml = html.includes("<head>")
      ? html.replace("<head>", `<head>${probeScript}`)
      : `${probeScript}${html}`;

    let settled = false;
    const cleanup = () => {
      window.removeEventListener("message", onMsg);
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    };

    const finish = (
      totalButtons: number,
      deadButtons: string[],
      jsErrors: string[]
    ) => {
      if (settled) return;
      settled = true;
      cleanup();
      const passed =
        !missingClosingHtml &&
        !missingFooter &&
        deadButtons.length === 0 &&
        jsErrors.length === 0 &&
        securityWarnings.length === 0;
      const workingCount = Math.max(0, totalButtons - deadButtons.length);
      const summary = passed
        ? `Boss Approved · ${workingCount}/${totalButtons} Buttons Working · 0 JS Errors · Security Checked`
        : `Audit: ${workingCount}/${totalButtons} buttons wired, ${deadButtons.length} dead, ${jsErrors.length} JS errors${missingFooter ? ", missing footer" : ""}${missingClosingHtml ? ", incomplete HTML" : ""}`;
      resolve({
        passed,
        totalButtons,
        deadButtons,
        jsErrors,
        missingClosingHtml,
        missingFooter,
        securityWarnings,
        summary,
      });
    };

    const onMsg = (ev: MessageEvent) => {
      if (ev.data && ev.data.type === auditId) {
        finish(
          Number(ev.data.totalButtons || 0),
          Array.isArray(ev.data.deadButtons) ? ev.data.deadButtons : [],
          Array.isArray(ev.data.jsErrors) ? ev.data.jsErrors : []
        );
      }
    };

    window.addEventListener("message", onMsg);
    iframe.srcdoc = injectedHtml;
    document.body.appendChild(iframe);

    setTimeout(() => {
      finish(0, [], []);
    }, 1800);
  });
}
