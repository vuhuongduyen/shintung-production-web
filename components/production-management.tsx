"use client";
import {watchProductionRefresh} from '../lib/production-background-refresh.mjs';
import {attendanceSaveMessage} from '../lib/attendance-save-message.mjs';
import {postProductionCommand} from "../lib/production-command.mjs";
import {productionDisplayStore} from '../lib/production-display-store.mjs';
import {isDailyOutput} from '../lib/production-report-model.mjs';
import ProductionDailyBoard from './production-daily-board';
import ProductionPagedWork from './production-paged-work';
import {useActualScheduleViewFields} from "../lib/actual-schedule-view-state";
import {useProgressViewFields} from '../lib/production-progress-view-state';
import ProductionDetailRead from './production-detail-read';
import {mergeProductionSavedResult} from '../lib/production-saved-result.mjs';
import {createReviewRunner,submitReviewSelection} from '../lib/production-review-selection.mjs';
import type {ReviewSelection} from './production-report-day-review';
import ProductionAssignmentOverview from "./production-assignment-overview";
import ProductionReportingDayCancel from './production-reporting-day-cancel';
import {projectLiveStages} from '../lib/production-stage-live.mjs';
import {useProductionActionNotice} from "./production-action-notice";
import ProductionWorkActionDialog from './production-work-action-dialog';
import {productionRuntime} from "../lib/production-runtime.mjs";
import {notifyInvalidAction,notifyActionFailure} from '../lib/action-feedback';
import {FeedbackActionButton} from './action-feedback';
import {vietnamMonday} from "../lib/vietnam-calendar.mjs";
import {permissionDeniedMessage} from '../lib/permission-feedback';
import {toolbarLocale} from './standard-toolbar/translations';
import {PageTitle} from './onspa-ui/PageTitle';
import {productionProgressDisplay} from "../lib/production-progress-display.mjs";
import {progressOrderStatus,progressReviewSummary} from "../lib/production-progress-review.mjs";
import {productionDisplayTime} from "../lib/production-display-time.mjs";
import {productionRequestId} from "../lib/production-request-id.mjs";
import { productionApiFetch as fetch } from "../lib/production-api";
import {productionStaffNotes} from "../lib/production-staff-notes.mjs";
import ProductionPayroll from "./production-payroll";
import ProductionOutput from "./production-output";
import ProductionProgressReview from "./production-progress-review";
import ProductionJournal from "./production-journal";
import ProductionCorrections from "./production-correction-orders";
import ProductionStaffing from "./production-staffing";

import { FormEvent, ReactNode, useCallback, useContext, useEffect,useLayoutEffect, useMemo, useRef, useState } from "react";
import { StandardToolbar, toolbar } from "./standard-toolbar/StandardToolbar";
import ProductionReportHistory, {ProductionDailySummary} from './production-report-history';
import {effectiveAttendance} from '../lib/production-attendance.mjs';
import ProductionDetailFields from "./production-detail-fields";
import {eventEmployees} from "../lib/production-event-employees.mjs";
import {projectIncidentStages} from '../lib/production-incidents.mjs';
import ProductionIncidentDialog from './production-incident-dialog';
import ProductionStageTrial from "./production-stage-trial";
import {isStageTrialAction} from "../lib/production-stage-trial.mjs";
import ProductionUnassignedAlert from './production-unassigned-alert';
import ProductionWorkBoard, {WorkCalendarBanner} from "./production-work-board";
import {attendanceInputTypes,attendanceInputType,attendanceUiRights} from '../lib/production-attendance-controls.mjs';
import ActualWorkSchedule from "./actual-work-schedule";
import CapacityEmployeePicker from "./capacity-employee-picker";
import ProductionDateTimeInput from "./production-date-time-input";
import { eligibleStaff, isPresent, vnMoment } from "../lib/production-attendance.mjs";

import {createScheduleDraftSync} from "../lib/actual-schedule-draft.mjs";
import {acceptProductionReview,productionSnapshot,readProductionWorkflow,type WorkflowReadProfile} from "../lib/production-workflow-cache";
import {useDataRefresh,WorkspaceActivityContext} from '../lib/data-sync';
import {createProductionWorkspaceReader} from '../lib/production-workspace-reader.mjs';
type Row = Record<string, any>;
type WorkflowData={scheduleReadiness?:Row[];payrollBaselines?:Row[];payrollHistoryProtection?:Row|null;dailyOutputPolicy?:Row|null;canCancelReportingDay?:boolean;reportingHold?:{active:boolean;endsAt:string;remainingMs:number;message:string}|null;progressOrders?:Row[];orders:Row[];reports:Row[];events:Row[];payrollEmployees?:Row[];employees:Row[];actualSchedules:Row[];approvedSchedules:Row[];rights:{stageLive?:boolean;crossLineView?:boolean;hr?:boolean;confirm?:boolean;manager:boolean;work?:boolean;correct?:boolean;line:string|null;examples?:boolean;historyImport?:boolean}};
const emptyWorkflow:WorkflowData={orders:[],reports:[],events:[],employees:[],actualSchedules:[],approvedSchedules:[],rights:{manager:false,line:null}};
type Mode = "payroll" | "schedule" | "work" | "review" | "progress" | "journal" | "output" | "reports" | "labor" | "capacity" | "recovery" | "correction";
const fmt = (value: any) => Number(value || 0).toLocaleString("vi-VN", { maximumFractionDigits: 2 });
const timeText = (value?: string) => productionDisplayTime(value,"Chưa bắt đầu");
const localNow = () => new Date(Date.now()+7*3600000).toISOString().slice(0,16);
const monday = vietnamMonday;
const weekDates = (week: string) => Array.from({ length: 7 }, (_, index) => { const date = new Date(`${week}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + index); return date.toISOString().slice(0, 10); });
const defaultDays = (week: string) => weekDates(week).map((date, index) => ({ date, working: index < 6, ot: false, hcStart: "08:00", hcEnd: "17:00", lunchStart: "12:00", lunchEnd: "13:00", breaks:[{start:"10:00",end:"10:10"},{start:"15:00",end:"15:10"}], cleaning:[], otStart: "17:30", otEnd: "21:00" }));
const actionNames: Record<string,string> = { "staff-recall":"thu hồi nhân sự", "warehouse-duty":"Lịch trực phụ kho", "attendance-cancel":"Hủy biến động nhân lực","line-movement":"Chuyển Line theo giờ", start: "Nhập trạm", transfer: "Chuyển người", add: "Bổ sung người", reduce: "Giảm người", absence: "Nghỉ / phụ kho", "line-absence": "Biến động theo Line", "attendance-override":"Điều chỉnh có mặt", schedule:"Lịch làm việc", capacity:"Capacity tuần", pause: "Tạm ngưng", resume: "Tiếp tục", incident: "Báo sự cố", complete: "Xuất trạm", "report-approval":"Xác nhận báo công", "report-rejection":"Trả báo công", "approve-hours": "Duyệt điều chỉnh giờ", "hours-adjustment": "Điều chỉnh giờ" };

export function ProductionReadBoundary({hasData,loading,error,retry,children,quiet=false}:{quiet?:boolean;hasData:boolean;loading:boolean;error:Error|null;retry:()=>void;children:ReactNode}) {
  if(!hasData)return <section className="data-card production-empty" role={error?"alert":"status"}>{error?<><p>Không tải được dữ liệu sản xuất. {error.message}</p><FeedbackActionButton type="button" disabled={loading} disabledExplanation={"Đang xử lý. Vui lòng chờ hoàn tất rồi thử lại."} onClick={retry}>{loading?"Đang tải lại…":"Thử lại"}</FeedbackActionButton></>:"Đang tải dữ liệu sản xuất…"}</section>;
  return <>{error&&<div role="alert" className="production-inline-message error">Chưa cập nhật được dữ liệu sản xuất. Đang hiển thị dữ liệu đã tải trước đó. {error.message} <FeedbackActionButton type="button" disabled={loading} disabledExplanation={"Đang xử lý. Vui lòng chờ hoàn tất rồi thử lại."} onClick={retry}>Thử lại</FeedbackActionButton></div>}{children}</>;
}

type ManagementProps={actualScheduleAllowed?:boolean;confirmReportAllowed?:boolean;preferenceUser?:string;mode:Mode;sessionLine?:"A"|"B";operator:string;isManager?:boolean};
export default function ProductionManagement(props:ManagementProps){
 return props.mode==='work'?<ProductionPagedWork key={`${props.preferenceUser||''}:${props.sessionLine||''}`} sessionLine={props.sessionLine} preferenceUser={props.preferenceUser} fallback={<ProductionManagementLegacy {...props}/>}/>:<ProductionManagementLegacy key={`${props.preferenceUser||''}:${props.sessionLine||''}`} {...props}/>;
}
function ProductionManagementLegacy({ mode, sessionLine, preferenceUser, confirmReportAllowed=false, actualScheduleAllowed=false }: ManagementProps) {
  const [runSelectedReview]=useState(()=>createReviewRunner());
  const [assignmentOpen,setAssignmentOpen]=useState(false);
  const [incidentOrder,setIncidentOrder]=useState<Row|null>(null);
  const [stageRequest,setStageRequest]=useState<{order:Row;action:string}|null>(null),[stageState,setStageState]=useState<Record<string,Row>>({});
  const requestToken=useRef<string>("");
  const workspaceActive=useContext(WorkspaceActivityContext);
  const progressField=useProgressViewFields(`scope:${preferenceUser||''}:${sessionLine||''}`,{visibility:'active'});
  const [progressScope,setProgressScope]=progressField('visibility');
  const [journalCategory,setJournalCategory]=useState<string|null>(null);
  const requiredProfile:WorkflowReadProfile=(mode==='progress'||mode==='review')?(progressScope==='active'?'progress':'progress-all'):mode==='schedule'?'schedule':(mode==='work'&&!assignmentOpen)?'work':mode==='journal'&&journalCategory==='time'?'journal':'workspace';
  const readProfile=useRef<WorkflowReadProfile>(requiredProfile);
  const snapshotProfiles=useRef(new WeakMap<WorkflowData,WorkflowReadProfile>());
  const [reader]=useState(()=>{
    const initial=productionSnapshot(requiredProfile);if(initial)snapshotProfiles.current.set(initial,requiredProfile);
    // Progress keeps its displayed snapshot but revalidates on activation, without waiting for the cache TTL.
    return createProductionWorkspaceReader<WorkflowData>({read:async(force:boolean)=>{const requested=readProfile.current,value=await readProductionWorkflow(force||requested==='progress'||requested==='progress-all',requested);if(requested==='full'||!snapshotProfiles.current.has(value))snapshotProfiles.current.set(value,requested);return value;},initial});
  });
  const [readState,setReadState]=useState(reader.getState);

  const [dailyEditing,setDailyEditing]=useState(false);
  const dailyOwner=useRef({});
  const hasData=readState.value!==null&&(snapshotProfiles.current.get(readState.value)==='full'||snapshotProfiles.current.get(readState.value)===requiredProfile);
  const data=hasData?readState.value!:emptyWorkflow;
  const mergeSaved=useCallback((value:WorkflowData,result:Row)=>{const next=mergeProductionSavedResult(value,result),profile=snapshotProfiles.current.get(value);if(profile)snapshotProfiles.current.set(next,profile);return next;},[]);
  const dailyMode=data.dailyOutputPolicy?.active===true;
  const [holdExpired,setHoldExpired]=useState(false);
  useEffect(()=>{setHoldExpired(false);if(!data.reportingHold?.active)return;const timer=setTimeout(()=>{setHoldExpired(true);void load(true,true);},Math.max(0,data.reportingHold.remainingMs));return ()=>clearTimeout(timer);},[data.reportingHold]);
  const reportingPaused=!!data.reportingHold?.active&&!holdExpired;
  const viewLine=sessionLine;
  // preferenceUser is the authenticated session.login supplied by ProductionContent.
  const canMutateProduction=Boolean(mode==='schedule'?data.rights.manager||data.rights.hr:mode==='correction'?data.rights.correct:data.rights.work);
  const denyProduction=()=>setMessage({kind:'error',text:permissionDeniedMessage(toolbarLocale())});
  const attendanceRights=attendanceUiRights(preferenceUser,data.rights);
  const loading=readState.loading;
  useEffect(()=>reader.subscribe(setReadState),[reader]);
  useEffect(()=>productionDisplayStore.subscribe(()=>{if(!reader.getState().value){const value=productionSnapshot(readProfile.current);if(value){snapshotProfiles.current.set(value,readProfile.current);reader.adopt(value);}}}),[reader]);
  useEffect(()=>{void reader.setActive(workspaceActive);return()=>{void reader.setActive(false);};},[reader,workspaceActive]);
  const timedView=mode==='progress'||mode==='schedule';
  useEffect(()=>{
    if(!workspaceActive)return;
    if(timedView){
      if(loading||readState.error)return;
      return watchProductionRefresh(()=>void reader.poll());
    }
    const timer=window.setInterval(()=>{if(!document.hidden)void reader.poll();},15000);
    return()=>window.clearInterval(timer);
  },[reader,workspaceActive,timedView,timedView&&loading,timedView&&readState.error]);
  const [busy,setBusy]=useState(false), [query,setQuery]=useState(""), [statusFilter,setStatusFilter]=useState("all"), [dueFilter,setDueFilter]=useState("all"), [line,setLine]=useState(viewLine || "all"), [showSearch,setShowSearch]=useState(false);
  const [chosen,setChosen]=useState<Row|null>(null), [action,setAction]=useState(""), [absenceKind,setAbsenceKind]=useState("Nghỉ"), [picked,setPicked]=useState<string[]>([]), [destination,setDestination]=useState(""), [detail,setDetail]=useState<Row|null>(null), [reviewOpen,setReviewOpen]=useState(false), [rejecting,setRejecting]=useState<string|null>(null);
  useLayoutEffect(()=>{
    const changed=readProfile.current!==requiredProfile;readProfile.current=requiredProfile;
    if(changed){const value=productionSnapshot(requiredProfile);if(value){snapshotProfiles.current.set(value,requiredProfile);reader.adopt(value);}}
    if(workspaceActive&&(changed||mode==='work'&&assignmentOpen&&!stageRequest))void reader.refresh(mode==='work'&&assignmentOpen);
  },[reader,requiredProfile,mode,workspaceActive,stageRequest,assignmentOpen]);
  useLayoutEffect(()=>{void reader.setHeld(!!stageRequest||!!action||!!incidentOrder||mode==='work'&&!!detail||dailyEditing);},[reader,stageRequest,action,incidentOrder,mode,detail,dailyEditing]);
  const [workSort,setWorkSort]=useState("due"),[absenceEndLocal,setAbsenceEndLocal]=useState(localNow),[effectiveLocal,setEffectiveLocal]=useState(localNow),[selectionTouched,setSelectionTouched]=useState(false);
  const scheduleField=useActualScheduleViewFields<{week:string;line:string}>(`calendar:${preferenceUser||''}:${sessionLine||''}`,{week:monday(new Date()),line:viewLine||"A"});
  const [week,setWeek]=scheduleField('week'),[savedCalendarLine,setCalendarLine]=scheduleField('line');
  const calendarLine=viewLine||(['A','B'].includes(savedCalendarLine)?savedCalendarLine:'A');
  const [days,setDays]=useState<Row[]>([]),[calendarVersion,setCalendarVersion]=useState(0);
  const [draftSync]=useState(()=>createScheduleDraftSync());
  const [calendarApproved,setCalendarApproved]=useState<Row|undefined>();
  const {message,setMessage,clearMessage,onInteraction}=useProductionActionNotice(JSON.stringify([mode,preferenceUser,workspaceActive,line,calendarLine,week]));

  const liveEvents=useMemo(()=>data.events.filter(e=>!e.voided&&!e.historicalImport),[data.events]);
  useEffect(()=>{if(mode!=='work'||dailyMode)return;setStageState(old=>data.rights.stageLive?projectLiveStages(data.orders,data.reports,data.events):projectIncidentStages(old,liveEvents,data.orders));},[mode,dailyMode,liveEvents,data.orders,data.reports,data.rights.stageLive]);
  const attendanceInstance=useRef({});
  const dataRevision=useDataRefresh(['production_workflow','production_report'],{ignoreSource:dailyOwner.current,poll:false,browserRefresh:!timedView});
  const load=useCallback((_silent=false,force=false)=>reader.refresh(force),[reader]);
  const acceptStageSave=useCallback((result?:Row)=>{
    if(result?.events?.length)reader.applyMutation((value:WorkflowData)=>mergeSaved(value,result));
    void reader.refresh(true);
  },[reader,mergeSaved]);
  const refreshJournal=useCallback(()=>{void reader.refresh(true);},[reader]);
  useEffect(()=>{window.sessionStorage.removeItem('onspa-production-examples');const refresh=(event:Event)=>{if((event as CustomEvent).detail!==attendanceInstance.current)void reader.refresh(true);};window.addEventListener('onspa-production-updated',refresh);return()=>window.removeEventListener('onspa-production-updated',refresh);},[reader]);
  useEffect(()=>{if(dataRevision)void load(true,true);},[dataRevision]);
  useEffect(()=>{if(!hasData)return;const key=`${week}:${calendarLine}`;const saved=data.actualSchedules.find(s=>s.key===key);const approved=data.approvedSchedules.find(s=>s.key===key);const next=draftSync.sync(key,days,approved?.days||defaultDays(week),saved?.version||0,approved);if(next){setDays(next.days);setCalendarVersion(next.version);setCalendarApproved(next.approved);}},[hasData,week,calendarLine,days,data.actualSchedules,data.approvedSchedules,draftSync]);
  const warehouseRefreshTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>()=>{if(warehouseRefreshTimer.current)clearTimeout(warehouseRefreshTimer.current);},[]);
  const hrRefreshTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>()=>{if(hrRefreshTimer.current)clearTimeout(hrRefreshTimer.current);},[]);
  const ask=async(body:Row)=>{const hrAction=data.rights.hr&&['line-absence','attendance-override','attendance-correction','attendance-cancel','attendance-edit'].includes(body.action);if(!canMutateProduction&&!hrAction){denyProduction();return false;}clearMessage();setBusy(true);try{const result=await postProductionCommand(body,fetch);if(hrAction&&result.events?.length){reader.applyMutation((value:WorkflowData)=>mergeSaved(value,result));if(hrRefreshTimer.current)clearTimeout(hrRefreshTimer.current);hrRefreshTimer.current=setTimeout(()=>{void reader.refresh(true);window.dispatchEvent(new CustomEvent('onspa-production-updated',{detail:attendanceInstance.current}));},500);setMessage({kind:'success',text:'Đã lưu ghi nhận chấm công.'});return true;}if((body.action==='warehouse-duty'||body.action==='line-absence'&&body.absenceType==='CV khác')&&dailyMode&&result.events?.length){reader.applyMutation((value:WorkflowData)=>mergeSaved(value,result));if(warehouseRefreshTimer.current)clearTimeout(warehouseRefreshTimer.current);warehouseRefreshTimer.current=setTimeout(()=>{void reader.refresh(true);window.dispatchEvent(new CustomEvent('onspa-production-updated',{detail:attendanceInstance.current}));},500);setMessage({kind:'success',text:body.action==='warehouse-duty'?'Đã lưu lịch phụ kho.':'Đã lưu CV khác.'});return true;}if(body.action==='schedule')draftSync.reset();setAction("");setChosen(null);setPicked([]);const refreshed=await load(true,true);if(refreshed)window.dispatchEvent(new CustomEvent('onspa-production-updated',{detail:attendanceInstance.current}));if(refreshed)setMessage({kind:"success",text:body.action==='schedule'?`Đã lưu lịch. Hệ thống tự tính lại ${result.affected||0} báo công liên quan.${result.skipped?.length?` ${result.skipped.length} báo công có giờ thủ công hoặc thiếu phân công cần đối chiếu riêng: ${result.skipped.map((r:Row)=>r.lsx||r.id).join(', ')}.`: ''}`:result.pendingRecall?'Đã gửi yêu cầu thu hồi. Chờ QLSX phía nhận đồng ý; nhân sự chưa thay đổi. Xem tại Phiếu thay đổi SX → Lịch sử Nhân sự.':result.pendingHours?`Đã ghi nhận ${result.recordedDays||1} ngày. Báo công đã lưu cần QLSX duyệt điều chỉnh giờ.`:result.recordedDays>1?`Đã ghi nhận nghỉ cho ${result.recordedDays} ngày làm việc.`:"Đã ghi nhận " + (actionNames[body.action] || "thao tác") + "."});return true;}catch(e){setMessage({kind:"error",text:attendanceSaveMessage(body,e)});return false;}finally{setBusy(false);}};

  const reports=useMemo(()=>data.reports.filter(r=>r.kind==="completion"&&!r.cancelled),[data.reports]);
  const eventsByOrder=useMemo(()=>{const map=new Map<string,Row[]>();for(const e of liveEvents)for(const id of new Set([e.sourceId,e.destinationId].filter(Boolean))){if(!map.has(id))map.set(id,[]);map.get(id)!.push(e);}return map;},[liveEvents]);
  const orderEvents=(id:string)=>eventsByOrder.get(id)||[];
  const renderAt=Date.now(),activeValues=new Map<string,{count:number;assigned:number;running:boolean;known:boolean;employees:string[];staffingKnown:boolean;completed:boolean;paused:boolean}>();
  const active=(row:Row,at=renderAt)=>{
    const cacheKey=row.id+':'+at;if(activeValues.has(cacheKey))return activeValues.get(cacheKey)!;
    const now=at,events=orderEvents(row.id).filter(e=>Date.parse(e.effectiveAt)<=now).sort((a,b)=>Date.parse(a.effectiveAt)-Date.parse(b.effectiveAt));
    let count=0,running=false,known=false,people:string[]=[];
    for(const e of events){
      if(e.kind==="start"&&e.sourceId===row.id){count=e.count;people=[...(e.employees||[])];running=true;known=true;}
      if(e.kind==="transfer"){
        if(e.sourceId===row.id){count-=e.count;people=people.filter(id=>!e.employees?.includes(id));}
        if(e.destinationId===row.id&&!e.destinationIncludedInStart){count+=e.count;people.push(...(e.employees||[]));running=true;known=true;}
      }
      if(e.kind==="add"&&e.sourceId===row.id){count+=e.count;people.push(...(e.employees||[]));}
      if(e.kind==="reduce"&&e.sourceId===row.id){count-=e.count;people=people.filter(id=>!e.employees?.includes(id));}
      if((e.kind==="pause"||e.kind==="incident"&&e.stopWork)&&e.sourceId===row.id)running=false;
      if(e.kind==="resume"&&e.sourceId===row.id)running=true;
      if(e.kind==="complete"&&e.finalCompletion&&e.sourceId===row.id){count=0;people=[];running=false;}
    }
    const time=vnMoment(new Date(now).toISOString()),reference=data.approvedSchedules.find(item=>item.key===`${monday(time.date)}:${row.line}`);
    const day=reference?.days?.find((item:Row)=>item.date===time.date);
    const start=(value:string)=>Number(value.slice(0,2))*60+Number(value.slice(3));
    const part=day?.working&&time.minute>=start(day.hcStart||"08:00")&&time.minute<start(day.hcEnd||"17:00")?"hc":day?.ot&&time.minute>=start(day.otStart||"17:30")&&time.minute<start(day.otEnd||"21:00")?"ot":null;
    const stageRows=Object.values(stageState).filter(s=>s.orderId===row.id);if(data.rights.stageLive&&stageRows.some(s=>s.startedAt)){people=[...new Set(stageRows.filter(s=>s.status==='running').flatMap(s=>s.people))] as string[];count=people.length;}
    const assignedCount=people.length||count;
    if(reference&&part&&people.length===count){people=people.filter(id=>isPresent(reference,liveEvents,id,row.line,time.date,time.minute,part));count=people.length;}
    const operation=productionRuntime(row,orderEvents(row.id),at);
    const value={...operation,assigned:assignedCount,employees:row.inTransitQty===0?[]:people,count:row.inTransitQty===0?0:count,running:operation.running,known:operation.known};activeValues.set(cacheKey,value);return value;
  };
  const [workSearchBy,setWorkSearchBy]=useState('');
  const [workApplied,setWorkApplied]=useState<{field:string;query:string;status:string;line:string}|null>(null);
  const workStatus=(row:Row)=>row.status==='HỦY'?{label:'Đã hủy',tone:'cancelled'}:!active(row).known&&!reports.some(r=>r.transitId===row.id)&&productionProgressDisplay(row.progressStatus)||progressOrderStatus(progressReviewSummary(row,reports,liveEvents),active(row),orderEvents(row.id));
  const workDone=(row:Row)=>['early','completed','late'].includes(workStatus(row).tone);
  const workMatch=(row:Row)=>{
    if(row.historicalOnly||!String(row.lsxCode||'').trim())return false;
    if(!workApplied)return (line==='all'||row.line===line)&&!workDone(row);
    const {field,query:term,status,line:chosenLine}=workApplied;
    if(chosenLine!=='all'&&row.line!==chosenLine)return false;
    if(field==='Trạng thái')return status==='all'||(status==='completed'?workDone(row):workStatus(row).tone===status);
    if(field==='Line')return true;
    const key=({LSX:'lsxCode',SKU:'sku','Tên sản phẩm':'name','Plan ID':'planId'} as Record<string,string>)[field];
    return String(row[key]||'').toLocaleLowerCase('vi').includes(term.toLocaleLowerCase('vi'));
  };
  const shown=data.orders.filter(row=>mode==="work"?workMatch(row):(line==="all"||row.line===line)&&(`${row.planId} ${row.lsxCode} ${row.sku} ${row.name} ${row.spec}`).toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi"))&&(statusFilter==="all"||statusFilter==="running"&&active(row).running||statusFilter==="waiting"&&!active(row).known||statusFilter==="paused"&&active(row).known&&!active(row).running)&&(dueFilter==="all"||dueFilter==="overdue"&&String(row.planEnd||"")<new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Ho_Chi_Minh"}))).sort((a,b)=>String((workSort==="start"?a.planStart:a.planEnd)||"9999").localeCompare(String((workSort==="start"?b.planStart:b.planEnd)||"9999")));
  const openWorkAction=(row:Row,name:string)=>{if(reportingPaused){notifyActionFailure(data.reportingHold!.message);return;}if(row.status==='HỦY'){notifyActionFailure('Lệnh đã hủy tại In transit. Không thể báo công; liên hệ KHSX để kiểm tra.');return;}if(!canMutateProduction||(sessionLine&&row.line!==sessionLine)){denyProduction();return;}if(mode==='work'&&name==='incident'){setIncidentOrder(row);return;}if(mode==='work'&&isStageTrialAction(name)){setChosen(null);setAction('');setStageRequest({order:row,action:name});return;}setStageRequest(null);requestToken.current=productionRequestId();setChosen(row);setAction(name);setPicked([]);setDestination("");setEffectiveLocal(localNow());setAbsenceEndLocal(localNow());setSelectionTouched(false);};

  const buttons=(row:Row)=>{const state=active(row),done=Number(row.inTransitQty||0)===0&&Number(row.lsxQty||0)>0;const choices=done?[]:!state.known?["start","incident"]:state.running?["complete","transfer","add","pause","incident"]:["resume","incident"];return choices.filter(name=>mode!=="work"||!["complete","transfer","pause","resume","start"].includes(name)).map(name=><FeedbackActionButton key={name} onClick={()=>openWorkAction(row,name)}>{actionNames[name]}</FeedbackActionButton>);};
  const toolbarItems=[toolbar.action({onClick:()=>void load()},"↻ Cập nhật",true,"action"),toolbar.action({onClick:()=>setShowSearch(!showSearch)},"Tra cứu",true,"lookup"),...(showSearch?[toolbar.group([toolbar.field("TRA THEO",[toolbar.select({value:line,onChange:e=>setLine(e.target.value)},<>{viewLine?<option value={viewLine}>Line {viewLine}</option>:<><option value="all">Tất cả Line</option><option value="A">Line A</option><option value="B">Line B</option></>}</>)]),toolbar.field("TRẠNG THÁI",[toolbar.select({value:statusFilter,onChange:e=>setStatusFilter(e.target.value)},<><option value="all">Tất cả</option><option value="running">Đang làm</option><option value="waiting">Chưa nhập trạm</option><option value="paused">Tạm ngưng</option></>)]),toolbar.field("HẠN",[toolbar.select({value:dueFilter,onChange:e=>setDueFilter(e.target.value)},<><option value="all">Tất cả</option><option value="overdue">Quá hạn</option></>)]),toolbar.field("NỘI DUNG TRA",[toolbar.input({value:query,onChange:e=>setQuery(e.target.value),placeholder:"Plan ID / LSX / SKU / tên sản phẩm"})]),toolbar.action({onClick:()=>{setQuery("");setStatusFilter("all");setDueFilter("all");setLine(viewLine||"all");}},"Xóa lọc",true,"clear"),toolbar.action({onClick:()=>setShowSearch(false)},"Quay lại",true,"back")])]:[])];
  const title:Record<string,string>={payroll:"Hiệu suất và tiền sản lượng",schedule:"Lịch làm việc thực tế",work:"SX báo công",review:"Tiến độ sản xuất",progress:"Tiến độ sản xuất",journal:"Nhật ký báo công",output:"Sản lượng và giờ công",reports:"Sản lượng và giờ công",labor:"Điều chỉnh nhân lực",capacity:"Capacity tuần",recovery:"Khôi phục dữ liệu",correction:"Điều chỉnh báo công"};
  const saveAction=(event:FormEvent<HTMLFormElement>)=>{event.preventDefault();if(!canMutateProduction||(sessionLine&&chosen?.line!==sessionLine)){denyProduction();return;}if(!chosen)return;const f=new FormData(event.currentTarget);const vietnamIso=(value:string)=>new Date(`${value}:00+07:00`).toISOString();const effectiveAt=vietnamIso(String(f.get("effectiveAt")||localNow()));const body:Row={action,orderId:chosen.id,effectiveAt,count:Number(f.get("count")||picked.length),employees:picked,reason:String(f.get("reason")||"")};if(action==="transfer")body.destinationId=destination;body.requestIdempotency=requestToken.current||productionRequestId();if(action==="complete"){if(f.get("startedAt"))body.startedAt=vietnamIso(String(f.get("startedAt")));body.productionDate=String(f.get("productionDate")||effectiveLocal.slice(0,10));body.quantity=Number(f.get("quantity"));body.note=String(f.get("note")||"");}if(action==="absence"){body.endsAt=vietnamIso(String(f.get("endsAt")));body.absenceType=String(f.get("absenceType")||"");if(!attendanceInputTypes(attendanceRights).filter(value=>value!=="Chuyển Line").includes(body.absenceType))return;}if(action==="incident"){body.stopWork=f.get("stopWork")==="on";body.affectedQuantity=Number(f.get("affectedQuantity")||0);}void ask(body);};
  const assignedPeople=chosen?orderEvents(chosen.id).reduce((people:string[],event:Row)=>{
    if(event.kind==="start"&&event.sourceId===chosen.id)return [...(event.employees||[])];
    if(event.kind==="transfer"){if(event.sourceId===chosen.id)return people.filter(id=>!event.employees?.includes(id));if(event.destinationId===chosen.id&&!event.destinationIncludedInStart)return [...people,...(event.employees||[])];}
    if(event.kind==="add"&&event.sourceId===chosen.id)return [...people,...(event.employees||[])];
    if(event.kind==="complete"&&event.finalCompletion&&event.sourceId===chosen.id)return [];
    if(event.kind==="reduce"&&event.sourceId===chosen.id)return people.filter(id=>!event.employees?.includes(id));
    return people;
  },[]):[];
  const selectedMoment=effectiveLocal?vnMoment(`${effectiveLocal}:00+07:00`):null;
  const selectedReference=chosen&&selectedMoment?data.approvedSchedules.find(item=>item.key===`${monday(selectedMoment.date)}:${chosen.line}`):null;
  const selectedDay=selectedReference?.days?.find((day:Row)=>day.date===selectedMoment?.date);
  const selectedShift=selectedDay?.working&&selectedMoment&&selectedMoment.minute>=Number((selectedDay.hcStart||"08:00").slice(0,2))*60+Number((selectedDay.hcStart||"08:00").slice(3))&&selectedMoment.minute<Number((selectedDay.hcEnd||"17:00").slice(0,2))*60+Number((selectedDay.hcEnd||"17:00").slice(3))?"hc":selectedDay?.ot&&selectedMoment&&selectedMoment.minute>=Number((selectedDay.otStart||"17:30").slice(0,2))*60+Number((selectedDay.otStart||"17:30").slice(3))&&selectedMoment.minute<Number((selectedDay.otEnd||"21:00").slice(0,2))*60+Number((selectedDay.otEnd||"21:00").slice(3))?"ot":null;
  const occupied=chosen&&selectedMoment?data.orders.filter(row=>row.id!==chosen.id&&Number(row.inTransitQty||0)>0).flatMap(row=>orderEvents(row.id).filter(e=>Date.parse(e.effectiveAt)<=Date.parse(`${effectiveLocal}:00+07:00`)).sort((a,b)=>Date.parse(a.effectiveAt)-Date.parse(b.effectiveAt)).reduce((people:string[],e:Row)=>{if(e.kind==="start"&&e.sourceId===row.id)return [...(e.employees||[])];if(e.kind==="transfer"){if(e.sourceId===row.id)return people.filter(id=>!e.employees?.includes(id));if(e.destinationId===row.id&&!e.destinationIncludedInStart)return [...people,...(e.employees||[])];}if(e.kind==="add"&&e.sourceId===row.id)return [...people,...(e.employees||[])];if(e.kind==="complete"&&e.finalCompletion&&e.sourceId===row.id)return [];if(e.kind==="reduce"&&e.sourceId===row.id)return people.filter(id=>!e.employees?.includes(id));return people;},[] as string[])):[];
  const startAvailability=chosen&&selectedMoment&&selectedShift?eligibleStaff({reference:selectedReference,events:liveEvents,employees:data.employees,line:chosen.line,date:selectedMoment.date,at:selectedMoment.minute,part:selectedShift,assigned:occupied}):null;
  const requiresNames=data.employees.some(employee=>employee.line===chosen?.line);
  const lateSelectable=(startAvailability?.blocked||[]).filter((p:Row)=>effectiveAttendance(liveEvents).some((e:Row)=>e.kind==="line-absence"&&e.absenceType==="Đi trễ"&&e.employees?.includes(p.id)&&Date.parse(e.effectiveAt)<=Date.parse(`${effectiveLocal}:00+07:00`)&&Date.parse(e.endsAt)>Date.parse(`${effectiveLocal}:00+07:00`)));
  const staff=action==="add"?(startAvailability?.free||[]):action==="start"?[...(startAvailability?.allowed||[]),...lateSelectable].map((p:Row)=>({...p,name:`${p.name}${occupied.includes(p.id)?" · Chuyển từ LSX đang làm":""}${lateSelectable.some((x:Row)=>x.id===p.id)?" · Đi trễ / chưa có mặt":""}`})):data.employees.filter(employee=>["transfer","reduce","absence"].includes(action)?assignedPeople.includes(employee.id):employee.line===chosen?.line);
  const pickerCandidates=action==="start"?[...staff,...(startAvailability?.blocked||[]).filter((person:Row)=>!staff.some((p:Row)=>p.id===person.id)).map((person:Row)=>({...person,disabled:true}))]:staff;
  const pickerStaff=pickerCandidates.map((person:Row)=>({...person,notes:[...productionStaffNotes({employeeId:person.id,date:selectedMoment?.date,events:liveEvents,reference:selectedReference}),...(person.disabled?["Không thể phân công tại thời điểm này"]:[])]}));
  useEffect(()=>{if(action==="start"&&!selectionTouched)setPicked(startAvailability?.exact?startAvailability.free.map((person:Row)=>String(person.id).toUpperCase()):[]);},[action,chosen?.id,effectiveLocal,data.approvedSchedules,liveEvents,selectionTouched]);
  const pendingEvents:Row[]=effectiveAttendance(liveEvents,true).filter((e:Row)=>["absence","line-absence","attendance-override"].includes(e.kind)&&e.approved===false&&!liveEvents.some(x=>x.approvedFrom===e.id));const late=pendingEvents.filter((e,i)=>!e.rangeId||pendingEvents.findIndex(x=>x.rangeId===e.rangeId)===i);
  const filteredReports=reports.filter(r=>shown.some(row=>row.id===r.transitId));
  const outputApproved=filteredReports.filter(r=>r.reviewStatus==="Đã xác nhận"), totalQty=outputApproved.reduce((sum,r)=>sum+Number(r.approvedQuantity??r.reportedQuantity),0);
  const totalHc=outputApproved.reduce((sum,r)=>sum+Number(r.hours?.hc||0),0), totalOt=outputApproved.reduce((sum,r)=>sum+Number(r.hours?.ot||0),0), missingHours=outputApproved.some(r=>!r.hours);
  return <main onClickCapture={onInteraction} onChangeCapture={onInteraction} className={`workspace production-workspace ${mode==="work"?"production-work-screen":""}`}><PageTitle variant="menu-root">{mode==="work"?"SX BÁO CÔNG":title[mode]}</PageTitle>{reportingPaused&&<div role="status" className="data-card production-attendance-note">{data.reportingHold?.message}</div>}{mode==="correction"&&data.reportingHold?.active&&data.canCancelReportingDay&&<ProductionReportingDayCancel refresh={refreshJournal}/>}<div className={mode==="work"?"work-command-row":undefined}> {!["schedule","journal","correction","progress","review","payroll","output","reports"].includes(mode)&&<StandardToolbar permissionFeedback name="ProductionManagement" items={mode==="work"?[
 toolbar.action({onClick:()=>{setShowSearch(true);}},'Tra cứu',true,'lookup'),
 ...(!dailyMode?[toolbar.action({onClick:()=>setAssignmentOpen(true)},'Phân công',true,'action')]:[]),
 ...(showSearch?[
 toolbar.field('Tra theo',[toolbar.select({value:workSearchBy,onChange:e=>{setWorkSearchBy(e.target.value);setQuery('');setStatusFilter('all');}},<><option value="">Chọn hạng mục</option>{['LSX','SKU','Tên sản phẩm','Plan ID','Line','Trạng thái'].map(v=><option key={v}>{v}</option>)}</>)]),
 ...(workSearchBy?[toolbar.field('Nội dung tra',[workSearchBy==='Trạng thái'?toolbar.select({value:statusFilter,onChange:e=>setStatusFilter(e.target.value)},<><option value="all">Tất cả trạng thái</option><option value="completed">Đã hoàn thành (sớm / đúng / trễ)</option><option value="running">Đang sản xuất</option><option value="waiting">Chưa sản xuất</option><option value="paused">Tạm ngưng</option><option value="incident">Sự cố</option><option value="review">Chờ xác nhận hoàn thành</option><option value="cancelled">Đã hủy</option></>):workSearchBy==='Line'?toolbar.select({value:line,disabled:!!viewLine,onChange:e=>setLine(e.target.value)},<>{viewLine?<option value={viewLine}>Line {viewLine}</option>:<><option value="all">Tất cả Line</option><option value="A">Line A</option><option value="B">Line B</option></>}</>):toolbar.input({value:query,onChange:e=>setQuery(e.target.value),placeholder:`Nhập ${workSearchBy}`})])]:[]),
 toolbar.action({onClick:()=>{if(!workSearchBy){notifyActionFailure('Chọn hạng mục tra cứu trước khi tìm kiếm.');return;}if(['LSX','SKU','Tên sản phẩm','Plan ID'].includes(workSearchBy)&&!query.trim()){notifyActionFailure('Nhập nội dung tra cứu trước khi tìm kiếm.');return;}setWorkApplied({field:workSearchBy,query:query.trim(),status:statusFilter,line});}},'Tìm kiếm',true,'search'),
 toolbar.action({onClick:()=>{setWorkApplied(null);setQuery('');setStatusFilter('all');setLine(viewLine||'all');setDueFilter('all');}},'Xóa lọc',true,'clear'),
 toolbar.action({onClick:()=>{setShowSearch(false);setWorkApplied(null);setWorkSearchBy('');setQuery('');setStatusFilter('all');setLine(viewLine||'all');setDueFilter('all');}},'Quay lại',true,'back')
 ]:[toolbar.field('Line',[toolbar.select({value:line,disabled:!!viewLine,onChange:e=>setLine(e.target.value)},<>{viewLine?<option value={viewLine}>Line {viewLine}</option>:<><option value="all">Tất cả Line</option><option value="A">Line A</option><option value="B">Line B</option></>}</>)])]),
 !showSearch&&toolbar.field("Sắp xếp",[toolbar.select({value:workSort,onChange:e=>setWorkSort(e.target.value)},<><option value="due">Hạn hoàn thành gần nhất</option><option value="start">Ngày bắt đầu gần nhất</option></>)])
 ]:toolbarItems}/> }{hasData&&mode==="work"&&!dailyMode&&<WorkCalendarBanner displayEmployees={data.payrollEmployees||data.employees} restrictedLine={Boolean(data.rights.line&&!data.rights.crossLineView)} schedules={data.approvedSchedules} line={line} events={liveEvents} employees={data.employees} orders={data.orders} />}</div>{message&&<div data-production-notice role={message.kind==="error"?"alert":"status"} className={`production-inline-message production-action-notice ${message.kind}`}><span>{message.text}</span><button type="button" aria-label={toolbarLocale()==="en"?"Close notification":toolbarLocale()==="zh"?"關閉通知":"Đóng thông báo"} onClick={clearMessage}>×</button></div>} {hasData&&workspaceActive&&mode==='work'&&!dailyMode&&canMutateProduction&&!reportingPaused&&!readState.error&&<ProductionUnassignedAlert key={preferenceUser||'session'} line={viewLine||line} defer={busy||!!action||!!stageRequest||!!incidentOrder} revision={data.events} />} <ProductionReadBoundary quiet={mode==='schedule'} hasData={hasData} loading={loading} error={readState.error} retry={()=>void load(false,true)}>
  {mode==="schedule"&&<ActualWorkSchedule viewKey={`${preferenceUser||''}:${sessionLine||''}:${calendarLine}`} recalculationAllowed={data.rights.historyImport} attendanceOnly={String(preferenceUser||'').trim().toLowerCase()==='haquyen'} week={week} setWeek={setWeek} line={calendarLine} setLine={setCalendarLine} locked={Boolean(viewLine)} days={days} setDays={setDays} version={calendarVersion} approved={calendarApproved?.key===`${week}:${calendarLine}`&&data.approvedSchedules.some(s=>s.key===`${week}:${calendarLine}`)?calendarApproved:undefined} scheduleReadState={loading?'loading':readState.error?'error':'ready'} scheduleReadiness={data.scheduleReadiness} approvedSchedules={data.approvedSchedules} history={data.actualSchedules.find(s=>s.key===`${week}:${calendarLine}`)?.history||[]} events={liveEvents} orders={data.orders} employees={data.employees} displayEmployees={data.payrollEmployees||data.employees} restrictedLine={Boolean(data.rights.line&&!data.rights.crossLineView)} manager={data.rights.manager&&actualScheduleAllowed} attendanceManager={attendanceRights.manager&&actualScheduleAllowed} hr={data.rights.hr||false} busy={busy} save={ask} refresh={()=>load(true,true)} openAction={(order,eventAction,people,at)=>{setChosen(order);setAction(eventAction==="transfer"?"transfer":"absence");setPicked(people);setDestination("");setEffectiveLocal(at);setSelectionTouched(true);setAbsenceKind(eventAction==="transfer"?"Nghỉ":eventAction);}}/>}
  
  {mode==="work"&&assignmentOpen&&<ProductionAssignmentOverview orders={data.orders} events={data.events} reports={reports} employees={data.employees} restrictedLine={data.rights.line||viewLine||undefined} loading={loading} error={readState.error?.message} refresh={()=>void load(true,true)} onClose={()=>setAssignmentOpen(false)}/>}
  {mode==="work"&&dailyMode&&<ProductionDailyBoard events={liveEvents} runtimeFor={active} onNotice={text=>setMessage(text?{kind:'success',text}:null)} key={preferenceUser} orders={shown} reports={data.reports} policy={data.dailyOutputPolicy!} allowed={canMutateProduction&&!reportingPaused} active={workspaceActive} owner={dailyOwner.current} onEditingChange={setDailyEditing} openDetail={setDetail} onSaved={result=>{reader.applyMutation((value:WorkflowData)=>mergeSaved(value,{events:result.event?[result.event]:[],reports:result.report?[result.report]:[]}));void reader.refresh(true);}}/>}
  {mode==="work"&&!dailyMode&&<ProductionWorkBoard stageLive={!!data.rights.stageLive} stageState={stageState} rows={shown} events={liveEvents} reports={reports} active={active} openAction={openWorkAction} showDetail={setDetail} chosen={chosen} action={action} effectiveLocal={effectiveLocal} setEffectiveLocal={setEffectiveLocal} submit={saveAction} cancel={()=>{setAction("");setChosen(null);}} busy={busy} schedules={data.approvedSchedules} line={line} employees={data.employees}/>}
  {mode==="work"&&incidentOrder&&<ProductionIncidentDialog order={incidentOrder} reports={data.reports} onClose={()=>setIncidentOrder(null)} onSaved={()=>{void load(true,true);window.dispatchEvent(new CustomEvent('onspa-production-updated'));}}/>}
  {mode==="work"&&!dailyMode&&<ProductionStageTrial live={!!data.rights.stageLive} onSaved={acceptStageSave} key={preferenceUser} request={stageRequest} trialState={stageState} onState={setStageState} schedules={data.approvedSchedules} events={liveEvents} orders={data.orders.filter(o=>o.status!=='HỦY')} employees={data.employees} onBack={()=>setStageRequest(null)}/>}
  {(mode==="progress"||mode==="review")&&<ProductionProgressReview visibility={progressScope} onVisibilityChange={setProgressScope} legacyReadOnly={dailyMode&&data.dailyOutputPolicy?.intakeModel!=='server-receipt-quantity-v1'} key={`${preferenceUser||"anonymous"}:${mode}`} preferenceUser={preferenceUser} orders={data.progressOrders||data.orders} reports={reports} events={liveEvents} employees={data.employees} manager={data.rights.confirm===true&&confirmReportAllowed} busy={busy} refresh={()=>void load(true,true)} open={setDetail} active={active} onConfirm={reviewSelected} sessionLine={viewLine}/>}
  {mode=="journal"&&<ProductionJournal key={`${preferenceUser}:${dailyMode}`} initialCategory={journalCategory||(dailyMode?'output':'report')} onCategoryChange={setJournalCategory} canImportHistory={!dailyMode&&data.rights.historyImport} reports={data.reports} events={data.events} orders={data.orders} employees={data.employees} open={setDetail} refresh={refreshJournal} busy={busy}/>}
  {mode==="correction"&&<ProductionCorrections schedules={data.approvedSchedules} sessionLine={viewLine} events={data.events} reports={data.reports} orders={data.orders} employees={data.employees} legacyReadOnly={dailyMode} dailyOptions={dailyMode?{active:workspaceActive,policy:data.dailyOutputPolicy!,owner:dailyOwner.current}:undefined} allowed={data.rights.correct===true} pendingHours={late} approvalBusy={busy} approveHours={e=>void ask({action:"approve-hours",...(e.sourceId?{orderId:e.sourceId}:{}),requestId:e.id})} refresh={()=>load(true,true)} showDetail={setDetail}/>}
  {mode==="payroll"&&<ProductionPayroll attendanceBaselines={data.payrollBaselines} historyProtection={data.payrollHistoryProtection} orders={data.orders} reports={data.reports} events={liveEvents} schedules={data.approvedSchedules} employees={data.payrollEmployees||data.employees} sessionLine={viewLine||data.rights.line||undefined} open={setDetail} refresh={()=>load(true,true)}/>}
  {(mode==="output"||mode==="reports")&&<ProductionOutput orders={shown} reports={reports} open={setDetail}/>}
  {mode==="labor"&&<section className="data-card production-empty">Phân công và chuyển người tại SX báo công. Nghỉ, đi trễ, về sớm và phụ kho ghi tại Lịch SX thực tế.</section>}
  </ProductionReadBoundary>
  {hasData&&action&&chosen&&!(mode==="work"&&action==="complete")&&<ProductionWorkActionDialog enabled={mode==="work"} title={`${actionNames[action]} · ${chosen.lsxCode}`} onBack={()=>{setAction('');setChosen(null);}} busy={busy}>{mode!=="work"&&<FeedbackActionButton className="overlay" aria-label="Đóng" onClick={()=>setAction("")}/>}<section className={`production-modal ${mode==="work"?"work-action-panel":""}`} data-work-action-panel={mode==="work"?true:undefined} role={mode==="work"?undefined:"dialog"} aria-modal={mode==="work"?undefined:true} aria-label={actionNames[action]}><header><h2>{actionNames[action]} · {chosen.lsxCode}</h2><FeedbackActionButton onClick={()=>setAction("")}>×</FeedbackActionButton></header><div className="production-modal-body"><p>{chosen.planId} · {chosen.name} · Line {chosen.line} · {active(chosen).count} người hiện tại</p><form onInvalid={notifyInvalidAction} onSubmit={saveAction}><div className="production-form-grid"><label>Thời điểm hiệu lực<ProductionDateTimeInput name="effectiveAt" value={effectiveLocal} onChange={value=>{setEffectiveLocal(value);setSelectionTouched(false);}} label="Thời điểm hiệu lực"/></label>{["start","transfer","add","reduce","absence"].includes(action)&&<label>Số người<input type="number" name="count" min="1" value={requiresNames?picked.length:undefined} defaultValue={!requiresNames?1:undefined} readOnly={requiresNames} required/></label>}{action==="transfer"&&<label>LSX chuyển đến<select required value={destination} onChange={e=>setDestination(e.target.value)}><option value="">Chọn lệnh đích</option>{data.orders.filter(o=>o.id!==chosen.id&&Number(o.inTransitQty||0)>0&&(!data.rights.line||o.line===chosen.line||data.rights.manager)).map(o=><option key={o.id} value={o.id}>{o.lsxCode} · {o.name} · Line {o.line} · {active(o).count} người</option>)}</select></label>}{action==="complete"&&<label>Số lượng hoàn thành<input type="number" name="quantity" min="1" max={chosen.inTransitQty} required/></label>}{action==="absence"&&<label>Loại biến động<select name="absenceType" value={attendanceInputType(absenceKind,attendanceRights)} onChange={e=>setAbsenceKind(e.target.value)}>{attendanceInputTypes(attendanceRights).filter(value=>value!=="Chuyển Line").map(value=><option key={value}>{value}</option>)}</select></label>}{action==="absence"&&<label>Đến thời điểm<ProductionDateTimeInput name="endsAt" value={absenceEndLocal} onChange={setAbsenceEndLocal} label="Đến thời điểm"/></label>}{action==="incident"&&<><label>SL ảnh hưởng<input type="number" name="affectedQuantity" min="0" defaultValue="0"/></label><label><input type="checkbox" name="stopWork"/> Sự cố làm dừng LSX</label></>}</div>{action==="start"&&<p className="production-attendance-note">{!selectedReference?"Chưa có Capacity được KHSX đồng ý cho ngày này.":!selectedShift?"Thời điểm này không thuộc ca HC/TC trong lịch thực tế.":`Ngày ${selectedMoment?.date.split("-").reverse().join("/")}: ${staff.length} nhân viên có thể phân công (người ở lệnh cũ sẽ tự chuyển)${pickerStaff.filter((p:Row)=>p.disabled).length?`; ${pickerStaff.filter((p:Row)=>p.disabled).length} người nghỉ hoặc chưa thuộc ca`:""}.`}</p>}{["start","transfer","add","reduce","absence"].includes(action)&&pickerStaff.length>0&&<div className="production-staff-choice"><span>Danh sách NV</span><CapacityEmployeePicker showSelectAll={action==="start"} employees={pickerStaff.map((person:Row)=>({id:String(person.id).toUpperCase(),name:person.name,displayId:person.sourceEmployeeId,disabled:person.disabled,notes:person.notes}))} selected={picked} onChange={ids=>{setSelectionTouched(true);setPicked(ids);}} t={(vi)=>vi} label="Chọn nhân viên"/><small>{picked.length} người đã chọn</small></div>}{action==="complete"&&<label className="production-note">Ghi chú<textarea name="note" rows={2}/></label>}{["pause","incident","absence","reduce"].includes(action)&&<label className="production-note">Lý do / nội dung<textarea name="reason" required rows={3}/></label>}<div className="production-form-actions"><FeedbackActionButton type="button" onClick={()=>setAction("")}>Hủy</FeedbackActionButton><FeedbackActionButton className="primary-button" disabled={busy} disabledExplanation={"Đang xử lý. Vui lòng chờ hoàn tất rồi thử lại."}>{busy?"Đang lưu…":"Xác nhận"}</FeedbackActionButton></div></form></div></section></ProductionWorkActionDialog>}
  {hasData&&detail&&workspaceActive&&<><FeedbackActionButton className="overlay" aria-label="Đóng" onClick={()=>setDetail(null)}/><section className="production-modal production-detail-modal" role="dialog" aria-modal="true" aria-label="Chi tiết dữ liệu sản xuất"><header><h2>Chi tiết {detail.lsxCode||actionNames[detail.kind]||"sự kiện"}</h2><FeedbackActionButton onClick={()=>setDetail(null)}>×</FeedbackActionButton></header><div className="production-modal-body"><ProductionDetailRead full={true} detail={detail} data={data} contextKey={JSON.stringify([preferenceUser,viewLine])} refreshKey={dataRevision}>{(detailData,resolvedDetail)=>{const detailReports=detailData.reports.filter(r=>r.kind==='completion'&&!r.cancelled);return <><ProductionDetailFields detail={resolvedDetail} employees={detailData.employees} orders={detailData.orders} reports={detailData.reports} events={detailData.events} />{detail.id&&detailData.orders.some(row=>row.id===detail.id)&&<><h3>Nhật ký và báo công LSX</h3><ProductionDailySummary reports={detailReports.filter(r=>r.transitId===detail.id)} open={setDetail}/>{detailData.events.filter(e=>!e.voided&&!e.historicalImport&&(e.sourceId===detail.id||e.destinationId===detail.id)).map(e=><p key={e.id}>{timeText(e.effectiveAt)} · {actionNames[e.kind]||e.kind} · {e.count||""} {eventEmployees(e,detailData.employees).map((person:{id:string;name:string})=>person.name?`${person.name} (${person.id})`:person.id).join(", ")}</p>)}{detailReports.filter(r=>r.transitId===detail.id).map(r=><div key={r.id}><p>{timeText(isDailyOutput(r)?r.productionAt:r.completedAt)} · {fmt(r.reportedQuantity)} SP · {isDailyOutput(r)?'':r.hours?`${fmt(r.hours.hc)} HC / ${fmt(r.hours.ot)} TC`:"Chưa đủ dữ liệu tính giờ theo người"} · {r.reviewStatus}</p>{!isDailyOutput(r)&&<ProductionStaffing hours={r.hours} employees={detailData.employees}/>}{r.note&&<p>Ghi chú báo sản lượng: {r.note}</p>}{r.laborNotes?.length>0&&<div className="production-labor-note"><strong>Ghi chú giờ công thực tế</strong>{r.laborNotes.map((note:Row)=><p key={note.eventId}>{note.text} · Ghi nhận bởi {note.actor} lúc {timeText(note.recordedAt)}{note.reason?` · Lý do: ${note.reason}`:""}</p>)}</div>}{!isDailyOutput(r)&&(r.hours?.perEmployee?.length?<details name="onspa-person-hours"><summary>Giờ theo nhân viên</summary>{r.hours.perEmployee.map((person:Row)=><p key={person.id}>{detailData.employees.find(employee=>employee.id===person.id)?.name||person.id} · HC {fmt(person.hc)} · TC {fmt(person.ot)} · Tổng {fmt(person.total)}</p>)}</details>:<small>Chưa đủ phân công nhân viên để tính giờ theo người.</small>)}</div>)}</>}</>;}}</ProductionDetailRead></div></section></>}
  </main>;
  async function reviewSelected(items:ReviewSelection[]){
   setBusy(true);
   try{return await runSelectedReview(items,{allowed:!!data.rights.confirm&&confirmReportAllowed,
    submit:(item:ReviewSelection)=>submitReviewSelection(item,fetch),
    onSaved:(result:Row)=>{if(!result.report||!isDailyOutput(result.report))return false;acceptProductionReview(result.report);reader.applyMutation((value:WorkflowData)=>mergeSaved(value,{reports:[result.report]}));return true;},
    refresh:()=>load(true,true)});
   }finally{setBusy(false);}
  }
}
