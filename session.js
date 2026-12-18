// The invitation stays in the URL fragment. The signalling service sees only its hash.
window.ViPdfSession = (() => {
  const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2,"0")).join("");
  const generate = () => hex(crypto.getRandomValues(new Uint8Array(16)));
  async function open(code) {
    if (!/^[0-9a-f]{32}$/.test(code)) throw Error("Liên kết phiên không hợp lệ. Hãy xin lại liên kết từ người mở Colab.");
    const secret = Uint8Array.from(code.match(/../g), h => parseInt(h,16));
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", secret));
    const key = await crypto.subtle.importKey("raw",secret,"AES-GCM",false,["encrypt","decrypt"]);
    const options = iv => ({name:"AES-GCM",iv});
    return {
      room: "vipdf-" + hex(digest.slice(0,16)),
      async send(conn, data) {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const raw = new TextEncoder().encode(JSON.stringify(data));
        if (raw.length > 1050000) throw Error("Văn bản quá dài cho phiên nhóm. Hãy chia nhỏ PDF.");
        const buf = await crypto.subtle.encrypt(options(iv),key,raw);
        const packet = new Uint8Array(12+buf.byteLength);
        packet.set(iv); packet.set(new Uint8Array(buf),12);
        if (!conn.open) throw Error("Đã mất kết nối với phiên nhóm.");
        conn.send(packet.buffer);
      },
      async read(value) {
        if (!(value instanceof ArrayBuffer) || value.byteLength<29 || value.byteLength>1050028) throw Error("Gói tin không hợp lệ.");
        const buf = await crypto.subtle.decrypt(options(value.slice(0,12)),key,value.slice(12));
        return JSON.parse(new TextDecoder().decode(buf));
      }
    };
  }
  return {open, generate};
})();
