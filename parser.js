// Minimal in-browser DICOM Part 10 parser (little-endian explicit/implicit VR, nested sequences).
// Nothing is uploaded: the file is read with FileReader and parsed here.
(function(){
const LONG_VR=new Set(['OB','OD','OF','OL','OV','OW','SQ','SV','UC','UN','UR','UT','UV']);
const TEXT_VR=new Set(['AE','AS','CS','DA','DS','DT','IS','LO','LT','PN','SH','ST','TM','UC','UI','UR','UT']);
const hex4=n=>n.toString(16).toUpperCase().padStart(4,'0');
function parse(buf){
  const dv=new DataView(buf),u8=new Uint8Array(buf);
  let off=0;
  const out={elements:[],transferSyntax:null,warnings:[]};
  let raw=false;
  if(buf.byteLength>=132&&String.fromCharCode(...u8.slice(128,132))==='DICM')off=132;
  else if(buf.byteLength>=8){ // v2: accept raw datasets without the 128-byte preamble (some PACS exports)
    raw=true;const g=dv.getUint16(0,true);
    if(g>0x7FE0||g===0)throw new Error('This does not look like a DICOM file.');
    out.explicitBody=/^[A-Z]{2}$/.test(String.fromCharCode(u8[4],u8[5]));
    out.warnings.push('No DICOM preamble/meta header found; read as a raw '+(out.explicitBody?'explicit':'implicit')+' VR little-endian dataset.');
  } else throw new Error('File is too small to be DICOM.');
  const td=new TextDecoder('latin1');
  // group 0002 is always explicit VR little endian
  let explicit=raw?out.explicitBody:true;
  function readEl(pos,expl,depth,end){
    const g=dv.getUint16(pos,true),e=dv.getUint16(pos+2,true);const tag=hex4(g)+hex4(e);pos+=4;
    if(g===0xFFFE){const len=dv.getUint32(pos,true);return{tag,item:true,len,pos:pos+4}}
    let vr,len;
    if(expl){vr=String.fromCharCode(u8[pos],u8[pos+1]);pos+=2;
      if(LONG_VR.has(vr)){pos+=2;len=dv.getUint32(pos,true);pos+=4}else{len=dv.getUint16(pos,true);pos+=2}}
    else{vr=tag==='7FE00010'?'OW':(window.DICT[tag]||[])[0]||(e===0?'UL':'UN');len=dv.getUint32(pos,true);pos+=4}
    return{tag,vr,len,pos,depth}
  }
  function value(el){
    const {vr,pos,len}=el;
    if(len===0xFFFFFFFF||len===0)return '';
    if(TEXT_VR.has(vr))return td.decode(u8.subarray(pos,pos+Math.min(len,1024))).replace(/[\0 ]+$/,'').trim()+(len>1024?' …':'');
    const n=[];const num=(sz,fn)=>{for(let i=0;i<Math.min(len/sz,16);i++)n.push(fn(pos+i*sz));return n.join('\\')+(len/sz>16?' …':'')};
    switch(vr){case'US':return num(2,p=>dv.getUint16(p,true));case'SS':return num(2,p=>dv.getInt16(p,true));
      case'UL':return num(4,p=>dv.getUint32(p,true));case'SL':return num(4,p=>dv.getInt32(p,true));
      case'FL':return num(4,p=>+dv.getFloat32(p,true).toPrecision(6));case'FD':return num(8,p=>+dv.getFloat64(p,true).toPrecision(8));
      case'AT':return num(4,p=>'('+hex4(dv.getUint16(p,true))+','+hex4(dv.getUint16(p+2,true))+')');}
    return `<${len} bytes binary>`;
  }
  function walk(pos,end,expl,depth,path){
    while(pos<end&&pos+8<=buf.byteLength){
      if(path===''&&explicit&&dv.getUint16(pos,true)!==2){explicit=out.explicitBody!==false;expl=explicit}
      const el=readEl(pos,expl,depth,end);
      if(el.item){
        if(el.tag==='FFFEE0DD')return el.pos; // sequence delimiter
        if(el.tag==='FFFEE00D')return el.pos; // item delimiter
        // item start
        const iend=el.len===0xFFFFFFFF?buf.byteLength:el.pos+el.len;
        out.elements.push({tag:'FFFEE000',name:'Item',vr:'',len:el.len,value:'',depth,path});
        const p=walk(el.pos,iend,expl,depth+1,path+'>');
        pos=el.len===0xFFFFFFFF?p:iend;continue;
      }
      const name=(window.DICT[el.tag]||[])[1]||(parseInt(el.tag.slice(0,4),16)%2?'Private tag':'Unknown');
      const rec={tag:el.tag,name,vr:el.vr,len:el.len,depth,path,offset:el.pos};
      out.elements.push(rec);
      if(el.vr==='SQ'||(el.len===0xFFFFFFFF&&el.tag!=='7FE00010')){
        rec.value='';const send=el.len===0xFFFFFFFF?buf.byteLength:el.pos+el.len;
        const p=walk(el.pos,send,expl,depth+1,path+'>');pos=el.len===0xFFFFFFFF?p:send;continue;
      }
      if(el.tag==='7FE00010'&&el.len===0xFFFFFFFF){rec.value='<encapsulated pixel data>';rec.encapsulated=true;out.pixel=rec;break}
      rec.value=value(el);
      if(el.tag==='7FE00010')out.pixel=rec;
      if(el.tag==='00020000')out.metaEnd=el.pos+dv.getUint32(el.pos,true);
      if(el.tag==='00020010'){out.transferSyntax=rec.value;out.explicitBody=rec.value!=='1.2.840.10008.1.2';
        if(rec.value==='1.2.840.10008.1.2.2')out.warnings.push('Big-endian transfer syntax: values after the meta header may be wrong.')}
      pos=el.pos+el.len;
    }
    return pos;
  }
  out.metaEnd=Infinity;
  walk(off,buf.byteLength,explicit,0,'');
  if(out.explicitBody===undefined)out.explicitBody=true;
  out.get=t=>{const r=out.elements.find(x=>x.tag===t&&x.depth===0);return r?r.value:''};
  out.buf=buf;out.dv=dv;
  return out;
}
window.parseDicom=parse;
})();
