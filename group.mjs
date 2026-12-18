import "./peerjs.min.js";
import "./session.js";

export async function runGroup(text,style,pages,code,note,signal) {
  if(text.length>300000) throw Error("Phiên nhóm nhận tối đa 300.000 ký tự. Hãy chia nhỏ PDF.");
  const wire=await ViPdfSession.open(code);
  const id=ViPdfSession.generate();
  note("Đang kết nối với phiên Colab…");
  return new Promise((resolve,reject)=>{
    let done=false,timer;
    const peer=new Peer("reader-"+ViPdfSession.generate(), {secure:true,debug:0});
    const finish=(error,data)=>{
      if(done)return;
      done=true;clearTimeout(timer);signal?.removeEventListener("abort",abort);peer.destroy();
      if(error)reject(new Error(error));else resolve(data);
    };
    const abort=()=>finish("Đã dừng chờ kết quả.");
    if(signal?.aborted){abort();return}
    signal?.addEventListener("abort",abort,{once:true});
    const offline="Không kết nối được phiên nhóm. Kiểm tra mạng và xin liên kết mới nếu Colab đã ngắt.";
    timer=setTimeout(()=>finish(offline),30000);
    peer.on("error",()=>finish(offline));
    peer.on("open",()=>{
      const conn=peer.connect(wire.room,{reliable:true,serialization:"binary"});
      if(!conn){finish(offline);return}
      conn.on("error",()=>finish(offline));
      conn.on("close",()=>finish("Đã mất kết nối phiên nhóm. Hãy xin lại liên kết nếu cần."));
      conn.on("open",async()=>{
        try{await wire.send(conn,{type:"job",id,text,style,pages})}
        catch(e){finish(e.message)}
      });
      conn.on("data",async msg=>{
        try{
          const data=await wire.read(msg);
          if(done || data.id!==id)return;
          const job=id.slice(0,6);
          if(data.type==="queued"||data.type==="running"){
            clearTimeout(timer);
            timer=setTimeout(()=>finish("Đã hết thời gian chờ. Hãy kiểm tra với người mở Colab."),30*60*1000);
            note(data.type==="queued"?"Đã gửi yêu cầu "+job+". Đang chờ người mở Colab bấm xử lý.":"Qwen đang tóm tắt trên Colab · "+job+"…");
          }else if(data.type==="result" && typeof data.summary==="string" && data.summary.trim()){
            finish(null,{summary:data.summary,chunks:data.chunks,wall_sec:data.elapsed});
          }else{
            finish(({denied:"Người mở Colab đã từ chối yêu cầu.",busy:"Phiên nhóm đã đầy. Hãy thử lại sau."})[data.type]||"Colab chưa xử lý được tài liệu. Hãy kiểm tra phiên hoặc chia nhỏ PDF.");
          }
        }catch{finish("Không xác thực được kết quả. Hãy kiểm tra liên kết phiên nhóm.")}
      });
    });
  });
}
