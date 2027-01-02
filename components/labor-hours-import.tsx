"use client";
import {extractLaborPdfPage} from '../lib/labor-pdf-layout.mjs';
import {LaborPdfButton} from './labor-pdf-sources';
import {validBusinessDate} from '../lib/effective-dated-value.mjs';
import {useMemo,useRef,useState} from 'react';
import {ACTION_FEEDBACK_EVENT} from '../lib/action-feedback';
import {apiFetch} from '../lib/data-sync';
import {parseLaborHoursText,reconcileLaborHours} from '../lib/labor-hours-reconcile.mjs';
import {StandardToolbar,toolbar} from './standard-toolbar/StandardToolbar';

type Master={code:string;[key:string]:unknown};
type RecordRow={sku:string;laborHour:number|null;version:number;note?:string};
type PreviewRow={sku:string;laborHour:number;old?:RecordRow;status:string;guidance?:string;change:boolean};
type Preview={rows:PreviewRow[];changes:PreviewRow[];unchanged:number;skipped:number;retained:number};
export default function LaborHoursImport({masterSkus,onClose,onSaved}:{masterSkus:Master[];onClose:()=>void;onSaved:()=>Promise<void>}) {
  const [text,setText]=useState(''),[source,setSource]=useState(''),[records,setRecords]=useState<RecordRow[]|null>(null);
  const [effectiveFrom,setEffectiveFrom]=useState('');
  const preview:Preview|null=useMemo(()=>text&&records&&validBusinessDate(effectiveFrom)?reconcileLaborHours(parseLaborHoursText(text),masterSkus,records,effectiveFrom):null,[text,masterSkus,records,effectiveFrom]);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [failure,setFailure]=useState('');
  const [selectedFile,setSelectedFile]=useState<File|null>(null);
  const [storedFile,setStoredFile]=useState<{file_id:string;original_name:string}|null>(null);
  const uploadId=useRef('');
  const lock=useRef(false);
  const fileInput=useRef<HTMLInputElement>(null);
  async function readPdf(file?:File) {
    if(!file||lock.current)return;
    lock.current=true;setBusy(true);setRecords(null);setMessage('');setFailure('');setText('');setSource('');setSelectedFile(null);setStoredFile(null);uploadId.current=crypto.randomUUID();
    try {
      if(!file.name.toLowerCase().endsWith('.pdf')||file.size>5*1024*1024)throw Error('Chọn file PDF không quá 5 MiB để lưu được bản gốc.');
      const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');
      pdfjs.GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs',import.meta.url).toString();
      const pdf=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
      const rows:string[]=[];let missing=0;
      try {
        if(pdf.numPages>100)throw Error('PDF không được vượt quá 100 trang. Hãy chia thành các file nhỏ hơn.');
        for(let n=1;n<=pdf.numPages;n++) {
          const content=await (await pdf.getPage(n)).getTextContent();
          const page=extractLaborPdfPage(content.items,n);
          rows.push(...page.rows.map((r:{sku:string;laborHour:number})=>`${r.sku}\t${r.laborHour}`));missing+=page.missing.length;
        }
      } finally {await pdf.destroy();}
      if(!rows.length)throw Error('Không đọc được bảng giờ công. Hãy chọn PDF xuất trực tiếp có cột Mã sản phẩm và Giờ công chuẩn (giờ/SP).');
      const parsed=parseLaborHoursText(rows.join('\n'));
      setText(rows.join('\n'));setSource(file.name);
      setRecords(await readRecords());setSelectedFile(file);
      setMessage('Đã đọc '+parsed.length+' mã có giờ công; bỏ qua '+missing+' mã trống giờ công. Chọn ngày hiệu lực để đối chiếu rồi nhấn Lưu. Chưa thay đổi dữ liệu.');
    } catch(error) {setFailure(`Chưa lưu được. Nguyên nhân: ${error instanceof Error?error.message:'Không đọc được PDF.'} Cách xử lý: kiểm tra thông tin trên, xuất lại PDF dạng văn bản nếu cần rồi bấm Chọn file PDF để thử lại. Chưa cập nhật giờ công.`);}
    finally {lock.current=false;setBusy(false);if(fileInput.current)fileInput.current.value='';}
  }
  async function readRecords():Promise<RecordRow[]> {
    const response=await apiFetch('/api/records?entity=labor_hours',{cache:'no-store'},undefined,{failureFeedback:'inline'});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'Không thể đọc Giờ công.');
    return data.records.map((row:{payload:RecordRow})=>row.payload);
  }
  function showResult(message:string,success=false) {
    setMessage(success?message:'');setFailure(success?'':message);
    if(success)window.dispatchEvent(new CustomEvent(ACTION_FEEDBACK_EVENT,{detail:{message,kind:'success',onDismiss:onClose}}));
  }
  async function apply() {
    if(lock.current||!preview||!selectedFile)return;if(!validBusinessDate(effectiveFrom)){setFailure('Chưa lưu được: thiếu ngày hiệu lực. Chọn ngày hiệu lực có căn cứ rồi nhấn Lưu.');return;}lock.current=true;setBusy(true);setFailure('');
    let saved=0;const failures:string[]=[];
    try {
      // Persist the source before any rate update; retry reuses the same upload ID.
      let savedSource=storedFile;
      if(!savedSource){
        setMessage('Đang lưu PDF gốc…');
        const base64=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('Không đọc được tệp gốc. Chọn lại PDF.'));reader.readAsDataURL(selectedFile);});
        const response=await apiFetch('/api/labor-pdf-sources',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({uploadId:uploadId.current,name:selectedFile.name,effectiveFrom,base64})},undefined,{failureFeedback:'inline'});
        const data=await response.json();if(!response.ok)throw Error(data.error||'Chưa lưu được PDF gốc. Kiểm tra kết nối rồi thử lại.');
        savedSource=data.file;setStoredFile(data.file);
      }
      // Freeze the reviewed versions. The existing API checks permissions and CAS
      // for each row and writes its history/audit under the signed-in web user.
      for(const row of preview.changes) {
        setMessage(`Đang lưu ${saved+1}/${preview.changes.length}: ${row.sku}`);
        const response=await apiFetch('/api/labor-hours',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({mode:row.old?'edit':'create',sku:row.sku,laborHour:row.laborHour,expectedVersion:row.old?.version||0,note:row.old?.note||'',reason:`Đối chiếu PDF: ${source.trim()}`,source:'PDF',sourceFileId:savedSource!.file_id,effectiveFrom})},undefined,{failureFeedback:'inline'});
        const data=await response.json();
        if(!response.ok){
          if(response.status===401||response.status===403||response.status>=500)throw Error(`${row.sku}: ${data.error||'Không thể lưu.'}`);
          failures.push(`${row.sku}: ${data.error||'Không thể lưu.'}. Kiểm tra SKU Master hoặc tải lại PDF sau khi dữ liệu được xử lý.`);continue;
        }
        saved++;
      }
      const refreshed=await readRecords(),checked=reconcileLaborHours(parseLaborHoursText(text),masterSkus,refreshed,effectiveFrom);
      setRecords(refreshed);
      await onSaved();
      if(failures.length||checked.changes.length||checked.skipped) {
        showResult(`Chưa lưu thành công toàn bộ: đã lưu ${saved} mã. Nguyên nhân: ${failures.join('; ')||`${checked.changes.length} mã còn cần cập nhật; ${checked.skipped} mã không hợp lệ`}. Cách xử lý: kiểm tra từng mã theo danh sách cảnh báo. Mã chưa có trong SKU Master: đề nghị KHSX tạo mã và xác nhận, sau đó mở lại mục Cập nhật Giờ công, chọn lại PDF và đúng ngày hiệu lực để đối chiếu trước khi lưu tiếp.`);
      } else {
        showResult(`Đã lưu PDF gốc và cập nhật giờ công thành công: ${saved} mã đã lưu. Giữ nguyên ${checked.retained} mã không có trong PDF.${checked.skipped?` Bỏ qua ${checked.skipped} mã không hợp lệ như danh sách đã thông báo; bổ sung SKU Master rồi tải lại PDF để cập nhật các mã này.`:''}`,true);
      }
    } catch(error) {
      setRecords(null);
      showResult(`Chưa lưu thành công toàn bộ: xác nhận đã lưu ${saved} mã. Nguyên nhân: ${error instanceof Error?error.message:'Lỗi lưu dữ liệu'}. Cách xử lý: kiểm tra lỗi/kết nối, chọn lại PDF và đúng ngày hiệu lực để đối chiếu lại. Các mã đã lưu thành công sẽ được bỏ qua nếu đã khớp; không bấm lưu lặp khi chưa có kết quả đối chiếu mới.`);
      try {await onSaved();} catch {/* Keep the original failure visible; allow retry from the same import screen. */}
    } finally {lock.current=false;setBusy(false);}
  }
  return <section className="data-card master-standard-card" aria-label="Cập nhật giờ công PDF">
    <h2>Cập nhật giờ công/SP bằng PDF</h2>
    <p>Giờ công đã có sẽ cập nhật theo PDF; chưa có sẽ thêm mới nếu SKU Master hợp lệ. Mã không có trong PDF giữ nguyên trên web. Giá trị 0 trong PDF được ghi nhận; ô trống không thay thế dữ liệu.</p>
    <input ref={fileInput} type="file" accept=".pdf,application/pdf" hidden onChange={event=>void readPdf(event.target.files?.[0])}/>
    <StandardToolbar name="LaborHoursMaster" items={[toolbar.action({disabled:busy,onClick:()=>fileInput.current?.click()},'Chọn file PDF',true,'action')]}/>
    <label>Ngày hiệu lực của mức trong PDF<input type="date" required disabled={busy} value={effectiveFrom} onChange={event=>{setEffectiveFrom(event.target.value);setStoredFile(null);uploadId.current=crypto.randomUUID();}}/></label><p>Đối chiếu theo ngày hiệu lực đã chọn, không theo mức hiện tại hoặc ngày tải PDF. Sửa cùng ngày tạo phiên bản mới; phiếu và kế hoạch đã lưu giữ căn cứ cũ.</p>
    {source&&<p>File đã chọn: <strong>{source}</strong></p>}
    {message&&<p role="status">{message}</p>}
    {failure&&<div role="alert" className="leadtime-form-alert error" style={{color:'#a51d24',background:'#fff0f0',border:'1px solid #d98282',padding:12}}>{failure}</div>}
    {selectedFile&&!validBusinessDate(effectiveFrom)&&<p role="alert" style={{color:'#a51d24'}}>Chưa lưu được: thiếu ngày hiệu lực. Chọn “Ngày hiệu lực của mức trong PDF” để đối chiếu, sau đó nhấn Lưu.</p>}
    {storedFile&&<p>PDF gốc đã lưu: <LaborPdfButton id={storedFile.file_id} name={storedFile.original_name}/></p>}
    <p>Nhấn Lưu sẽ lưu PDF gốc trước khi cập nhật giờ công. Có thể mở lại tại “File PDF gốc” và lịch sử từng mã đã cập nhật.</p>
    {preview&&<>
      {preview.skipped>0&&<div role="alert" style={{color:'#a51d24',background:'#fff0f0',border:'1px solid #d98282',padding:12,fontSize:18}}>
        <strong>{preview.skipped} mã chưa thể lưu. Các mã hợp lệ vẫn có thể lưu.</strong>
        <ul>{preview.rows.filter(row=>!row.change&&row.status!=='Không đổi').map(row=><li key={row.sku}><b>{row.sku}</b>: {row.status}. {row.guidance}</li>)}</ul>
      </div>}
      <p>{preview.rows.length} mã PDF · Thêm mới: {preview.changes.filter(row=>!row.old).length} · Cập nhật: {preview.changes.filter(row=>row.old).length} · Đã khớp: {preview.unchanged} · Giữ nguyên ngoài PDF: {preview.retained} · Bỏ qua: {preview.skipped}</p>

    </>}
    <footer aria-label="Lưu giờ công PDF" style={{marginTop:12}}>
      {preview&&<p>Lưu {preview.changes.length} mã hợp lệ; giữ nguyên {preview.retained} mã không có trong PDF.{preview.skipped>0?` ${preview.skipped} mã lỗi không được ghi, xem hướng xử lý phía trên.`:''}</p>}
      <StandardToolbar name="LaborHoursMaster" items={[
        toolbar.action({disabled:busy||!preview||!selectedFile||(!preview.changes.length&&!preview.unchanged),disabledExplanation:busy?'Đang xử lý, vui lòng chờ.':failure||(!selectedFile?'Chọn PDF hợp lệ trước khi lưu.':!validBusinessDate(effectiveFrom)?'Chưa lưu được: chọn ngày hiệu lực trước khi lưu.':'Chưa lưu được: không có mã hợp lệ. Kiểm tra SKU Master theo hướng dẫn phía trên.'),onClick:apply},busy?'Đang lưu…':'Lưu',true,'action'),
        toolbar.action({disabled:busy,onClick:onClose},'Đóng',true,'back'),
      ]}/>
    </footer>
  </section>;
}
