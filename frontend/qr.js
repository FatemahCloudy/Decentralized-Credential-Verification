// qr.js - Bonus: QR code per credential (institution page) + QR scan/upload verification (verifier page).
// Loaded after the page's own script. It adds its own section to the page, so the page code stays unchanged.
// The QR holds a link to verifier.html with the credential ID and the presented data in the URL fragment (#...),
// so the fragment is never sent to a server. Scanning it fills the verifier form and runs the normal verification.

(function () {
  const el = (id) => document.getElementById(id);
  const FIELDS = { id: "cid", name: "name", sid: "sid", program: "program", date: "date", gpa: "gpa" };

  // ---------- shared helpers ----------
  function out(node, text, cls) {
    node.textContent = text;
    node.className = cls || "";
  }

  // Build the QR text: verifier URL + fragment with all fields.
  function buildPayload(values) {
    const url = new URL("verifier.html", window.location.href);
    url.hash = "qr&" + new URLSearchParams(values).toString();
    return url.toString();
  }

  // Read a scanned text. Accepts our verifier link, a bare "#qr&..." fragment, or just a credential ID.
  function parsePayload(text) {
    const t = String(text || "").trim();
    if (!t) throw new Error("Empty QR code");
    const i = t.indexOf("#qr&");
    if (i >= 0) {
      const p = new URLSearchParams(t.slice(i + 4));
      const v = {};
      for (const k of Object.keys(FIELDS)) v[k] = p.get(k) || "";
      if (!v.id) throw new Error("QR code has no credential ID");
      return v;
    }
    if (/^[A-Za-z0-9-]{3,64}$/.test(t)) return { id: t }; // plain credential ID
    throw new Error("This QR code is not a credential QR code");
  }

  function addSection(title, html, before) {
    const s = document.createElement("section");
    s.innerHTML = "<h2>" + title + "</h2>" + html;
    const main = document.querySelector("main");
    if (before) main.insertBefore(s, before);
    else main.appendChild(s);
    return s;
  }

  // ---------- institution page: generate a QR code ----------
  function setupInstitution() {
    const revoke = el("rid") ? el("rid").closest("section") : null;
    addSection(
      "QR code for the credential holder (bonus)",
      '<p class="mute">Fill in the credential above, then make a QR code. The holder shows it to a verifier, who scans it on the Verifier page.</p>' +
        '<button id="qrMake" class="secondary">Make QR code</button>' +
        '<div id="qrBox" style="margin:12px 0"></div>' +
        '<a id="qrDownload" style="display:none">Download QR code (PNG)</a>' +
        '<pre id="qrOut"></pre>',
      revoke
    );

    el("qrMake").onclick = () => {
      const box = el("qrBox");
      box.innerHTML = "";
      el("qrDownload").style.display = "none";
      try {
        const values = {};
        for (const [k, id] of Object.entries(FIELDS)) values[k] = el(id).value.trim();
        if (!values.id) throw new Error("Credential ID is required");
        // Same normalization as issuing: throws if the date or GPA format is wrong.
        const hash = CredHash.credentialHash({ name: values.name, studentID: values.sid, program: values.program, gradDate: values.date, gpa: values.gpa });
        values.gpa = Number(values.gpa).toFixed(2);
        const text = buildPayload(values);
        if (typeof QRCode === "undefined") throw new Error("QR library did not load. Check your connection.");
        new QRCode(box, { text, width: 256, height: 256, correctLevel: QRCode.CorrectLevel.M });
        setTimeout(() => {
          const canvas = box.querySelector("canvas");
          if (canvas) {
            const a = el("qrDownload");
            a.href = canvas.toDataURL("image/png");
            a.download = values.id + "-qr.png";
            a.style.display = "inline-block";
          }
        }, 50);
        out(el("qrOut"), "QR code for " + values.id + "\nCredential hash: " + hash + "\nLink: " + text, "ok");
      } catch (e) {
        out(el("qrOut"), e.message, "bad");
      }
    };
  }

  // ---------- verifier page: scan or upload a QR code ----------
  function fillAndVerify(v, note) {
    for (const [k, id] of Object.entries(FIELDS)) if (v[k] !== undefined && v[k] !== "") el(id).value = v[k];
    if (v.name !== undefined) {
      out(el("qrScanOut"), (note || "QR code read") + ": " + v.id + "\nRunning verification...", "ok");
      el("verifyBtn").click(); // same check as the "Verify (free)" button
    } else {
      out(el("qrScanOut"), (note || "QR code read") + ": " + v.id + "\nThe QR code holds only the ID. Enter the presented data, then click Verify.", "ok");
    }
  }

  function setupVerifier() {
    const credSection = el("cid").closest("section");
    addSection(
      "Verify by QR code (bonus)",
      '<p class="mute">Scan the holder\'s QR code with the camera, or upload an image of it. The form is filled and verified automatically.</p>' +
        '<button id="qrCam" class="secondary">Scan with camera</button>' +
        '<button id="qrStop" class="secondary" style="display:none">Stop camera</button>' +
        '<label>Or upload a QR image</label><input id="qrFile" type="file" accept="image/*">' +
        '<div id="qrReader" style="max-width:360px;margin-top:12px"></div>' +
        '<pre id="qrScanOut"></pre>',
      credSection
    );

    let scanner = null;
    const lib = () => {
      if (typeof Html5Qrcode === "undefined") throw new Error("QR scanner library did not load. Check your connection.");
      return Html5Qrcode;
    };

    async function stopCamera() {
      if (scanner && scanner.isScanning) await scanner.stop();
      el("qrStop").style.display = "none";
      el("qrCam").style.display = "";
    }

    el("qrCam").onclick = async () => {
      try {
        scanner = scanner || new (lib())("qrReader");
        el("qrCam").style.display = "none";
        el("qrStop").style.display = "";
        out(el("qrScanOut"), "Point the camera at the QR code...");
        await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: 240 }, async (text) => {
          await stopCamera();
          try { fillAndVerify(parsePayload(text), "Scanned"); } catch (e) { out(el("qrScanOut"), e.message, "bad"); }
        });
      } catch (e) {
        await stopCamera().catch(() => {});
        out(el("qrScanOut"), "Camera error: " + (e.message || e) + "\nYou can upload an image of the QR code instead.", "bad");
      }
    };
    el("qrStop").onclick = () => stopCamera().catch(() => {});

    el("qrFile").onchange = async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      try {
        await stopCamera().catch(() => {});
        scanner = scanner || new (lib())("qrReader");
        const text = await scanner.scanFile(file, false);
        fillAndVerify(parsePayload(text), "Read from image");
      } catch (e) {
        out(el("qrScanOut"), "Could not read a QR code from this image: " + (e.message || e), "bad");
      } finally {
        ev.target.value = "";
      }
    };

    // Opened from a scanned link (phone camera): verifier.html#qr&id=...
    if (window.location.hash.startsWith("#qr&")) {
      try { fillAndVerify(parsePayload(window.location.hash), "Opened from QR link"); }
      catch (e) { out(el("qrScanOut"), e.message, "bad"); }
    }
  }

  if (el("issueBtn")) setupInstitution();
  else if (el("verifyBtn")) setupVerifier();

  // Exported for the console test.
  window.CredQR = { buildPayload, parsePayload };
})();
