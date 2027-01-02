// Geometry-based extraction: column headings may wrap; values are never inferred
// from specification/name cells. A page with an unknown header fails closed.
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toUpperCase().replace(/\[\d+\]/g,'').replace(/\s+/g,' ').trim();
export function extractLaborPdfPage(items,pageNumber=1){
 const cells=items.filter(i=>i.str?.trim()&&i.transform).map(i=>({text:i.str.trim(),x:i.transform[4],y:i.transform[5],width:i.width||0}));
 const codeHead=cells.find(c=>/^(SKU|MA SAN PHAM)$/.test(norm(c.text)));
 if(!codeHead&&cells.length&&cells.every(c=>/^\[\d+\]/.test(c.text)))return {rows:[],missing:[]};
 if(!codeHead)throw Error(`Trang ${pageNumber}: không nhận diện được cột Mã sản phẩm/SKU. Hãy xuất PDF dạng văn bản, có tiêu đề bảng trên mỗi trang.`);
 const near=cells.filter(c=>Math.abs(c.y-codeHead.y)<45&&c.x>codeHead.x+40);
 const hours=near.filter(c=>/GIO CONG/.test(norm(c.text))).sort((a,b)=>b.x-a.x)[0];
 const nameHead=near.find(c=>/^TEN SAN PHAM/.test(norm(c.text)));
 if(!hours||!nameHead)throw Error(`Trang ${pageNumber}: không xác định được cột Giờ công/SP. Hỗ trợ Giờ công chuẩn, Giờ công tiêu chuẩn và Giờ công / SP; hãy xuất lại bảng có đủ tiêu đề.`);
 const right=near.filter(c=>c.x>hours.x+15&&/GHI CHU/.test(norm(c.text))).sort((a,b)=>a.x-b.x)[0]?.x??Infinity;
 const left=hours.x-12;
 const rows=[],missing=[];
 const codes=cells.filter(c=>c.x<Math.min(nameHead.x-5,codeHead.x+codeHead.width+8)&&c.y<codeHead.y-12&&/^[A-Z0-9][A-Z0-9._/-]*$/i.test(c.text)&&/\d/.test(c.text)&&!/^\d+\/\d+$/.test(c.text));
 for(const code of codes){
  const value=cells.filter(c=>Math.abs(c.y-code.y)<3&&c.x>=left&&c.x<right-5).sort((a,b)=>a.x-b.x).map(c=>c.text).join('').trim();
  if(!value){missing.push(code.text);continue;}
  if(!/^\d+(?:[.,]\d+)?$/.test(value))throw Error(`Trang ${pageNumber}, mã ${code.text}: giờ công “${value}” không hợp lệ. Sửa ô này thành số không âm rồi xuất lại PDF.`);
  rows.push({sku:code.text.toUpperCase(),laborHour:Number(value.replace(',','.'))});
 }
 return {rows,missing};
}
