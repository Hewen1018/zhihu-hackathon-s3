"use client";
import { useState } from "react";
import { Camera } from "lucide-react";
export function StopAlbum({trip,stop,initial}:{trip:string;stop:string;initial:string[]}) {
  const [names,setNames] = useState(initial);
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const url = "/api/trips/"+encodeURIComponent(trip)+"/photos?stop="+encodeURIComponent(stop);
  async function upload(files: File[]) {
    setBusy(true);setMessage("正在保存照片…");
    try {
      for (const file of files) {
        if (file.size > 10*1024*1024) throw Error("每张照片最大 10 MB。");
        const r = await fetch(url,{method:"POST",body:file});
        if (!r.ok) throw Error(r.status === 400 || r.status === 413 ? await r.text() : "照片未保存，请重试。");
        const {name} = await r.json();
        setNames(n => [...n,name]);
      }
      setMessage("照片已保存，仅自己可见。");
    } catch(e) {setMessage(e instanceof Error ? e.message : "上传失败。");}
    finally {setBusy(false);}
  }
  async function remove(name:string) {
    if (!window.confirm("删除这张旅行照片？")) return;
    try {
      const r=await fetch(url+"&name="+name,{method:"DELETE"});
      if (!r.ok) throw Error();
      setNames(n=>n.filter(v=>v!==name));setMessage("照片已删除。");
    } catch {setMessage("删除失败，请重试。");}
  }
  return <div className="mt-3">
    <div className="flex flex-wrap gap-2">{names.map((name,i)=><div key={name}>
      <a href={url+"&name="+name} target="_blank" rel="noreferrer"><img loading="lazy" src={url+"&name="+name} alt={"我的旅行照片 "+(i+1)} className="h-24 w-28 rounded-xl object-cover"/></a>
      <button onClick={()=>remove(name)} className="mt-1 text-xs text-stone-600">删除照片</button></div>)}</div>
    <label className="relative inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-2 text-xs text-[#286a59] focus-within:ring"><Camera size={15}/>添加照片
      <input className="sr-only" aria-label="添加地点照片" type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy}
        onChange={e=>{const files=Array.from(e.target.files ?? []);e.target.value="";if(files.length) void upload(files);}}/></label>
    <span role="status" className="ml-2 text-xs">{message}</span>
  </div>;
}
