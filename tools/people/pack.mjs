import { MeshoptSimplifier as S } from 'meshoptimizer'; import fs from 'fs'; await S.ready;
const OUT=process.argv[2];
for(const sex of ['male','female']){ const d=JSON.parse(fs.readFileSync(sex+'_raw.json')); const chunks=[]; let off=0; const put=(ta)=>{const b=Buffer.from(ta.buffer,ta.byteOffset,ta.byteLength),pad=(4-off%4)%4; if(pad){chunks.push(Buffer.alloc(pad));off+=pad} const o=off; chunks.push(b); off+=b.length; return o};
 const parts=[]; const flat=a=>Float32Array.from(a.flat());
 for(const p of d.parts){ const pos=flat(p.pos[0]),nor=flat(p.nor[0]),uv=flat(p.uv),idx=new Uint32Array(p.idx); const at=new Float32Array(p.n*5); for(let i=0;i<p.n;i++){at.set(nor.subarray(i*3,i*3+3),i*5);at.set(uv.subarray(i*2,i*2+2),i*5+3)}
  const R={head:[1,.30,.07],body:[.62,.2,.05],shoes:[.5,.16,.06],eyes:[1,.4,0],brows:[1,.5,0],lash:[1,0,0]}[p.name]||(/^h_(hijab|topi)/.test(p.name)?[1,.45,.18]:/^h_/.test(p.name)?[.85,.3,.1]:[1,.36,.1]);
  const tgt=[p.name==='head'?5600:p.name[0]==='h'&&p.name!=='head'?2200:3000,0,0]; const L=[];
  for(let l=0;l<3;l++){ let n=Math.floor(Math.min(idx.length*R[l],l===0?tgt[0]*3:1e9)/3)*3; let r; if(R[l]===0) r=new Uint32Array(0); else if(n>=idx.length) r=idx; else { r=S.simplifyWithAttributes(idx,pos,3,at,5,[.6,.6,.6,.8,.8],null,n,l===2?.12:.05,[])[0]; if(r.length>n*1.35){ const q=S.simplifySloppy? r:r; r=q } }
   L.push(r)}
  // reorder is not needed; 16-bit indices are enough
  const q={name:p.name,n:p.n,pos:p.pos.map(a=>put(Int16Array.from(a.flat(),v=>Math.round(v*100)))),nor:p.nor.map(a=>put(Int8Array.from(a.flat(),v=>Math.max(-127,Math.min(127,Math.round(v*127)))))),uv:put(Uint16Array.from(uv,v=>Math.max(0,Math.min(65535,Math.round(v*65535))))),si:put(Uint8Array.from(p.si.flat())),sw:put(Uint8Array.from(p.sw.flat(),v=>Math.round(v*255))),lod:L.map(r=>[put(Uint16Array.from(r)),r.length])};
  if(p.bits) q.bits=put(Uint8Array.from(p.bits)); parts.push(q); console.log(sex,p.name,p.n,L.map(r=>r.length/3).join('/')) }
 fs.writeFileSync(`${OUT}/people_${sex}.json`,JSON.stringify({bones:d.bones,inv:d.inv.flat(),loc:d.loc,hips:d.hips,skin:d.skin,parts,bin:Buffer.concat(chunks).toString('base64')})) }
