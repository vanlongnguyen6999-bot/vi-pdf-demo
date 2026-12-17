// Convert the pinned rank-32 PEFT matrices to a GGUF v3 LoRA in browser memory.
// Qwen2 uses non-interleaved RoPE, so q/k do not need the Llama permutation.
export function adapterGGUF(bytes) {
  const n=Number(new DataView(bytes).getBigUint64(0,true));
  const header=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,8,n)));
  const enc=new TextEncoder(), head=new Uint8Array(128*1024), dv=new DataView(head.buffer);
  let pos=0;
  function u32(v){dv.setUint32(pos,v,true);pos+=4}
  function u64(v){dv.setBigUint64(pos,BigInt(v),true);pos+=8}
  function str(v){const raw=enc.encode(v);u64(raw.length);head.set(raw,pos);pos+=raw.length}
  function field(k,v){str(k);u32(8);str(v)}
  const names={q_proj:'attn_q',k_proj:'attn_k',v_proj:'attn_v',o_proj:'attn_output',up_proj:'ffn_up',down_proj:'ffn_down',gate_proj:'ffn_gate'};
  delete header.__metadata__;
  const matrices=Object.entries(header).sort((a,b)=>a[1].data_offsets[0]-b[1].data_offsets[0]);
  if(matrices.length!==392) throw Error('Adapter thiếu ma trận LoRA.');
  u32(0x46554747);u32(3);u64(matrices.length);u64(4);
  field('general.type','adapter');field('general.architecture','qwen2');field('adapter.type','lora');
  str('adapter.lora.alpha');u32(6);dv.setFloat32(pos,64,true);pos+=4;
  for(const [k,info] of matrices){
    const m=k.match(/layers\.(\d+)\.(?:mlp|self_attn)\.(\w+)\.lora_([AB])\.weight$/);
    if(!m || !names[m[2]] || info.dtype!=='F32' || info.data_offsets[0]%32) throw Error('Định dạng LoRA không phù hợp.');
    str('blk.'+m[1]+'.'+names[m[2]]+'.weight.lora_'+m[3].toLowerCase());
    u32(2);u64(info.shape[1]);u64(info.shape[0]);u32(0);u64(info.data_offsets[0]);
  }
  return new Blob([head.subarray(0,Math.ceil(pos/32)*32),new Uint8Array(bytes,8+n)]);
}
